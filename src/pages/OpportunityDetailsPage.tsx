import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Mail,
  MapPin,
  Users,
} from 'lucide-react';
import { OpportunityCover } from '../components/OpportunityCover';
import {
  AttendanceStatusBadge,
  OpportunityStatusBadge,
  SignupStatusBadge,
} from '../components/StatusBadge';
import { Opportunity, Registration, RoleMode } from '../types/volunteer';

interface OpportunityDetailsPageProps {
  opportunity: Opportunity | undefined;
  registration?: Registration;
  roleMode: RoleMode;
  backLabel: string;
  defaultIncludeOneHourReminder?: boolean;
  onBack: () => void;
  onRegister: (
    opportunityId: string,
    note: string,
    includeOneHourReminder: boolean
  ) => Promise<void>;
  onCancelRegistration: (registrationId: string) => Promise<void>;
  onEditOpportunity?: (opportunity: Opportunity) => void;
}

function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export const OpportunityDetailsPage: React.FC<OpportunityDetailsPageProps> = ({
  opportunity,
  registration,
  roleMode,
  backLabel,
  defaultIncludeOneHourReminder = true,
  onBack,
  onRegister,
  onCancelRegistration,
  onEditOpportunity,
}) => {
  const [note, setNote] = useState('');
  const [includeOneHourReminder, setIncludeOneHourReminder] = useState(
    defaultIncludeOneHourReminder
  );
  const [noteError, setNoteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!opportunity) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="font-display text-xl font-semibold text-slate-900">
          Opportunity not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This volunteering activity may have been removed by its organizer.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </button>
      </div>
    );
  }

  const spotsLeft = Math.max(0, opportunity.capacity - opportunity.registeredCount);
  const isFull = spotsLeft === 0;
  const fillPercent = Math.min(
    100,
    Math.round((opportunity.registeredCount / Math.max(1, opportunity.capacity)) * 100)
  );
  const isRegistered = Boolean(
    registration &&
      registration.signupStatus !== 'Cancelled' &&
      registration.signupStatus !== 'Rejected'
  );

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (isFull) {
      setActionError('Registration closed: this opportunity is at full capacity.');
      return;
    }

    if (note.trim().length > 240) {
      setNoteError('Availability note must be 240 characters or fewer.');
      return;
    }
    setNoteError(null);

    setIsSubmitting(true);
    try {
      await onRegister(opportunity.id, note, includeOneHourReminder);
      setActionSuccess(
        'Registration confirmed. Automatic reminders are scheduled in My Commitments.'
      );
      setNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelClick = async () => {
    if (!registration) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      await onCancelRegistration(registration.id);
      setConfirmCancel(false);
      setActionSuccess('Your registration has been cancelled and the spot was released.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{backLabel}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left Content Column */}
        <div className="space-y-6 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <OpportunityCover
              imageUrl={opportunity.imageUrl}
              title={opportunity.title}
              cause={opportunity.cause}
              accentTone={opportunity.accentTone}
              className="aspect-[16/9] w-full"
            />

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <span className="text-blue-700">{opportunity.cause}</span>
                  <span aria-hidden="true">·</span>
                  <span>{opportunity.category}</span>
                  {opportunity.isWeekend && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-purple-700">Weekend Activity</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {opportunity.hours.toFixed(1)} volunteering hrs
                  </span>
                </div>

                {roleMode === 'student' && registration?.signupStatus === 'Approved' ? (
                  <div className="flex items-center gap-2">
                    {opportunity.status === 'Completed' && (
                      <OpportunityStatusBadge status="Completed" />
                    )}
                    <OpportunityStatusBadge status="Registered" />
                  </div>
                ) : (
                  <OpportunityStatusBadge status={opportunity.status} />
                )}
              </div>

              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
                {opportunity.title}
              </h1>

              <p className="mt-4 text-base leading-relaxed text-slate-700">
                {opportunity.description}
              </p>

              <div className="mt-8 grid grid-cols-1 gap-8 border-t border-slate-100 pt-6 sm:grid-cols-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Key Responsibilities
                  </h2>
                  <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                    {opportunity.responsibilities.map((item, index) => (
                      <li key={index} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Requirements &amp; Preparation
                  </h2>
                  <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                    {opportunity.requirements.map((item, index) => (
                      <li key={index} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Organizer Details Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Organizer Information
            </h2>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{opportunity.organizerName}</p>
                  <p className="text-xs text-slate-500">{opportunity.organizerType}</p>
                </div>
              </div>

              <a
                href={`mailto:${opportunity.organizerEmail}`}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{opportunity.organizerEmail}</span>
              </a>
            </div>
          </section>
        </div>

        {/* Right Sticky Action & Logistics Column */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Session Logistics &amp; Registration
            </h2>

            <dl className="mt-4 space-y-3.5 border-b border-slate-100 pb-5 text-sm">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Date &amp; Schedule</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {formatFullDate(opportunity.date)}
                  </dd>
                  <dd className="text-xs text-slate-600 tabular-nums">
                    {opportunity.startTime} – {opportunity.endTime} ·{' '}
                    <span className="text-slate-500">{opportunity.timezone}</span>
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Location</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{opportunity.location}</dd>
                  <dd className="text-xs text-slate-600">{opportunity.address}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium text-slate-500">Volunteering Hours</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                    {opportunity.hours.toFixed(1)} hours
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" aria-hidden="true" />
                <div className="w-full">
                  <div className="flex items-center justify-between">
                    <dt className="text-xs font-medium text-slate-500">Available Capacity</dt>
                    <dd className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {spotsLeft} of {opportunity.capacity} open
                    </dd>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        isFull ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${fillPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </dl>

            {/* Feedback Messages */}
            {actionError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
            )}

            {actionSuccess && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{actionSuccess}</span>
              </div>
            )}

            {/* Registration Actions */}
                {roleMode === 'organizer' ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                  You are viewing this listing in <strong>Organizer Portal</strong> mode. Student
                  registration is disabled while managing as an organizer.
                </div>
                {onEditOpportunity && opportunity.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => onEditOpportunity(opportunity)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-4 py-2.5 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Opportunity Details</span>
                  </button>
                )}
              </div>
            ) : opportunity.status === 'Cancelled' ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  This activity was cancelled by its organizer. All pending reminders have been
                  cancelled.
                </div>
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  Session Cancelled
                </button>
              </div>
            ) : opportunity.status === 'Completed' && !isRegistered ? (
              <div className="mt-5">
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  Session Completed
                </button>
              </div>
            ) : isRegistered && registration ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">Your Signup</span>
                    <SignupStatusBadge status={registration.signupStatus} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">Attendance</span>
                    <AttendanceStatusBadge
                      status={registration.attendanceStatus}
                      hours={registration.creditedHours}
                      isSamplePreview={registration.recordOrigin === 'sample-preview'}
                    />
                  </div>
                  {registration.note && (
                    <p className="border-t border-blue-100 pt-2 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">Note:</span> {registration.note}
                    </p>
                  )}
                </div>

                {opportunity.status !== 'Completed' &&
                  registration.attendanceStatus !== 'Approved' && (
                    <div>
                      {!confirmCancel ? (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(true)}
                          className="w-full rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50"
                        >
                          Cancel Registration
                        </button>
                      ) : (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2.5">
                          <p className="text-xs font-medium text-red-800">
                            Release your spot for this activity?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleCancelClick}
                              disabled={isSubmitting}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                            >
                              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              Confirm Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancel(false)}
                              disabled={isSubmitting}
                              className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Keep Spot
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            ) : isFull ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  All {opportunity.capacity} volunteer spots for this session are currently filled.
                  Registrations are closed while capacity is full.
                </div>
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  Capacity Full
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5" noValidate>
                <div>
                  <label
                    htmlFor="registration-note"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Note for Organizer <span className="text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    id="registration-note"
                    rows={3}
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (noteError && e.target.value.trim().length <= 240) {
                        setNoteError(null);
                      }
                    }}
                    placeholder="Share relevant skills, languages spoken, or arrival notes..."
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    {noteError ? (
                      <span className="font-medium text-red-600">{noteError}</span>
                    ) : (
                      <span className="text-slate-400">Visible to the activity organizer</span>
                    )}
                    <span className="font-mono tabular-nums text-slate-400">
                      {note.length}/240
                    </span>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={includeOneHourReminder}
                    onChange={(e) => setIncludeOneHourReminder(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span className="text-slate-600">
                    <strong className="block font-semibold text-slate-800">
                      Include 1-hour-before reminder
                    </strong>
                    24-hour and event-day alerts are scheduled automatically in{' '}
                    {opportunity.timezone}.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{isSubmitting ? 'Submitting...' : 'Register for Activity'}</span>
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
