import React from 'react';
import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import { Opportunity, Registration } from '../types/volunteer';
import { OpportunityCover } from './OpportunityCover';
import { OpportunityStatusBadge, SignupStatusBadge } from './StatusBadge';

interface OpportunityCardProps {
  opportunity: Opportunity;
  userRegistration?: Registration;
  onSelect: (opportunityId: string) => void;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export const OpportunityCard: React.FC<OpportunityCardProps> = ({
  opportunity,
  userRegistration,
  onSelect,
}) => {
  const spotsLeft = Math.max(0, opportunity.capacity - opportunity.registeredCount);
  const fillPercent = Math.min(
    100,
    Math.round((opportunity.registeredCount / Math.max(1, opportunity.capacity)) * 100)
  );

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors duration-150 hover:border-blue-300">
      <button
        type="button"
        onClick={() => onSelect(opportunity.id)}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset"
      >
        <OpportunityCover
          imageUrl={opportunity.imageUrl}
          title={opportunity.title}
          cause={opportunity.cause}
          accentTone={opportunity.accentTone}
          className="aspect-[4/3] w-full"
        />
      </button>

      <div className="flex flex-1 flex-col p-5">
        {/* Zero-pill metadata line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
          <span className="text-blue-700">{opportunity.cause}</span>
          <span aria-hidden="true">·</span>
          <span>{opportunity.category}</span>
          {opportunity.isWeekend && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-purple-700">Weekend</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-700">
            {opportunity.hours.toFixed(1)} hrs
          </span>
        </div>

        <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-slate-900">
          <button
            type="button"
            onClick={() => onSelect(opportunity.id)}
            className="text-left transition-colors hover:text-blue-700 focus:outline-none focus-visible:underline"
          >
            {opportunity.title}
          </button>
        </h3>

        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {opportunity.summary}
        </p>

        <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="tabular-nums">
              {formatShortDate(opportunity.date)} · {opportunity.startTime}–{opportunity.endTime}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">
              {opportunity.location} · {opportunity.organizerName}
            </span>
          </div>
        </div>

        {/* Capacity progress */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="tabular-nums">
                {opportunity.registeredCount}/{opportunity.capacity} filled
              </span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {spotsLeft} {spotsLeft === 1 ? 'spot' : 'spots'} left
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                spotsLeft === 0
                  ? 'bg-amber-500'
                  : opportunity.cause === 'Education' && opportunity.isWeekend
                    ? 'bg-purple-600'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 pt-1">
          {opportunity.status === 'Cancelled' ? (
            <OpportunityStatusBadge status="Cancelled" />
          ) : opportunity.status === 'Completed' ? (
            <div className="flex items-center gap-2 min-w-0">
              <OpportunityStatusBadge status="Completed" />
              {userRegistration?.signupStatus === 'Approved' && (
                <span className="text-xs font-semibold text-blue-700 whitespace-nowrap">
                  Registered
                </span>
              )}
            </div>
          ) : userRegistration?.signupStatus === 'Approved' ? (
            <OpportunityStatusBadge status="Registered" />
          ) : userRegistration?.signupStatus === 'Pending' ? (
            <SignupStatusBadge status="Pending" />
          ) : (
            <OpportunityStatusBadge status={opportunity.status} />
          )}

          <button
            type="button"
            onClick={() => onSelect(opportunity.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            View Details
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};
