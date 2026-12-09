import React, { useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AppPage, AuthenticatedUser, RoleMode } from '../types/volunteer';

interface DashboardLayoutProps {
  currentUser: AuthenticatedUser;
  roleMode: RoleMode;
  activePage: AppPage;
  returnPage?: AppPage;
  selectedOpportunityTitle?: string;
  unreadCount: number;
  onOpenNotifications: () => void;
  onSwitchDemoRole: (role: RoleMode) => void;
  onNavigate: (page: AppPage) => void;
  onQuickCreateOpportunity: () => void;
  onEditProfile?: () => void;
  onResetSampleData: () => void;
  onLogout: () => Promise<void>;
  isResetting: boolean;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  currentUser,
  roleMode,
  activePage,
  returnPage,
  selectedOpportunityTitle,
  unreadCount,
  onOpenNotifications,
  onSwitchDemoRole,
  onNavigate,
  onQuickCreateOpportunity,
  onEditProfile,
  onResetSampleData,
  onLogout,
  isResetting,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const studentLinks: { id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'find-opportunities', label: 'Find Opportunities', icon: Compass },
    { id: 'my-commitments', label: 'My Commitments', icon: CalendarCheck },
  ];

  const organizerLinks: { id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'organizer-panel', label: 'Organizer Panel', icon: LayoutDashboard },
    { id: 'find-opportunities', label: 'Public Catalog', icon: Compass },
  ];

  const navItems = roleMode === 'student' ? studentLinks : organizerLinks;

  const getBreadcrumb = (): { root: string; current: string } => {
    const portalRoot = roleMode === 'student' ? 'Student Portal' : 'Organizer Portal';
    if (activePage === 'find-opportunities') {
      return {
        root: portalRoot,
        current: roleMode === 'organizer' ? 'Public Catalog' : 'Find Opportunities',
      };
    }
    if (activePage === 'opportunity-details') {
      return {
        root: portalRoot,
        current: selectedOpportunityTitle || 'Opportunity Details',
      };
    }
    if (activePage === 'my-commitments') {
      return { root: portalRoot, current: 'My Commitments' };
    }
    return { root: portalRoot, current: 'Organizer Panel' };
  };

  const breadcrumb = getBreadcrumb();

  const handleNavClick = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() =>
              handleNavClick(roleMode === 'student' ? 'find-opportunities' : 'organizer-panel')
            }
            className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 text-white">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Volunteer Connect
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Demo Switcher (only shown in Demo Mode) or Authenticated Role Card */}
        {currentUser.isDemo ? (
          <div className="px-4 pt-5 pb-3">
            <p className="mb-2 px-1 text-xs font-semibold text-indigo-700">
              Demo Mode Preview
            </p>
            <div
              role="tablist"
              aria-label="Switch demo role"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleMode === 'student'}
                onClick={() => {
                  onSwitchDemoRole('student');
                  setMobileMenuOpen(false);
                }}
                className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  roleMode === 'student'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleMode === 'organizer'}
                onClick={() => {
                  onSwitchDemoRole('organizer');
                  setMobileMenuOpen(false);
                }}
                className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  roleMode === 'organizer'
                    ? 'bg-white text-purple-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Organizer
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 pt-5 pb-2">
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                roleMode === 'organizer'
                  ? 'border-purple-200 bg-purple-50 text-purple-800'
                  : 'border-blue-200 bg-blue-50 text-blue-800'
              }`}
            >
              {roleMode === 'organizer' ? 'Organizer Account' : 'Student Volunteer Account'}
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="space-y-1 px-3 py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activePage === item.id ||
              (activePage === 'opportunity-details' &&
                (returnPage
                  ? item.id === returnPage
                  : item.id === (roleMode === 'organizer' ? 'organizer-panel' : 'find-opportunities')));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? roleMode === 'organizer'
                      ? 'bg-purple-50 text-purple-700'
                      : 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? roleMode === 'organizer'
                        ? 'text-purple-600'
                        : 'text-blue-600'
                      : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Demo Mode Reset or Authenticated Account Details */}
        {currentUser.isDemo ? (
          <div className="mx-4 mt-4 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <span>Sample Preview Mode</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Showing sample data only. Create a real account to save personal volunteer records.
            </p>
            <button
              type="button"
              onClick={onResetSampleData}
              disabled={isResetting}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {isResetting ? 'Resetting...' : 'Reset Sample Data'}
            </button>
          </div>
        ) : (
          <div className="mx-4 mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Authenticated Profile</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {currentUser.role === 'student'
                ? currentUser.interests.length > 0
                  ? `Interests: ${currentUser.interests.join(', ')}`
                  : currentUser.email
                : currentUser.organizationName || currentUser.email}
            </p>
            {onEditProfile && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEditProfile();
                }}
                className="mt-2.5 inline-flex items-center text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                Edit Profile
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Account Footer */}
      <div className="border-t border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
              roleMode === 'organizer' ? 'bg-purple-600' : 'bg-blue-600'
            }`}
          >
            {currentUser.initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {currentUser.fullName}
            </p>
            <p className="truncate text-xs text-slate-500">{currentUser.subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{currentUser.isDemo ? 'Exit Demo Mode' : 'Log Out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-200 lg:bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Top Bar Contract: Breadcrumb on Left, Single Contextual Action on Right */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline whitespace-nowrap">
                {breadcrumb.root}
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-display font-semibold text-slate-900">
                {breadcrumb.current}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums ring-2 ring-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {roleMode === 'organizer' ? (
              <button
                type="button"
                onClick={onQuickCreateOpportunity}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Opportunity</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activePage === 'my-commitments' ? 'find-opportunities' : 'my-commitments'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
              >
                {activePage === 'my-commitments' ? (
                  <>
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    <span>Browse Opportunities</span>
                  </>
                ) : (
                  <>
                    <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                    <span>My Commitments</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
