export type RoleMode = 'student' | 'organizer';
export type UserRole = 'student' | 'organizer' | 'admin';
export type VerificationStatus = 'verified' | 'pending' | 'rejected';

export type AppPage =
  | 'find-opportunities'
  | 'opportunity-details'
  | 'my-commitments'
  | 'organizer-panel';

export type CauseType =
  | 'Education'
  | 'Environment'
  | 'Food Security'
  | 'Digital Inclusion'
  | 'Civic Arts'
  | 'Health & Wellness';

export type CategoryType =
  | 'Tutoring & Mentoring'
  | 'Fieldwork & Outdoors'
  | 'Logistics & Pantry'
  | 'Tech Workshops'
  | 'Community Outreach';

export type SignupStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export type AttendanceStatus =
  | 'Pending Session'
  | 'Pending Approval'
  | 'Approved'
  | 'Absent';

export type RecordOrigin = 'sample-preview' | 'api-verified';

export interface Opportunity {
  id: string;
  title: string;
  summary: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  organizerName: string;
  organizerType: string;
  organizerEmail: string;
  cause: CauseType;
  category: CategoryType;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  isWeekend: boolean;
  location: string;
  address: string;
  isRemote: boolean;
  timezone: string;
  capacity: number;
  registeredCount: number;
  hours: number;
  imageUrl?: string;
  accentTone: 'blue' | 'purple' | 'indigo';
  status: OpportunityStatus;
  createdByOrganizerId: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Registration {
  id: string;
  opportunityId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  academicProgram: string;
  registeredAt: string;
  note: string;
  signupStatus: SignupStatus;
  attendanceStatus: AttendanceStatus;
  creditedHours: number;
  recordOrigin: RecordOrigin;
  includeOneHourReminder?: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
}

export type DateFilterPreset =
  | 'all'
  | 'this-weekend'
  | 'next-7-days'
  | 'this-month'
  | 'custom';

export type OpportunityStatus = 'Open' | 'Full' | 'Completed' | 'Cancelled';
export type OpportunityDisplayStatus = OpportunityStatus | 'Registered';

export interface OpportunityFilters {
  search: string;
  cause: CauseType | 'All';
  category: CategoryType | 'All';
  location: string;
  status: OpportunityDisplayStatus | 'All';
  datePreset: DateFilterPreset;
  customDate: string;
  weekendEducationOnly: boolean;
}

export interface OpportunityFormValues {
  title: string;
  summary: string;
  description: string;
  responsibilitiesText: string;
  requirementsText: string;
  organizerName: string;
  organizerType: string;
  organizerEmail: string;
  cause: CauseType;
  category: CategoryType;
  date: string;
  startTime: string;
  endTime: string;
  timezone: string;
  location: string;
  address: string;
  isRemote: boolean;
  capacity: number;
  hours: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  subtitle: string;
  initials: string;
}

export type NotificationType =
  | 'event_update'
  | 'event_cancelled'
  | 'reminder_24h'
  | 'reminder_event_day'
  | 'reminder_1h'
  | 'registration_confirmed'
  | 'registration_waitlisted'
  | 'registration_cancelled'
  | 'attendance_approved'
  | 'attendance_absent';

export interface AppNotification {
  id: string;
  userId: string;
  opportunityId: string;
  opportunityTitle?: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export type ReminderType = '24h' | 'event_day' | '1h';

export interface ScheduledReminder {
  id: string;
  userId: string;
  opportunityId: string;
  registrationId: string;
  reminderType: ReminderType;
  scheduledForUtc: string;
  timezone: string;
  status: 'pending' | 'sent' | 'cancelled';
  createdAt: string;
  sentAt?: string;
}

export interface NotificationPreferences {
  includeOneHourReminder: boolean;
}

export interface PushConfigStatus {
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  reason?: string;
}

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  initials: string;
  subtitle: string;
  college?: string;
  course?: string;
  interests: string[];
  organizationName?: string;
  organizationType?: string;
  organizationDetails?: string;
  verificationStatus: VerificationStatus;
  verificationNotes?: string;
  isDemo: boolean;
  createdAt: string;
}

export interface StudentRegistrationPayload {
  fullName: string;
  email: string;
  password: string;
  college: string;
  course: string;
  interests: string[];
}

export interface OrganizerRegistrationPayload {
  fullName: string;
  email: string;
  password: string;
  organizationName: string;
  organizationType: string;
  organizationDetails: string;
}

export interface ProfileUpdatePayload {
  fullName: string;
  college?: string;
  course?: string;
  interests?: string[];
  organizationName?: string;
  organizationType?: string;
  organizationDetails?: string;
}

export interface RecommendationItem {
  opportunity: Opportunity;
  score: number;
  matchedInterests: string[];
  reasons: string[];
}

export interface RecommendationsResponse {
  mode: 'rule-based';
  label: string;
  recommendations: RecommendationItem[];
}
