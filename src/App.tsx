import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { DashboardLayout } from './components/DashboardLayout';
import { NotificationCenter } from './components/NotificationCenter';
import { OpportunityFormModal } from './components/OpportunityFormModal';
import { ProfileModal } from './components/ProfileModal';
import { WelcomePage } from './components/WelcomePage';
import { FindOpportunitiesPage } from './pages/FindOpportunitiesPage';
import { MyCommitmentsPage } from './pages/MyCommitmentsPage';
import { OpportunityDetailsPage } from './pages/OpportunityDetailsPage';
import { OrganizerPanelPage } from './pages/OrganizerPanelPage';
import { volunteerApi, VolunteerStorePayload } from './services/volunteerApi';
import {
  AppNotification,
  AppPage,
  AttendanceStatus,
  AuthenticatedUser,
  NotificationPreferences,
  Opportunity,
  OpportunityFilters,
  OpportunityFormValues,
  ProfileUpdatePayload,
  PushConfigStatus,
  RecommendationsResponse,
  Registration,
  RoleMode,
  SignupStatus,
} from './types/volunteer';

const DEFAULT_FILTERS: OpportunityFilters = {
  search: '',
  cause: 'All',
  category: 'All',
  location: 'All',
  status: 'All',
  datePreset: 'all',
  customDate: '',
  weekendEducationOnly: false,
};

