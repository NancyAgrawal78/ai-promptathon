import {
  AppNotification,
  AttendanceStatus,
  AuthenticatedUser,
  NotificationPreferences,
  Opportunity,
  OpportunityFormValues,
  OrganizerRegistrationPayload,
  ProfileUpdatePayload,
  PushConfigStatus,
  RecommendationsResponse,
  Registration,
  RoleMode,
  ScheduledReminder,
  SignupStatus,
  StudentRegistrationPayload,
} from '../types/volunteer';

export interface VolunteerStorePayload {
  user: AuthenticatedUser;
  opportunities: Opportunity[];
  organizerOpportunities?: Opportunity[];
  registrations: Registration[];
  notifications: AppNotification[];
  unreadCount: number;
  preferences: NotificationPreferences;
  pushConfig: PushConfigStatus;
}

export interface AuthResponsePayload {
  user: AuthenticatedUser;
  token: string;
}

const SESSION_TOKEN_STORAGE_KEY = 'vc_auth_token';

function readStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemoryToken: string | null = readStoredToken();

function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function isDateOnWeekend(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6;
}

async function rawRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'VolunteerConnect');
  const activeToken = inMemoryToken ?? readStoredToken();
  if (activeToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputBuffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(outputBuffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const volunteerApi = {
  async restoreSession(): Promise<AuthenticatedUser | null> {
    try {
      const data = await rawRequest<AuthResponsePayload>('/api/auth/me');
      setAuthToken(data.token);
      return data.user;
    } catch {
      setAuthToken(null);
      return null;
    }
  },

  async login(email: string, password: string): Promise<AuthenticatedUser> {
    const data = await rawRequest<AuthResponsePayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    return data.user;
  },

  async registerStudent(payload: StudentRegistrationPayload): Promise<AuthenticatedUser> {
    const data = await rawRequest<AuthResponsePayload>('/api/auth/register/student', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data.user;
  },

  async registerOrganizer(payload: OrganizerRegistrationPayload): Promise<AuthenticatedUser> {
    const data = await rawRequest<AuthResponsePayload>('/api/auth/register/organizer', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data.user;
  },

  async loginDemo(role: RoleMode): Promise<AuthenticatedUser> {
    const data = await rawRequest<AuthResponsePayload>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setAuthToken(data.token);
    return data.user;
  },

  async logout(): Promise<void> {
    try {
      await rawRequest<{ loggedOut: boolean }>('/api/auth/logout', {
        method: 'POST',
      });
    } finally {
      setAuthToken(null);
    }
  },

  async updateProfile(payload: ProfileUpdatePayload): Promise<AuthenticatedUser> {
    const data = await rawRequest<{ user: AuthenticatedUser }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.user;
  },

  async fetchOpportunities(filters?: {
    search?: string;
    cause?: string;
    category?: string;
    location?: string;
    date?: string;
    status?: string;
    weekendEducationOnly?: boolean;
  }): Promise<Opportunity[]> {
    const qs = new URLSearchParams();
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.cause && filters.cause !== 'All') qs.set('cause', filters.cause);
    if (filters?.category && filters.category !== 'All') qs.set('category', filters.category);
    if (filters?.location && filters.location !== 'All') qs.set('location', filters.location);
    if (filters?.date) qs.set('date', filters.date);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.weekendEducationOnly) qs.set('weekendEducationOnly', 'true');
    const query = qs.toString();
    const data = await rawRequest<{ opportunities: Opportunity[] }>(
      `/api/opportunities${query ? `?${query}` : ''}`
    );
    return data.opportunities;
  },

  async fetchRecommendations(preferredCauses?: string[]): Promise<RecommendationsResponse> {
    const qs =
      preferredCauses && preferredCauses.length > 0
        ? `?causes=${encodeURIComponent(preferredCauses.join(','))}`
        : '';
    return rawRequest<RecommendationsResponse>(`/api/recommendations${qs}`);
  },

  async fetchOrganizerOpportunities(): Promise<Opportunity[]> {
    const data = await rawRequest<{ opportunities: Opportunity[] }>('/api/organizer/opportunities');
    return data.opportunities;
  },

  async fetchStore(): Promise<VolunteerStorePayload> {
    return rawRequest<VolunteerStorePayload>('/api/store');
  },

  async registerStudentOpportunity(
    opportunityId: string,
    note: string,
    includeOneHourReminder?: boolean
  ): Promise<VolunteerStorePayload> {
    await rawRequest<{ registration: Registration; opportunity: Opportunity }>(
      `/api/opportunities/${encodeURIComponent(opportunityId)}/register`,
      {
        method: 'POST',
        body: JSON.stringify({ note, includeOneHourReminder }),
      }
    );
    return this.fetchStore();
  },

  async cancelRegistration(registrationId: string): Promise<VolunteerStorePayload> {
    await rawRequest(`/api/registrations/${encodeURIComponent(registrationId)}/cancel`, {
      method: 'POST',
    });
    return this.fetchStore();
  },

  async createOpportunity(
    values: OpportunityFormValues
  ): Promise<{ opportunity: Opportunity; store: VolunteerStorePayload }> {
    const created = await rawRequest<{ opportunity: Opportunity }>('/api/opportunities', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    const store = await this.fetchStore();
    return {
      opportunity: created.opportunity,
      store,
    };
  },

  async updateOpportunity(
    id: string,
    values: OpportunityFormValues
  ): Promise<{ store: VolunteerStorePayload; notifiedCount: number; changedFields: string[] }> {
    const result = await rawRequest<{
      opportunity: Opportunity;
      changedFields: string[];
      notifiedUserIds: string[];
    }>(`/api/opportunities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(values),
    });
    const store = await this.fetchStore();
    return {
      store,
      notifiedCount: result.notifiedUserIds.length,
      changedFields: result.changedFields,
    };
  },

  async cancelOpportunity(
    id: string,
    reason?: string
  ): Promise<{ store: VolunteerStorePayload; notifiedCount: number }> {
    const result = await rawRequest<{
      opportunity: Opportunity;
      notifiedUserIds: string[];
    }>(`/api/opportunities/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    const store = await this.fetchStore();
    return {
      store,
      notifiedCount: result.notifiedUserIds.length,
    };
  },

  async deleteOpportunity(id: string): Promise<VolunteerStorePayload> {
    await rawRequest(`/api/opportunities/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return this.fetchStore();
  },

  async updateAttendanceStatus(
    registrationId: string,
    attendanceStatus: AttendanceStatus
  ): Promise<VolunteerStorePayload> {
    await rawRequest(`/api/registrations/${encodeURIComponent(registrationId)}/attendance`, {
      method: 'PATCH',
      body: JSON.stringify({ attendanceStatus }),
    });
    return this.fetchStore();
  },

  async updateSignupStatus(
    registrationId: string,
    signupStatus: SignupStatus
  ): Promise<VolunteerStorePayload> {
    await rawRequest(`/api/registrations/${encodeURIComponent(registrationId)}/signup`, {
      method: 'PATCH',
      body: JSON.stringify({ signupStatus }),
    });
    return this.fetchStore();
  },

  async bulkApprovePendingAttendance(opportunityId: string): Promise<VolunteerStorePayload> {
    await rawRequest(`/api/opportunities/${encodeURIComponent(opportunityId)}/approve-all-pending`, {
      method: 'POST',
    });
    return this.fetchStore();
  },

  async fetchNotifications(
    filter: 'all' | 'unread' | 'updates' = 'all'
  ): Promise<{
    notifications: AppNotification[];
    unreadCount: number;
    reminders: ScheduledReminder[];
  }> {
    return rawRequest(`/api/notifications?filter=${encodeURIComponent(filter)}`);
  },

  async markNotificationRead(
    notificationId: string
  ): Promise<{ notifications: AppNotification[]; unreadCount: number }> {
    return rawRequest(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
    });
  },

  async markAllNotificationsRead(): Promise<{
    notifications: AppNotification[];
    unreadCount: number;
  }> {
    return rawRequest('/api/notifications/mark-all-read', {
      method: 'POST',
    });
  },

  async updatePreferences(
    preferences: NotificationPreferences
  ): Promise<{ preferences: NotificationPreferences }> {
    return rawRequest('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences),
    });
  },

  async isBrowserPushSubscribed(): Promise<boolean> {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!reg) return false;
      const sub = await reg.pushManager.getSubscription();
      return Boolean(sub);
    } catch {
      return false;
    }
  },

  async subscribeBrowserPush(vapidPublicKey: string): Promise<void> {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      throw new Error('Browser push notifications are not supported in this browser.');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(
        'Browser notification permission was not granted. In-app notifications remain active.'
      );
    }

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let sub = await registration.pushManager.getSubscription();
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('Browser returned an incomplete push subscription.');
    }

    await rawRequest('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        subscription: {
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        },
      }),
    });
  },

  async unsubscribeBrowserPush(): Promise<void> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!reg) return;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await rawRequest('/api/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    await sub.unsubscribe();
  },

  async resetSampleStore(): Promise<VolunteerStorePayload> {
    await rawRequest('/api/reset-sample', { method: 'POST' });
    return this.fetchStore();
  },
};
