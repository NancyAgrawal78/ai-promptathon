import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCheck,
  Edit3,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatShortDate } from '../components/OpportunityCard';
import {
  AttendanceStatusBadge,
  OpportunityStatusBadge,
  SamplePreviewBanner,
  SignupStatusBadge,
} from '../components/StatusBadge';
import {
  AttendanceStatus,
  Opportunity,
  Registration,
  SignupStatus,
} from '../types/volunteer';

interface OrganizerPanelPageProps {
  opportunities: Opportunity[];
  registrations: Registration[];
  organizerName: string;
  isDemoMode?: boolean;
  isLoading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  onCreateOpportunity: () => void;
  onEditOpportunity: (opportunity: Opportunity) => void;
  onCancelOpportunity: (opportunityId: string) => Promise<void>;
  onDeleteOpportunity: (opportunityId: string) => Promise<void>;
  onPreviewOpportunity: (opportunityId: string) => void;
  onUpdateAttendance: (registrationId: string, status: AttendanceStatus) => Promise<void>;
  onUpdateSignup: (registrationId: string, status: SignupStatus) => Promise<void>;
  onBulkApproveAttendance: (opportunityId: string) => Promise<void>;
}

type OrganizerTab = 'opportunities' | 'participants';

export const OrganizerPanelPage: React.FC<OrganizerPanelPageProps> = ({
  opportunities,
  registrations,
  organizerName,
  isDemoMode = false,
  isLoading,
  loadError,
  onRetryLoad,
  onCreateOpportunity,
  onEditOpportunity,
  onCancelOpportunity,
  onDeleteOpportunity,
  onPreviewOpportunity,
  onUpdateAttendance,
  onUpdateSignup,
  onBulkApproveAttendance,
}) => {
  const [activeTab, setActiveTab] = useState<OrganizerTab>('opportunities');
  const [oppSearch, setOppSearch] = useState('');
  const [selectedOpportunityFilter, setSelectedOpportunityFilter] = useState<string>('all');
  const [participantSearch, setParticipantSearch] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmCancelOppId, setConfirmCancelOppId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [isBulkApproving, setIsBulkApproving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const effectiveOpportunityFilter = useMemo(() => {
    if (selectedOpportunityFilter === 'all') return 'all';
    return opportunities.some((o) => o.id === selectedOpportunityFilter)
      ? selectedOpportunityFilter
      : 'all';
  }, [opportunities, selectedOpportunityFilter]);

  const metrics = useMemo(() => {
    const activeRegistrations = registrations.filter(
      (r) => r.signupStatus === 'Approved' || r.signupStatus === 'Pending'
    );
    const pendingReviews = activeRegistrations.filter(
      (r) =>
        r.signupStatus === 'Approved' &&
        (r.attendanceStatus === 'Pending Approval' || r.attendanceStatus === 'Pending Session')
    );
    const sampleApprovedHours = activeRegistrations
      .filter((r) => r.attendanceStatus === 'Approved')
      .reduce((sum, r) => sum + r.creditedHours, 0);

    return {
      totalOpportunities: opportunities.length,
      totalRegistrations: activeRegistrations.length,
      pendingReviewsCount: pendingReviews.length,
      sampleApprovedHours,
    };
  }, [opportunities, registrations]);

  const filteredOpportunities = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (!q) return true;
      return `${o.title} ${o.cause} ${o.location} ${o.organizerName}`
        .toLowerCase()
        .includes(q);
    });
  }, [opportunities, oppSearch]);

  const participantRows = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    return registrations
      .map((reg) => ({
        registration: reg,
        opportunity: opportunities.find((o) => o.id === reg.opportunityId),
      }))
      .filter((item): item is { registration: Registration; opportunity: Opportunity } =>
        Boolean(item.opportunity)
      )
      .filter(({ registration, opportunity }) => {
        if (
          effectiveOpportunityFilter !== 'all' &&
          opportunity.id !== effectiveOpportunityFilter
        ) {
          return false;
        }
        if (attendanceFilter !== 'all') {
          if (attendanceFilter === 'Pending') {
            if (registration.signupStatus !== 'Pending') return false;
          } else if (attendanceFilter === 'Rejected') {
            if (registration.signupStatus !== 'Rejected') return false;
          } else if (registration.attendanceStatus !== attendanceFilter) {
            return false;
          }
        }
        if (q) {
          const hay = `${registration.studentName} ${registration.studentEmail} ${registration.academicProgram} ${opportunity.title}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [registrations, opportunities, effectiveOpportunityFilter, attendanceFilter, participantSearch]);

  const pendingCountForSelectedOpp = useMemo(() => {
    if (effectiveOpportunityFilter === 'all') return 0;
    return registrations.filter(
      (r) =>
        r.opportunityId === effectiveOpportunityFilter &&
        r.signupStatus === 'Approved' &&
        (r.attendanceStatus === 'Pending Approval' || r.attendanceStatus === 'Pending Session')
    ).length;
  }, [registrations, effectiveOpportunityFilter]);

  const handleOpenRoster = (oppId: string) => {
    setSelectedOpportunityFilter(oppId);
    setActiveTab('participants');
  };

  const handleDelete = async (oppId: string) => {
    setActionError(null);
    setBusyRowId(oppId);
    try {
      await onDeleteOpportunity(oppId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete opportunity.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleCancelOpp = async (oppId: string) => {
    setActionError(null);
    setBusyRowId(oppId);
    try {
      await onCancelOpportunity(oppId);
      setConfirmCancelOppId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel opportunity.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleAttendanceAction = async (regId: string, status: AttendanceStatus) => {
    setActionError(null);
    setBusyRowId(regId);
    try {
      await onUpdateAttendance(regId, status);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update attendance.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleSignupAction = async (regId: string, status: SignupStatus) => {
    setActionError(null);
    setBusyRowId(regId);
    try {
      await onUpdateSignup(regId, status);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update participant signup.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleBulkApprove = async () => {
    if (effectiveOpportunityFilter === 'all') return;
    setActionError(null);
    setIsBulkApproving(true);
    try {
      await onBulkApproveAttendance(effectiveOpportunityFilter);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to bulk approve attendance.');
    } finally {
      setIsBulkApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Organizer Management Panel
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Create and manage volunteering opportunities, review participant rosters, and approve
            student attendance.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateOpportunity}
          className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-purple-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Opportunity</span>
        </button>
      </div>

      {isDemoMode && (
        <SamplePreviewBanner
          title={`Demo Mode Preview — ${organizerName}`}
          description="You are previewing Organizer workflows with sample rosters. Edits to dates, times, venues, or details notify enrolled demo students and update timezone reminders."
        />
      )}

      {/* KPI Strip */}
      <section aria-label="Organizer overview metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Published Opportunities</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.totalOpportunities}
          </p>
          <p className="mt-1 text-xs text-slate-500">Managed by {organizerName}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Active Registrations</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {metrics.totalRegistrations}
          </p>
          <p className="mt-1 text-xs text-slate-500">Approved &amp; pending signups</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Pending Attendance Review</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-purple-700 tabular-nums">
            {metrics.pendingReviewsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Awaiting organizer sign-off</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            {isDemoMode ? 'Sample Approved Hours' : 'Verified Approved Hours'}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {metrics.sampleApprovedHours.toFixed(1)} hrs
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isDemoMode ? 'Demo attendance approvals' : 'Approved volunteer hours'}
          </p>
        </div>
      </section>

      {/* Main Management Container */}
      <section className="rounded-xl border border-slate-200 bg-white">
        {/* Tabs Header */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('opportunities')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'opportunities'
                  ? 'bg-white text-purple-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Opportunities ({opportunities.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'participants'
                  ? 'bg-white text-purple-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Registrations &amp; Attendance ({registrations.length})
            </button>
          </div>

          {activeTab === 'opportunities' ? (
            <div className="relative w-full sm:w-64">
              <label htmlFor="org-opp-search" className="sr-only">
                Search opportunities
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="org-opp-search"
                type="search"
                value={oppSearch}
                onChange={(e) => setOppSearch(e.target.value)}
                placeholder="Search opportunities..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-600 focus:bg-white focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by activity"
                value={effectiveOpportunityFilter}
                onChange={(e) => setSelectedOpportunityFilter(e.target.value)}
                className="h-9 max-w-[220px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-purple-600 focus:outline-none"
              >
                <option value="all">All Activities</option>
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by participant status"
                value={attendanceFilter}
                onChange={(e) => setAttendanceFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-purple-600 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="Pending Approval">Awaiting Review</option>
                <option value="Pending Session">Pending Session</option>
                <option value="Approved">Approved</option>
                <option value="Absent">Marked Absent</option>
                <option value="Pending">Pending Signup</option>
                <option value="Rejected">Rejected Signup</option>
              </select>

              <div className="relative w-full sm:w-48">
                <label htmlFor="org-participant-search" className="sr-only">
                  Search participants
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="org-participant-search"
                  type="search"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Search student..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}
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

        {/* Load Error State */}
        {loadError ? (
          <div role="alert" className="px-6 py-14 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-red-600" aria-hidden="true" />
            <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
              Unable to load organizer data
            </h2>
            <p className="mt-1 text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Loading
            </button>
          </div>
        ) : (
          <>
        {/* Tab 1: Opportunities Table */}
        {activeTab === 'opportunities' && (
          <div>
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : filteredOpportunities.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {opportunities.length === 0
                    ? 'No opportunities created yet'
                    : 'No matching opportunities found'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {oppSearch.trim()
                    ? 'No opportunities matched your search query.'
                    : 'Create your first volunteering opportunity to publish it to the Student catalog.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {oppSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => setOppSearch('')}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Clear Search
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onCreateOpportunity}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Opportunity
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Mobile Opportunity Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredOpportunities.map((opp) => {
                    const regCount = registrations.filter(
                      (r) => r.opportunityId === opp.id && r.signupStatus !== 'Cancelled'
                    ).length;
                    return (
                      <div key={opp.id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-display text-sm font-semibold text-slate-900">
                              {opp.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {opp.cause} · {opp.category}
                              {opp.isWeekend ? ' · Weekend' : ''}
                            </p>
                          </div>
                          <OpportunityStatusBadge status={opp.status} />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                          <span className="tabular-nums">
                            {formatShortDate(opp.date)} · {opp.startTime} · {opp.location}
                          </span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {opp.registeredCount}/{opp.capacity} registered ({regCount} active) ·{' '}
                            {opp.hours.toFixed(1)}h
                          </span>
                        </div>

                        {confirmDeleteId === opp.id ? (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(opp.id)}
                              disabled={busyRowId === opp.id}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              {busyRowId === opp.id && <Loader2 className="h-3 w-3 animate-spin" />}
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Keep
                            </button>
                          </div>
                        ) : confirmCancelOppId === opp.id ? (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleCancelOpp(opp.id)}
                              disabled={busyRowId === opp.id}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                              {busyRowId === opp.id && <Loader2 className="h-3 w-3 animate-spin" />}
                              Confirm Cancel Event
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelOppId(null)}
                              className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Back
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleOpenRoster(opp.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-2 text-xs font-semibold text-purple-700"
                            >
                              Roster
                            </button>
                            <button
                              type="button"
                              onClick={() => onPreviewOpportunity(opp.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700"
                            >
                              View
                            </button>
                            {opp.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => onEditOpportunity(opp)}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700"
                              >
                                Edit
                              </button>
                            )}
                            {(opp.status === 'Open' || opp.status === 'Full') && (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOppId(opp.id)}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-amber-200 bg-white px-2 py-2 text-xs font-medium text-amber-700"
                              >
                                Cancel Event
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(opp.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-red-200 bg-white px-2 py-2 text-xs font-medium text-red-600"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Opportunity Table */}
                <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[840px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                      <th className="px-5 py-3">Opportunity</th>
                      <th className="px-4 py-3">Schedule &amp; Location</th>
                      <th className="px-4 py-3 text-right">Hours</th>
                      <th className="px-4 py-3">Volunteers / Capacity</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOpportunities.map((opp) => {
                      const regCount = registrations.filter(
                        (r) => r.opportunityId === opp.id && r.signupStatus !== 'Cancelled'
                      ).length;

                      return (
                        <tr key={opp.id} className="hover:bg-slate-50/80">
                          <td className="px-5 py-4">
                            <p className="font-display font-semibold text-slate-900">
                              {opp.title}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                              <span>{opp.cause}</span>
                              <span aria-hidden="true">·</span>
                              <span>{opp.category}</span>
                              {opp.isWeekend && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-purple-700">Weekend</span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-4 text-xs text-slate-600">
                            <div className="tabular-nums">
                              {formatShortDate(opp.date)} · {opp.startTime}
                            </div>
                            <div className="mt-0.5 text-slate-500">
                              {opp.location} · {opp.timezone}
                            </div>
                          </td>

                          <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                            {opp.hours.toFixed(1)}h
                          </td>

                          <td className="px-4 py-4 text-xs">
                            <span className="font-mono font-semibold text-slate-800 tabular-nums">
                              {opp.registeredCount}/{opp.capacity}
                            </span>
                            <span className="ml-1.5 text-slate-500 tabular-nums">
                              registered ({regCount} active)
                            </span>
                          </td>

                          <td className="px-4 py-4">
                            <OpportunityStatusBadge status={opp.status} />
                          </td>

                          <td className="px-5 py-4 text-right">
                            {confirmDeleteId === opp.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(opp.id)}
                                  disabled={busyRowId === opp.id}
                                  className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  {busyRowId === opp.id && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Keep
                                </button>
                              </div>
                            ) : confirmCancelOppId === opp.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCancelOpp(opp.id)}
                                  disabled={busyRowId === opp.id}
                                  className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                                >
                                  {busyRowId === opp.id && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  Confirm Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelOppId(null)}
                                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Back
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenRoster(opp.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100 whitespace-nowrap"
                                >
                                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                                  Roster
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPreviewOpportunity(opp.id)}
                                  title="Preview detail view"
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 whitespace-nowrap"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  View
                                </button>
                                {opp.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => onEditOpportunity(opp)}
                                    title="Edit opportunity"
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-purple-300 hover:text-purple-700 whitespace-nowrap"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Edit
                                  </button>
                                )}
                                {(opp.status === 'Open' || opp.status === 'Full') && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelOppId(opp.id)}
                                    title="Cancel event and notify students"
                                    aria-label={`Cancel ${opp.title}`}
                                    className="inline-flex items-center justify-center rounded-md border border-amber-200 bg-white p-1.5 text-amber-700 hover:bg-amber-50"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(opp.id)}
                                  title="Delete opportunity"
                                  aria-label={`Delete ${opp.title}`}
                                  className="inline-flex items-center justify-center rounded-md border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

        {/* Tab 2: Registrations & Attendance Approvals */}
        {activeTab === 'participants' && (
          <div>
            {effectiveOpportunityFilter !== 'all' && pendingCountForSelectedOpp > 0 && (
              <div className="flex flex-col gap-2 border-b border-purple-100 bg-purple-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-purple-900">
                  <strong className="tabular-nums">{pendingCountForSelectedOpp}</strong> confirmed
                  participant{pendingCountForSelectedOpp === 1 ? '' : 's'} pending attendance
                  approval for this activity.
                </p>
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  disabled={isBulkApproving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {isBulkApproving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCheck className="h-3.5 w-3.5" />
                  )}
                  Approve All Pending
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : participantRows.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  No matching participant registrations
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Adjust the activity, status, or student search filters to inspect registrations.
                </p>
                {(effectiveOpportunityFilter !== 'all' ||
                  attendanceFilter !== 'all' ||
                  participantSearch.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOpportunityFilter('all');
                      setAttendanceFilter('all');
                      setParticipantSearch('');
                    }}
                    className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear Roster Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Participant Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {participantRows.map(({ registration, opportunity }) => {
                    const isRowBusy = busyRowId === registration.id;
                    return (
                      <div key={registration.id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{registration.studentName}</p>
                            <p className="text-xs text-slate-500">
                              {registration.studentEmail} · {registration.academicProgram}
                            </p>
                          </div>
                        </div>

                        <div className="text-xs">
                          <button
                            type="button"
                            onClick={() => onPreviewOpportunity(opportunity.id)}
                            className="text-left font-medium text-blue-700 hover:underline"
                          >
                            {opportunity.title}
                          </button>
                          <p className="mt-0.5 text-slate-500 tabular-nums">
                            {formatShortDate(opportunity.date)} · {opportunity.hours.toFixed(1)} hrs
                          </p>
                          {registration.note && (
                            <p className="mt-1 text-slate-600">Note: &ldquo;{registration.note}&rdquo;</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <SignupStatusBadge status={registration.signupStatus} />
                          <AttendanceStatusBadge
                            status={registration.attendanceStatus}
                            hours={registration.creditedHours}
                            isSamplePreview={registration.recordOrigin === 'sample-preview'}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {registration.signupStatus === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSignupAction(registration.id, 'Approved')}
                                disabled={isRowBusy}
                                className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                Approve Spot
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSignupAction(registration.id, 'Rejected')}
                                disabled={isRowBusy}
                                className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {registration.signupStatus === 'Approved' &&
                            registration.attendanceStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => handleAttendanceAction(registration.id, 'Approved')}
                                disabled={isRowBusy}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                {isRowBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                                Approve Attendance
                              </button>
                            )}
                          {registration.signupStatus === 'Approved' &&
                            registration.attendanceStatus !== 'Absent' && (
                              <button
                                type="button"
                                onClick={() => handleAttendanceAction(registration.id, 'Absent')}
                                disabled={isRowBusy}
                                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
                              >
                                Absent
                              </button>
                            )}
                          {(registration.signupStatus === 'Approved' ||
                            registration.signupStatus === 'Pending') && (
                            <button
                              type="button"
                              onClick={() => handleSignupAction(registration.id, 'Cancelled')}
                              disabled={isRowBusy}
                              className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Participant Table */}
                <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                      <th className="px-5 py-3">Participant</th>
                      <th className="px-4 py-3">Activity</th>
                      <th className="px-4 py-3">Signup</th>
                      <th className="px-4 py-3">Attendance &amp; Hours</th>
                      <th className="px-5 py-3 text-right">Organizer Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {participantRows.map(({ registration, opportunity }) => {
                      const isRowBusy = busyRowId === registration.id;
                      return (
                        <tr key={registration.id} className="hover:bg-slate-50/80">
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-900">
                              {registration.studentName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {registration.studentEmail} · {registration.academicProgram}
                            </p>
                            {registration.note && (
                              <p className="mt-1 max-w-xs truncate text-xs text-slate-600">
                                Note: &ldquo;{registration.note}&rdquo;
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-4 text-xs">
                            <button
                              type="button"
                              onClick={() => onPreviewOpportunity(opportunity.id)}
                              className="text-left font-medium text-slate-900 hover:text-blue-700"
                            >
                              {opportunity.title}
                            </button>
                            <p className="mt-0.5 text-slate-500 tabular-nums">
                              {formatShortDate(opportunity.date)} · {opportunity.hours.toFixed(1)}{' '}
                              hrs
                            </p>
                          </td>

                          <td className="px-4 py-4">
                            <SignupStatusBadge status={registration.signupStatus} />
                          </td>

                          <td className="px-4 py-4">
                            <AttendanceStatusBadge
                              status={registration.attendanceStatus}
                              hours={registration.creditedHours}
                              isSamplePreview={registration.recordOrigin === 'sample-preview'}
                            />
                          </td>

                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {registration.signupStatus === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSignupAction(registration.id, 'Approved')
                                    }
                                    disabled={isRowBusy}
                                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Approve Spot
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSignupAction(registration.id, 'Rejected')
                                    }
                                    disabled={isRowBusy}
                                    className="rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {registration.signupStatus === 'Approved' &&
                                registration.attendanceStatus !== 'Approved' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAttendanceAction(registration.id, 'Approved')
                                    }
                                    disabled={isRowBusy}
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {isRowBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    Approve Attendance
                                  </button>
                                )}

                              {registration.signupStatus === 'Approved' &&
                                registration.attendanceStatus !== 'Absent' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAttendanceAction(registration.id, 'Absent')
                                    }
                                    disabled={isRowBusy}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:text-red-700 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                    Absent
                                  </button>
                                )}

                              {(registration.signupStatus === 'Approved' ||
                                registration.signupStatus === 'Pending') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSignupAction(registration.id, 'Cancelled')
                                  }
                                  disabled={isRowBusy}
                                  className="rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}
          </>
        )}
      </section>
    </div>
  );
};
