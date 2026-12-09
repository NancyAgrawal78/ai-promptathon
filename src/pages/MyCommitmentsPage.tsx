import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Compass,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { formatShortDate } from '../components/OpportunityCard';
import {
  AttendanceStatusBadge,
  SamplePreviewBanner,
  SignupStatusBadge,
} from '../components/StatusBadge';
import { Opportunity, Registration } from '../types/volunteer';

interface MyCommitmentsPageProps {
  opportunities: Opportunity[];
  registrations: Registration[];
  studentId: string;
  isDemoMode?: boolean;
  isLoading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  onSelectOpportunity: (opportunityId: string) => void;
  onCancelRegistration: (registrationId: string) => Promise<void>;
  onNavigateFind: () => void;
}

type CommitmentTab = 'all' | 'upcoming' | 'pending-approval' | 'approved' | 'cancelled';

export const MyCommitmentsPage: React.FC<MyCommitmentsPageProps> = ({
  opportunities,
  registrations,
  studentId,
  isDemoMode = false,
  isLoading,
  loadError,
  onRetryLoad,
  onSelectOpportunity,
  onCancelRegistration,
  onNavigateFind,
}) => {
  const [activeTab, setActiveTab] = useState<CommitmentTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const studentCommitments = useMemo(() => {
    return registrations
      .filter((r) => r.studentId === studentId)
      .map((reg) => ({
        registration: reg,
        opportunity: opportunities.find((o) => o.id === reg.opportunityId),
      }))
      .filter((item): item is { registration: Registration; opportunity: Opportunity } =>
        Boolean(item.opportunity)
      );
  }, [registrations, opportunities, studentId]);

  const metrics = useMemo(() => {
    const active = studentCommitments.filter(
      (c) =>
        c.registration.signupStatus === 'Approved' ||
        c.registration.signupStatus === 'Pending'
    );
    const upcomingHours = active
      .filter(
        (c) =>
          c.registration.signupStatus === 'Approved' &&
          c.registration.attendanceStatus === 'Pending Session'
      )
      .reduce((acc, c) => acc + c.opportunity.hours, 0);

    const sampleApprovedHours = active
      .filter((c) => c.registration.attendanceStatus === 'Approved')
      .reduce((acc, c) => acc + c.registration.creditedHours, 0);

    const weekendEduCount = active.filter(
      (c) => c.opportunity.isWeekend && c.opportunity.cause === 'Education'
    ).length;

    return {
      activeCount: active.length,
      upcomingHours,
      sampleApprovedHours,
      weekendEduCount,
    };
  }, [studentCommitments]);

  const filteredCommitments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentCommitments.filter(({ registration, opportunity }) => {
      if (q) {
        const text = `${opportunity.title} ${opportunity.organizerName} ${opportunity.location}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      if (activeTab === 'upcoming') {
        return (
          (registration.signupStatus === 'Approved' ||
            registration.signupStatus === 'Pending') &&
          registration.attendanceStatus === 'Pending Session'
        );
      }
      if (activeTab === 'pending-approval') {
        return (
          registration.signupStatus === 'Approved' &&
          registration.attendanceStatus === 'Pending Approval'
        );
      }
      if (activeTab === 'approved') {
        return registration.attendanceStatus === 'Approved';
      }
      if (activeTab === 'cancelled') {
        return (
          registration.signupStatus === 'Cancelled' ||
          registration.signupStatus === 'Rejected'
        );
      }
      return true;
    });
  }, [studentCommitments, activeTab, searchQuery]);

  const handleCancel = async (registrationId: string) => {
    setActionError(null);
    setCancellingId(registrationId);
    try {
      await onCancelRegistration(registrationId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel registration. Please try again.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  const hasFilters = activeTab !== 'all' || searchQuery.trim() !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            My Volunteering Commitments
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Track your registered activities, signup status, and attendance-approved hours.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateFind}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 whitespace-nowrap shrink-0"
        >
          <Compass className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <span>Explore More Activities</span>
        </button>
      </div>

      {/* Transparent Sample Data Notice strictly in Demo Mode */}
      {isDemoMode && (
        <SamplePreviewBanner
          title="Demo Mode — Sample Participation Preview"
          description="You are exploring Demo Mode with sample commitments for Maya Lin. Sign up or log in with your own student account to track personal registrations and verified attendance hours."
        />
      )}

      {/* 4-Column KPI Summary Strip */}
      <section aria-label="Commitment metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Active Registrations</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.activeCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Approved &amp; pending signups</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Upcoming Committed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {metrics.upcomingHours.toFixed(1)} hrs
          </p>
          <p className="mt-1 text-xs text-slate-500">Scheduled upcoming shifts</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            {isDemoMode ? 'Sample-Approved Hours' : 'Verified Hours'}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {metrics.sampleApprovedHours.toFixed(1)} hrs
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isDemoMode ? 'Demo attendance approvals only' : 'Organizer-approved attendance'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Weekend Education</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-purple-700 tabular-nums">
            {metrics.weekendEduCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Saturday &amp; Sunday sessions</p>
        </div>
      </section>

      {/* Filter Tabs & Search */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'pending-approval', label: 'Awaiting Review' },
                { id: 'approved', label: isDemoMode ? 'Sample Approved' : 'Verified' },
                { id: 'cancelled', label: 'Cancelled' },
              ] as { id: CommitmentTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <label htmlFor="commitments-search" className="sr-only">
              Search commitments
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="commitments-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter my commitments..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {actionError}
            </span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="rounded p-0.5 text-red-500 hover:bg-red-100 hover:text-red-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Table / Mobile Cards / Error / Loading / Empty State */}
        {loadError ? (
          <div role="alert" className="px-6 py-14 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-red-600" aria-hidden="true" />
            <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
              Unable to load commitments
            </h2>
            <p className="mt-1 text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Loading
            </button>
          </div>
        ) : isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-14 w-full animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredCommitments.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {hasFilters ? 'No commitments match this filter' : 'No commitments yet'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {hasFilters
                ? 'Try switching status tabs or clearing your search query.'
                : 'Browse available volunteering opportunities to sign up for an upcoming session.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('all');
                    setSearchQuery('');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateFind}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Find Opportunities
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredCommitments.map(({ registration, opportunity }) => (
                <div key={registration.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectOpportunity(opportunity.id)}
                        className="text-left font-display text-sm font-semibold text-slate-900 hover:text-blue-700"
                      >
                        {opportunity.title}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {opportunity.organizerName} · {opportunity.cause}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums shrink-0">
                      {opportunity.hours.toFixed(1)}h
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {formatShortDate(opportunity.date)} · {opportunity.startTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {opportunity.location}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SignupStatusBadge status={registration.signupStatus} />
                    {opportunity.status === 'Cancelled' ? (
                      <span className="text-xs font-medium text-red-700">
                        Event cancelled by organizer
                      </span>
                    ) : (
                      <AttendanceStatusBadge
                        status={registration.attendanceStatus}
                        hours={registration.creditedHours}
                        isSamplePreview={registration.recordOrigin === 'sample-preview'}
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectOpportunity(opportunity.id)}
                      className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                    >
                      Details
                    </button>
                    {(registration.signupStatus === 'Approved' ||
                      registration.signupStatus === 'Pending') &&
                      opportunity.status !== 'Completed' &&
                      opportunity.status !== 'Cancelled' &&
                      registration.attendanceStatus !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleCancel(registration.id)}
                          disabled={cancellingId === registration.id}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          {cancellingId === registration.id && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Cancel
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Activity</th>
                    <th className="px-4 py-3">Schedule &amp; Location</th>
                    <th className="px-4 py-3 text-right">Hours</th>
                    <th className="px-4 py-3">Signup Status</th>
                    <th className="px-4 py-3">Attendance &amp; Credit</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCommitments.map(({ registration, opportunity }) => (
                    <tr key={registration.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => onSelectOpportunity(opportunity.id)}
                          className="text-left font-display font-semibold text-slate-900 hover:text-blue-700"
                        >
                          {opportunity.title}
                        </button>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <span>{opportunity.organizerName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{opportunity.cause}</span>
                        </div>
                      </td>

                      <td className="px-4 py-4 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5 tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            {formatShortDate(opportunity.date)} · {opportunity.startTime}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-slate-500">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>{opportunity.location}</span>
                        </div>
                      </td>

                      <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {opportunity.hours.toFixed(1)} hrs
                      </td>

                      <td className="px-4 py-4">
                        <SignupStatusBadge status={registration.signupStatus} />
                      </td>

                      <td className="px-4 py-4">
                        {opportunity.status === 'Cancelled' ? (
                          <span className="text-xs font-medium text-red-700">
                            Event cancelled by organizer
                          </span>
                        ) : (
                          <AttendanceStatusBadge
                            status={registration.attendanceStatus}
                            hours={registration.creditedHours}
                            isSamplePreview={registration.recordOrigin === 'sample-preview'}
                          />
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectOpportunity(opportunity.id)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 whitespace-nowrap"
                          >
                            Details
                          </button>

                          {(registration.signupStatus === 'Approved' ||
                            registration.signupStatus === 'Pending') &&
                            opportunity.status !== 'Completed' &&
                            opportunity.status !== 'Cancelled' &&
                            registration.attendanceStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => handleCancel(registration.id)}
                                disabled={cancellingId === registration.id}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                              >
                                {cancellingId === registration.id && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Cancel
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
