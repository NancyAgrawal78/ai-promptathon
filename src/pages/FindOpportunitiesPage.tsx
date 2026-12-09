import React, { useMemo } from 'react';
import {
  AlertCircle,
  Calendar,
  Filter,
  GraduationCap,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { OpportunityCard } from '../components/OpportunityCard';
import {
  CategoryType,
  CauseType,
  DateFilterPreset,
  Opportunity,
  OpportunityDisplayStatus,
  OpportunityFilters,
  RecommendationsResponse,
  Registration,
  RoleMode,
} from '../types/volunteer';

interface FindOpportunitiesPageProps {
  opportunities: Opportunity[];
  registrations: Registration[];
  recommendations?: RecommendationsResponse | null;
  studentId: string;
  roleMode: RoleMode;
  isDemoMode?: boolean;
  filters: OpportunityFilters;
  isLoading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  onUpdateFilters: (next: Partial<OpportunityFilters>) => void;
  onResetFilters: () => void;
  onSelectOpportunity: (id: string) => void;
}

const CAUSES: (CauseType | 'All')[] = [
  'All',
  'Education',
  'Environment',
  'Food Security',
  'Digital Inclusion',
  'Civic Arts',
  'Health & Wellness',
];

const CATEGORIES: (CategoryType | 'All')[] = [
  'All',
  'Tutoring & Mentoring',
  'Fieldwork & Outdoors',
  'Logistics & Pantry',
  'Tech Workshops',
  'Community Outreach',
];

export const FindOpportunitiesPage: React.FC<FindOpportunitiesPageProps> = ({
  opportunities,
  registrations,
  recommendations,
  studentId,
  roleMode,
  isDemoMode = false,
  filters,
  isLoading,
  loadError,
  onRetryLoad,
  onUpdateFilters,
  onResetFilters,
  onSelectOpportunity,
}) => {
  const locationOptions = useMemo(() => {
    const unique = Array.from(new Set(opportunities.map((o) => o.location))).sort();
    return ['All', ...unique];
  }, [opportunities]);

  const weekendEducationCount = useMemo(
    () =>
      opportunities.filter(
        (o) =>
          o.isWeekend &&
          o.cause === 'Education' &&
          o.status !== 'Completed' &&
          o.status !== 'Cancelled'
      ).length,
    [opportunities]
  );

  const getStudentRegistration = (oppId: string) => {
    if (roleMode === 'organizer') return undefined;
    return registrations.find(
      (r) =>
        r.opportunityId === oppId &&
        r.studentId === studentId &&
        r.signupStatus !== 'Cancelled' &&
        r.signupStatus !== 'Rejected'
    );
  };

  const filteredOpportunities = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const next7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);

    return opportunities.filter((opp) => {
      if (query) {
        const haystack =
          `${opp.title} ${opp.summary} ${opp.organizerName} ${opp.location} ${opp.cause} ${opp.category}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (filters.weekendEducationOnly) {
        if (!(opp.isWeekend && opp.cause === 'Education')) return false;
      }

      if (filters.cause !== 'All' && opp.cause !== filters.cause) {
        return false;
      }

      if (filters.category !== 'All' && opp.category !== filters.category) {
        return false;
      }

      if (filters.location !== 'All' && opp.location !== filters.location) {
        return false;
      }

      if (filters.status !== 'All') {
        const reg =
          roleMode === 'student'
            ? registrations.find(
                (r) =>
                  r.opportunityId === opp.id &&
                  r.studentId === studentId &&
                  r.signupStatus !== 'Cancelled' &&
                  r.signupStatus !== 'Rejected'
              )
            : undefined;
        if (filters.status === 'Registered') {
          if (!reg || reg.signupStatus !== 'Approved') return false;
        } else if (opp.status !== filters.status) {
          return false;
        }
      }

      if (filters.datePreset !== 'all') {
        const [y, m, d] = opp.date.split('-').map(Number);
        const oppDate = new Date(y, m - 1, d);
        if (filters.datePreset === 'this-weekend') {
          if (!opp.isWeekend || opp.status === 'Completed' || opp.status === 'Cancelled') {
            return false;
          }
        } else if (filters.datePreset === 'next-7-days') {
          if (oppDate < today || oppDate > next7) return false;
        } else if (filters.datePreset === 'this-month') {
          if (oppDate.getMonth() !== today.getMonth() || oppDate.getFullYear() !== today.getFullYear()) {
            return false;
          }
        } else if (filters.datePreset === 'custom' && filters.customDate) {
          if (opp.date !== filters.customDate) return false;
        }
      }

      return true;
    });
  }, [opportunities, filters, registrations, studentId, roleMode]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.cause !== 'All' ||
    filters.category !== 'All' ||
    filters.location !== 'All' ||
    filters.status !== 'All' ||
    filters.datePreset !== 'all' ||
    filters.weekendEducationOnly;

  return (
    <div className="space-y-6">
      {/* Page Intro Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            {roleMode === 'organizer'
              ? 'Public Volunteering Catalog'
              : 'Find Volunteering Opportunities'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            {roleMode === 'organizer'
              ? 'Preview how published opportunities appear to students across search, weekend education, and cause filters.'
              : 'Explore vetted community projects across education, environmental stewardship, food security, and digital inclusion.'}
          </p>
        </div>

        {/* Highlighted Weekend Education Quick Filter */}
        <button
          type="button"
          onClick={() =>
            onUpdateFilters({
              weekendEducationOnly: !filters.weekendEducationOnly,
            })
          }
          aria-pressed={filters.weekendEducationOnly}
          className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            filters.weekendEducationOnly
              ? 'border-purple-600 bg-purple-600 text-white'
              : 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
          }`}
        >
          <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Weekend Education Activities</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
              filters.weekendEducationOnly
                ? 'bg-purple-500 text-white'
                : 'bg-white text-purple-700'
            }`}
          >
            {weekendEducationCount}
          </span>
        </button>
      </div>

      {/* Search & Multi-Facet Filter Bar */}
      <section
        aria-label="Filter volunteering opportunities"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search Input */}
          <div className="relative md:col-span-5">
            <label htmlFor="opportunity-search" className="sr-only">
              Search opportunities
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="opportunity-search"
              type="search"
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
              placeholder="Search title, organizer, skill, or neighborhood..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          {/* Cause Filter */}
          <div className="md:col-span-2">
            <label htmlFor="filter-cause" className="sr-only">
              Filter by cause
            </label>
            <div className="relative">
              <Filter
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="filter-cause"
                value={filters.cause}
                onChange={(e) =>
                  onUpdateFilters({ cause: e.target.value as CauseType | 'All' })
                }
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pr-7 pl-8 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {CAUSES.map((cause) => (
                  <option key={cause} value={cause}>
                    {cause === 'All' ? 'All Causes' : cause}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-2">
            <label htmlFor="filter-category" className="sr-only">
              Filter by category
            </label>
            <div className="relative">
              <SlidersHorizontal
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="filter-category"
                value={filters.category}
                onChange={(e) =>
                  onUpdateFilters({ category: e.target.value as CategoryType | 'All' })
                }
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pr-7 pl-8 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category === 'All' ? 'All Categories' : category}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Location Filter */}
          <div className="md:col-span-3">
            <label htmlFor="filter-location" className="sr-only">
              Filter by location
            </label>
            <div className="relative">
              <MapPin
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="filter-location"
                value={filters.location}
                onChange={(e) => onUpdateFilters({ location: e.target.value })}
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pr-7 pl-8 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc === 'All' ? 'All Locations' : loc}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Date Filter Row & Results Count */}
        <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Date:
            </span>
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'this-weekend', label: 'Weekends' },
                { id: 'next-7-days', label: 'Next 7 Days' },
                { id: 'this-month', label: 'This Month' },
                { id: 'custom', label: 'Pick Date' },
              ] as { id: DateFilterPreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateFilters({ datePreset: preset.id })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filters.datePreset === preset.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            ))}

            {filters.datePreset === 'custom' && (
              <input
                type="date"
                aria-label="Choose specific date"
                value={filters.customDate}
                onChange={(e) => onUpdateFilters({ customDate: e.target.value })}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <div className="flex items-center gap-1.5">
              <label htmlFor="filter-status" className="text-xs font-medium text-slate-500">
                Status:
              </label>
              <select
                id="filter-status"
                value={filters.status}
                onChange={(e) =>
                  onUpdateFilters({
                    status: e.target.value as OpportunityDisplayStatus | 'All',
                  })
                }
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Full">Full</option>
                {roleMode === 'student' && <option value="Registered">Registered</option>}
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <span className="text-xs text-slate-500 tabular-nums">
              Showing <strong className="font-semibold text-slate-900">{filteredOpportunities.length}</strong>{' '}
              of <strong className="font-semibold text-slate-900">{opportunities.length}</strong>{' '}
              activities
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Rule-Based Student Recommendations */}
      {roleMode === 'student' &&
        !isLoading &&
        !loadError &&
        !hasActiveFilters &&
        recommendations &&
        recommendations.recommendations.length > 0 && (
          <section
            aria-label="Rule-based recommended opportunities"
            className="rounded-xl border border-indigo-200 bg-gradient-to-r from-blue-50/70 via-white to-purple-50/70 p-4 sm:p-5"
          >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Recommended for Your Interests
                </h2>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Rule-based match · profile interests &amp; open seats
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              {recommendations.recommendations.slice(0, 3).map((rec) => (
                <button
                  key={rec.opportunity.id}
                  type="button"
                  onClick={() => onSelectOpportunity(rec.opportunity.id)}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-blue-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-blue-700">
                      <span>{rec.opportunity.cause}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {rec.opportunity.capacity - rec.opportunity.registeredCount} seats open
                      </span>
                    </div>
                    <p className="mt-1 font-display text-sm font-semibold text-slate-900 line-clamp-1">
                      {rec.opportunity.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                      {rec.reasons[0] || `${rec.opportunity.date} · ${rec.opportunity.location}`}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

      {/* Error State / Loading Skeleton / Empty State / Opportunity Grid */}
      {loadError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/60 px-6 py-14 text-center"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            Unable to load opportunities
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry Loading
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-4">
          <p className="text-xs font-medium text-slate-500" role="status" aria-live="polite">
            Loading volunteering opportunities from the server...
          </p>
          <div
            aria-label="Loading opportunities"
            className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
          >
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="aspect-[4/3] w-full animate-pulse bg-slate-200" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200" />
                  <div className="h-5 w-4/5 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="pt-2 flex justify-between items-center">
                    <div className="h-6 w-20 animate-pulse rounded bg-slate-100" />
                    <div className="h-8 w-28 animate-pulse rounded-lg bg-slate-200" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : filteredOpportunities.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Search className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            {opportunities.length === 0
              ? 'No volunteering opportunities available yet'
              : 'No matching opportunities found'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            {opportunities.length === 0
              ? 'There are currently no opportunities in the database. Click Refresh to check again or check back soon.'
              : 'No volunteering activities matched your current search or filter combination. Try widening the date range or clearing the cause and location filters.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Clear All Filters
              </button>
            )}
            {opportunities.length === 0 && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh Opportunities
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {filteredOpportunities.map((opportunity) => (
            <OpportunityCard
              key={opportunity.id}
              opportunity={opportunity}
              userRegistration={getStudentRegistration(opportunity.id)}
              onSelect={onSelectOpportunity}
            />
          ))}
        </div>
      )}
    </div>
  );
};