function defaultPageForUser(user: AuthenticatedUser): AppPage {
  return user.role === 'organizer' ? 'organizer-panel' : 'find-opportunities';
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [authBootstrapping, setAuthBootstrapping] = useState<boolean>(true);

  const [activePage, setActivePage] = useState<AppPage>('find-opportunities');
  const [returnPage, setReturnPage] = useState<AppPage>('find-opportunities');
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string | null>(null);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [organizerOpportunities, setOrganizerOpportunities] = useState<Opportunity[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    includeOneHourReminder: true,
  });
  const [pushConfig, setPushConfig] = useState<PushConfigStatus>({
    pushConfigured: false,
    vapidPublicKey: null,
  });
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  const [filters, setFilters] = useState<OpportunityFilters>(DEFAULT_FILTERS);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingOpportunity, setEditingOpportunity] = useState<Opportunity | null>(null);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [recommendations, setRecommendations] = useState<RecommendationsResponse | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const applyStorePayload = useCallback((data: VolunteerStorePayload) => {
    setCurrentUser(data.user);
    setOpportunities(data.opportunities);
    if (data.user.role === 'organizer') {
      const scoped = Array.isArray(data.organizerOpportunities)
        ? data.organizerOpportunities
        : data.opportunities.filter((o) => o.createdByOrganizerId === data.user.id);
      setOrganizerOpportunities(scoped);
    } else {
      setOrganizerOpportunities([]);
    }
    setRegistrations(data.registrations);
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
    setPreferences(data.preferences);
    setPushConfig(data.pushConfig);
  }, []);

  const loadStoreData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, catalogOpportunities] = await Promise.all([
        volunteerApi.fetchStore(),
        volunteerApi.fetchOpportunities(),
      ]);
      const orgOpportunities =
        data.user.role === 'organizer'
          ? await volunteerApi.fetchOrganizerOpportunities()
          : [];
      applyStorePayload({
        ...data,
        opportunities: catalogOpportunities,
        organizerOpportunities: orgOpportunities,
      });
      if (data.user.role === 'student') {
        void volunteerApi
          .fetchRecommendations()
          .then((recs) => setRecommendations(recs))
          .catch(() => setRecommendations(null));
      } else {
        setRecommendations(null);
      }
      const subscribed = await volunteerApi.isBrowserPushSubscribed();
      setIsPushSubscribed(subscribed);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to retrieve volunteering data. Please retry.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyStorePayload]);

  const refreshStoreSilently = useCallback(async () => {
    try {
      const [data, catalogOpportunities] = await Promise.all([
        volunteerApi.fetchStore(),
        volunteerApi.fetchOpportunities(),
      ]);
      const orgOpportunities =
        data.user.role === 'organizer'
          ? await volunteerApi.fetchOrganizerOpportunities()
          : [];
      applyStorePayload({
        ...data,
        opportunities: catalogOpportunities,
        organizerOpportunities: orgOpportunities,
      });
    } catch {
      // Keep current state if background navigation refresh fails transiently
    }
  }, [applyStorePayload]);

  // Restore persisted server session on load
  useEffect(() => {
    let mounted = true;
    void volunteerApi
      .restoreSession()
      .then((user) => {
        if (!mounted) return;
        if (user) {
          setIsLoading(true);
          setLoadError(null);
          setCurrentUser(user);
          const nextDefault = defaultPageForUser(user);
          setActivePage(nextDefault);
          setReturnPage(nextDefault);
        }
      })
      .finally(() => {
        if (mounted) setAuthBootstrapping(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load workspace data when authenticated
  useEffect(() => {
    if (!currentUser) return;
    void loadStoreData();
  }, [currentUser?.id, loadStoreData]);

  // Handle deep-link from push notification clicks (/?opportunityId=...)
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const linkedOppId = params.get('opportunityId');
    if (linkedOppId) {
      setSelectedOpportunityId(linkedOppId);
      setActivePage('opportunity-details');
    }
  }, [currentUser]);

  // Poll notifications periodically for authenticated users
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      void volunteerApi
        .fetchNotifications('all')
        .then((res) => {
          setNotifications(res.notifications);
          setUnreadCount(res.unreadCount);
        })
        .catch(() => {
          // Ignore transient polling failures
        });
    }, 20_000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  const handleAuthenticated = (
    user: AuthenticatedUser,
    mode: 'login' | 'register' = 'login'
  ) => {
    setIsLoading(true);
    setLoadError(null);
    setOpportunities([]);
    setOrganizerOpportunities([]);
    setRegistrations([]);
    setCurrentUser(user);
    setFilters(DEFAULT_FILTERS);
    setSelectedOpportunityId(null);
    setIsNotificationCenterOpen(false);
    const target = defaultPageForUser(user);
    setActivePage(target);
    setReturnPage(target);

    if (mode === 'register') {
      if (user.role === 'organizer') {
        showToast('Organizer account created! Welcome to your Organizer Dashboard.');
      } else if (user.role === 'student') {
        showToast('Student account created! Welcome to Volunteer Connect.');
      }
    }
  };

  const handleLogout = async () => {
    await volunteerApi.logout();
    setCurrentUser(null);
    setOpportunities([]);
    setOrganizerOpportunities([]);
    setRegistrations([]);
    setNotifications([]);
    setUnreadCount(0);
    setSelectedOpportunityId(null);
    setIsNotificationCenterOpen(false);
    setIsFormModalOpen(false);
    setIsProfileModalOpen(false);
    setRecommendations(null);
    setLoadError(null);
    setIsLoading(false);
    setFilters(DEFAULT_FILTERS);
    showToast('Signed out securely.');
  };

  const handleSwitchDemoRole = async (nextRole: RoleMode) => {
    if (!currentUser?.isDemo) return;
    setIsNotificationCenterOpen(false);
    setIsLoading(true);
    setLoadError(null);
    try {
      const nextUser = await volunteerApi.loginDemo(nextRole);
      setCurrentUser(nextUser);
      setFilters((prev) => ({
        ...prev,
        status: nextRole === 'organizer' && prev.status === 'Registered' ? 'All' : prev.status,
      }));
      const target = nextRole === 'organizer' ? 'organizer-panel' : 'find-opportunities';
      setActivePage(target);
      setReturnPage(target);
    } catch (err) {
      setIsLoading(false);
      setLoadError(err instanceof Error ? err.message : 'Unable to switch demo role.');
    }
  };

  const roleMode: RoleMode = currentUser?.role === 'organizer' ? 'organizer' : 'student';

  const handleNavigate = (page: AppPage) => {
    if (roleMode === 'student' && page === 'organizer-panel') {
      setActivePage('find-opportunities');
      void refreshStoreSilently();
      return;
    }
    if (roleMode === 'organizer' && page === 'my-commitments') {
      setActivePage('organizer-panel');
      void refreshStoreSilently();
      return;
    }
    setActivePage(page);
    void refreshStoreSilently();
  };

  const handleSelectOpportunity = (opportunityId: string) => {
    setReturnPage(activePage);
    setSelectedOpportunityId(opportunityId);
    setActivePage('opportunity-details');
  };

  const handleUpdateFilters = (next: Partial<OpportunityFilters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const handleRegister = async (
    opportunityId: string,
    note: string,
    includeOneHourReminder: boolean
  ) => {
    const nextStore = await volunteerApi.registerStudentOpportunity(
      opportunityId,
      note,
      includeOneHourReminder
    );
    applyStorePayload(nextStore);
    if (nextStore.user.role === 'student') {
      void volunteerApi.fetchRecommendations().then(setRecommendations).catch(() => {});
    }
    showToast('Registration confirmed & notification sent.');
  };

  const handleCancelRegistration = async (registrationId: string) => {
    const nextStore = await volunteerApi.cancelRegistration(registrationId);
    applyStorePayload(nextStore);
    if (nextStore.user.role === 'student') {
      void volunteerApi.fetchRecommendations().then(setRecommendations).catch(() => {});
    }
    showToast('Registration cancelled and scheduled reminders removed.');
  };

  const handleSaveProfile = async (payload: ProfileUpdatePayload) => {
    const updatedUser = await volunteerApi.updateProfile(payload);
    setCurrentUser(updatedUser);
    if (updatedUser.role === 'student') {
      void volunteerApi.fetchRecommendations().then(setRecommendations).catch(() => {});
    }
    showToast('Profile updated.');
  };

  const handleOpenCreateModal = () => {
    if (currentUser?.role !== 'organizer') {
      return;
    }
    setEditingOpportunity(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (opportunity: Opportunity) => {
    if (currentUser?.role !== 'organizer') {
      return;
    }
    setEditingOpportunity(opportunity);
    setIsFormModalOpen(true);
  };

  const handleSubmitOpportunityForm = async (values: OpportunityFormValues) => {
    if (editingOpportunity) {
      const { store, notifiedCount } = await volunteerApi.updateOpportunity(
        editingOpportunity.id,
        values
      );
      applyStorePayload(store);
      showToast(
        notifiedCount > 0
          ? `Opportunity updated. Notified ${notifiedCount} registered student${notifiedCount === 1 ? '' : 's'}.`
          : 'Opportunity updated.'
      );
    } else {
      const { opportunity: created, store } = await volunteerApi.createOpportunity(values);
      const mergeOpportunity = (list: Opportunity[]): Opportunity[] =>
        [created, ...list.filter((o) => o.id !== created.id)];

      const mergedAll = store.opportunities.some((o) => o.id === created.id)
        ? store.opportunities
        : mergeOpportunity(store.opportunities);
      const baseOrgList = Array.isArray(store.organizerOpportunities)
        ? store.organizerOpportunities
        : mergedAll.filter((o) => o.createdByOrganizerId === store.user.id);
      const mergedOrg = baseOrgList.some((o) => o.id === created.id)
        ? baseOrgList
        : mergeOpportunity(baseOrgList);

      applyStorePayload({
        ...store,
        opportunities: mergedAll,
        organizerOpportunities: mergedOrg,
      });
      showToast('New opportunity published.');
    }
  };

  const handleCancelOpportunity = async (opportunityId: string) => {
    const { store, notifiedCount } = await volunteerApi.cancelOpportunity(opportunityId);
    applyStorePayload(store);
    showToast(
      notifiedCount > 0
        ? `Event cancelled. Notified ${notifiedCount} student${notifiedCount === 1 ? '' : 's'} & cancelled reminders.`
        : 'Event cancelled.'
    );
  };

  const handleDeleteOpportunity = async (opportunityId: string) => {
    const nextStore = await volunteerApi.deleteOpportunity(opportunityId);
    applyStorePayload(nextStore);
    showToast('Opportunity deleted.');
  };

  const handleUpdateAttendance = async (registrationId: string, status: AttendanceStatus) => {
    const nextStore = await volunteerApi.updateAttendanceStatus(registrationId, status);
    applyStorePayload(nextStore);
    showToast(`Attendance marked as ${status}.`);
  };

  const handleUpdateSignup = async (registrationId: string, status: SignupStatus) => {
    const nextStore = await volunteerApi.updateSignupStatus(registrationId, status);
    applyStorePayload(nextStore);
    showToast(`Participant signup updated to ${status}.`);
  };

  const handleBulkApproveAttendance = async (opportunityId: string) => {
    const nextStore = await volunteerApi.bulkApprovePendingAttendance(opportunityId);
    applyStorePayload(nextStore);
    showToast('Approved all pending participants and sent notifications.');
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    const result = await volunteerApi.markNotificationRead(notificationId);
    setNotifications(result.notifications);
    setUnreadCount(result.unreadCount);
  };

  const handleMarkAllNotificationsRead = async () => {
    const result = await volunteerApi.markAllNotificationsRead();
    setNotifications(result.notifications);
    setUnreadCount(result.unreadCount);
  };

  const handleViewNotificationOpportunity = async (
    opportunityId: string,
    notification?: AppNotification
  ) => {
    if (notification && !notification.isRead) {
      await handleMarkNotificationRead(notification.id);
    }
    setIsNotificationCenterOpen(false);
    if (opportunityId !== 'platform-verification') {
      handleSelectOpportunity(opportunityId);
    }
  };

  const handleToggleOneHourReminder = async (enabled: boolean) => {
    const result = await volunteerApi.updatePreferences({
      includeOneHourReminder: enabled,
    });
    setPreferences(result.preferences);
    showToast(
      enabled
        ? '1-hour-before reminders enabled for upcoming sessions.'
        : '1-hour-before reminders turned off.'
    );
  };

  const handleToggleBrowserPush = async () => {
    if (isPushSubscribed) {
      await volunteerApi.unsubscribeBrowserPush();
      setIsPushSubscribed(false);
      showToast('Browser push notifications disabled.');
    } else if (pushConfig.pushConfigured && pushConfig.vapidPublicKey) {
      await volunteerApi.subscribeBrowserPush(pushConfig.vapidPublicKey);
      setIsPushSubscribed(true);
      showToast('Browser push notifications enabled.');
    }
  };

  const handleResetSampleData = async () => {
    setIsResetting(true);
    setLoadError(null);
    try {
      const fresh = await volunteerApi.resetSampleStore();
      applyStorePayload(fresh);
      setFilters(DEFAULT_FILTERS);
      showToast('Sample preview data and notifications restored.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reset sample data.');
    } finally {
      setIsResetting(false);
    }
  };

  if (authBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Restoring Volunteer Connect session...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <WelcomePage onAuthenticated={handleAuthenticated} />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  const effectivePage: AppPage =
    roleMode === 'student' && activePage === 'organizer-panel'
      ? 'find-opportunities'
      : roleMode === 'organizer' && activePage === 'my-commitments'
        ? 'organizer-panel'
        : activePage;

  const selectedOpportunity =
    opportunities.find((o) => o.id === selectedOpportunityId) ??
    organizerOpportunities.find((o) => o.id === selectedOpportunityId);
  const selectedStudentReg = registrations.find(
    (r) =>
      r.opportunityId === selectedOpportunityId &&
      r.studentId === currentUser.id &&
      r.signupStatus !== 'Cancelled' &&
      r.signupStatus !== 'Rejected'
  );

  const backLabel =
    returnPage === 'my-commitments'
      ? 'Back to My Commitments'
      : returnPage === 'organizer-panel'
        ? 'Back to Organizer Panel'
        : 'Back to Find Opportunities';

  return (
    <>
      <DashboardLayout
        currentUser={currentUser}
        roleMode={roleMode}
        activePage={effectivePage}
        returnPage={returnPage}
        selectedOpportunityTitle={selectedOpportunity?.title}
        unreadCount={unreadCount}
        onOpenNotifications={() => {
          setIsNotificationCenterOpen(true);
          void volunteerApi
            .fetchNotifications('all')
            .then((res) => {
              setNotifications(res.notifications);
              setUnreadCount(res.unreadCount);
            })
            .catch(() => {});
        }}
        onSwitchDemoRole={handleSwitchDemoRole}
        onNavigate={handleNavigate}
        onQuickCreateOpportunity={handleOpenCreateModal}
        onEditProfile={currentUser.isDemo ? undefined : () => setIsProfileModalOpen(true)}
        onResetSampleData={handleResetSampleData}
        onLogout={handleLogout}
        isResetting={isResetting}
      >
        {effectivePage === 'find-opportunities' && (
          <FindOpportunitiesPage
            opportunities={opportunities}
            registrations={registrations}
            recommendations={recommendations}
            studentId={currentUser.id}
            roleMode={roleMode}
            isDemoMode={currentUser.isDemo}
            filters={filters}
            isLoading={isLoading}
            loadError={loadError}
            onRetryLoad={loadStoreData}
            onUpdateFilters={handleUpdateFilters}
            onResetFilters={handleResetFilters}
            onSelectOpportunity={handleSelectOpportunity}
          />
        )}

        {effectivePage === 'opportunity-details' && (
          <OpportunityDetailsPage
            key={selectedOpportunityId ?? 'none'}
            opportunity={selectedOpportunity}
            registration={selectedStudentReg}
            roleMode={roleMode}
            backLabel={backLabel}
            defaultIncludeOneHourReminder={preferences.includeOneHourReminder}
            onBack={() =>
              setActivePage(
                roleMode === 'organizer' && returnPage === 'my-commitments'
                  ? 'organizer-panel'
                  : returnPage
              )
            }
            onRegister={handleRegister}
            onCancelRegistration={handleCancelRegistration}
            onEditOpportunity={handleOpenEditModal}
          />
        )}

        {effectivePage === 'my-commitments' && roleMode === 'student' && (
          <MyCommitmentsPage
            opportunities={opportunities}
            registrations={registrations}
            studentId={currentUser.id}
            isDemoMode={currentUser.isDemo}
            isLoading={isLoading}
            loadError={loadError}
            onRetryLoad={loadStoreData}
            onSelectOpportunity={handleSelectOpportunity}
            onCancelRegistration={handleCancelRegistration}
            onNavigateFind={() => setActivePage('find-opportunities')}
          />
        )}

        {effectivePage === 'organizer-panel' && roleMode === 'organizer' && (
          <OrganizerPanelPage
            opportunities={organizerOpportunities}
            registrations={registrations}
            organizerName={currentUser.organizationName || currentUser.fullName}
            isDemoMode={currentUser.isDemo}
            isLoading={isLoading}
            loadError={loadError}
            onRetryLoad={loadStoreData}
            onCreateOpportunity={handleOpenCreateModal}
            onEditOpportunity={handleOpenEditModal}
            onCancelOpportunity={handleCancelOpportunity}
            onDeleteOpportunity={handleDeleteOpportunity}
            onPreviewOpportunity={handleSelectOpportunity}
            onUpdateAttendance={handleUpdateAttendance}
            onUpdateSignup={handleUpdateSignup}
            onBulkApproveAttendance={handleBulkApproveAttendance}
          />
        )}
      </DashboardLayout>

      <NotificationCenter
        isOpen={isNotificationCenterOpen}
        roleMode={roleMode}
        notifications={notifications}
        unreadCount={unreadCount}
        preferences={preferences}
        pushConfig={pushConfig}
        isPushSubscribed={isPushSubscribed}
        onClose={() => setIsNotificationCenterOpen(false)}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onViewOpportunity={handleViewNotificationOpportunity}
        onToggleOneHourReminder={handleToggleOneHourReminder}
        onToggleBrowserPush={handleToggleBrowserPush}
      />

      {roleMode === 'organizer' && (
        <OpportunityFormModal
          isOpen={isFormModalOpen}
          editingOpportunity={editingOpportunity}
          currentUser={currentUser}
          onClose={() => {
            setIsFormModalOpen(false);
            setEditingOpportunity(null);
          }}
          onSubmit={handleSubmitOpportunityForm}
        />
      )}

      {!currentUser.isDemo && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          user={currentUser}
          onClose={() => setIsProfileModalOpen(false)}
          onSave={handleSaveProfile}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="ml-1 rounded p-0.5 text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
