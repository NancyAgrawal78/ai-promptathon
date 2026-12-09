import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { isDateOnWeekend } from '../services/volunteerApi';
import {
  AuthenticatedUser,
  CategoryType,
  CauseType,
  Opportunity,
  OpportunityFormValues,
} from '../types/volunteer';

interface OpportunityFormModalProps {
  isOpen: boolean;
  editingOpportunity: Opportunity | null;
  currentUser: AuthenticatedUser;
  onClose: () => void;
  onSubmit: (values: OpportunityFormValues) => Promise<void>;
}

const CAUSES: CauseType[] = [
  'Education',
  'Environment',
  'Food Security',
  'Digital Inclusion',
  'Civic Arts',
  'Health & Wellness',
];

const CATEGORIES: CategoryType[] = [
  'Tutoring & Mentoring',
  'Fieldwork & Outdoors',
  'Logistics & Pantry',
  'Tech Workshops',
  'Community Outreach',
];

const TIMEZONES = [
  { value: 'America/Los_Angeles', label: 'Pacific Time (America/Los_Angeles)' },
  { value: 'America/Denver', label: 'Mountain Time (America/Denver)' },
  { value: 'America/Chicago', label: 'Central Time (America/Chicago)' },
  { value: 'America/New_York', label: 'Eastern Time (America/New_York)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Europe/London', label: 'London (Europe/London)' },
  { value: 'Asia/Kolkata', label: 'India (Asia/Kolkata)' },
  { value: 'Australia/Sydney', label: 'Sydney (Australia/Sydney)' },
];

const EMPTY_FORM: OpportunityFormValues = {
  title: '',
  summary: '',
  description: '',
  responsibilitiesText: '',
  requirementsText: '',
  organizerName: 'Civic Impact Collective',
  organizerType: 'University Outreach Partner',
  organizerEmail: 'e.vance@civicimpact.org',
  cause: 'Education',
  category: 'Tutoring & Mentoring',
  date: '2026-12-19',
  startTime: '09:30 AM',
  endTime: '01:00 PM',
  timezone: 'America/Los_Angeles',
  location: '',
  address: '',
  isRemote: false,
  capacity: 15,
  hours: 3.5,
};

type FieldErrors = Partial<Record<keyof OpportunityFormValues, string>>;

export const OpportunityFormModal: React.FC<OpportunityFormModalProps> = ({
  isOpen,
  editingOpportunity,
  currentUser,
  onClose,
  onSubmit,
}) => {
  const [values, setValues] = useState<OpportunityFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingOpportunity) {
      setValues({
        title: editingOpportunity.title,
        summary: editingOpportunity.summary,
        description: editingOpportunity.description,
        responsibilitiesText: editingOpportunity.responsibilities.join('\n'),
        requirementsText: editingOpportunity.requirements.join('\n'),
        organizerName: editingOpportunity.organizerName,
        organizerType: editingOpportunity.organizerType,
        organizerEmail: editingOpportunity.organizerEmail,
        cause: editingOpportunity.cause,
        category: editingOpportunity.category,
        date: editingOpportunity.date,
        startTime: editingOpportunity.startTime,
        endTime: editingOpportunity.endTime,
        timezone: editingOpportunity.timezone || 'America/Los_Angeles',
        location: editingOpportunity.location,
        address: editingOpportunity.address,
        isRemote: editingOpportunity.isRemote,
        capacity: editingOpportunity.capacity,
        hours: editingOpportunity.hours,
      });
    } else {
      setValues({
        ...EMPTY_FORM,
        organizerName: currentUser.organizationName || currentUser.fullName,
        organizerType: currentUser.organizationType || 'Community Organization',
        organizerEmail: currentUser.email,
      });
    }
    setErrors({});
    setSubmitError(null);
  }, [isOpen, editingOpportunity, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const updateField = <K extends keyof OpportunityFormValues>(
    field: K,
    val: OpportunityFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (values.title.trim().length < 5) {
      next.title = 'Enter a descriptive title (at least 5 characters).';
    }
    if (values.summary.trim().length < 15) {
      next.summary = 'Provide a short card summary (at least 15 characters).';
    }
    if (values.description.trim().length < 25) {
      next.description = 'Provide full activity details (at least 25 characters).';
    }
    if (!values.organizerName.trim()) {
      next.organizerName = 'Organizer name is required.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.organizerEmail.trim())) {
      next.organizerEmail = 'Enter a valid organizer contact email.';
    }
    if (!values.date) {
      next.date = 'Select an activity date.';
    }
    if (!values.startTime.trim()) {
      next.startTime = 'Enter a start time.';
    }
    if (!values.endTime.trim()) {
      next.endTime = 'Enter an end time.';
    }
    if (!values.isRemote && !values.location.trim()) {
      next.location = 'Specify neighborhood or campus hub.';
    }
    if (!values.address.trim()) {
      next.address = values.isRemote
        ? 'Specify virtual meeting instructions.'
        : 'Enter street address or room location.';
    }
    const minCap = editingOpportunity ? Math.max(1, editingOpportunity.registeredCount) : 1;
    if (
      Number.isNaN(values.capacity) ||
      !Number.isInteger(values.capacity) ||
      values.capacity < minCap ||
      values.capacity > 500
    ) {
      next.capacity = editingOpportunity && editingOpportunity.registeredCount > 0
        ? `Capacity must be a whole number between ${minCap} (current signups) and 500.`
        : 'Capacity must be a whole number between 1 and 500 volunteers.';
    }
    if (Number.isNaN(values.hours) || values.hours < 0.5 || values.hours > 24) {
      next.hours = 'Volunteering hours must be between 0.5 and 24.';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(values);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save opportunity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const weekendDetected = isDateOnWeekend(values.date);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opportunity-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="opportunity-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              {editingOpportunity ? 'Edit Opportunity' : 'Create Volunteering Opportunity'}
            </h2>
            <p className="text-xs text-slate-500">
              Fields marked with * are validated before publishing to the Student catalog.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {editingOpportunity && editingOpportunity.registeredCount > 0 && (
            <div className="rounded-lg border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-xs text-purple-900">
              Changes to schedule, location, timezone, or details will automatically notify all{' '}
              <strong className="tabular-nums">{editingOpportunity.registeredCount}</strong>{' '}
              currently registered/waitlisted students with previous and updated values.
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div>
            <label htmlFor="opp-title" className="block text-xs font-semibold text-slate-700">
              Activity Title *
            </label>
            <input
              id="opp-title"
              type="text"
              value={values.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="e.g., Sunday STEM Homework & Robotics Drop-In"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-600/15"
            />
            {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="opp-cause" className="block text-xs font-semibold text-slate-700">
                Cause *
              </label>
              <select
                id="opp-cause"
                value={values.cause}
                onChange={(e) => setValues({ ...values, cause: e.target.value as CauseType })}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              >
                {CAUSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="opp-category" className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <select
                id="opp-category"
                value={values.category}
                onChange={(e) =>
                  setValues({ ...values, category: e.target.value as CategoryType })
                }
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="opp-summary" className="block text-xs font-semibold text-slate-700">
              Card Summary *
            </label>
            <input
              id="opp-summary"
              type="text"
              value={values.summary}
              onChange={(e) => updateField('summary', e.target.value)}
              placeholder="One-sentence overview shown on the Find Opportunities grid"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
            />
            {errors.summary && <p className="mt-1 text-xs text-red-600">{errors.summary}</p>}
          </div>

          <div>
            <label htmlFor="opp-desc" className="block text-xs font-semibold text-slate-700">
              Full Description *
            </label>
            <textarea
              id="opp-desc"
              rows={3}
              value={values.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Describe the impact, participant group, and session structure..."
              className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600">{errors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="opp-date" className="block text-xs font-semibold text-slate-700">
                Session Date *
              </label>
              <input
                id="opp-date"
                type="date"
                value={values.date}
                onChange={(e) => updateField('date', e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {weekendDetected ? (
                  <span className="font-medium text-purple-700">
                    Weekend date detected (matches Weekend filter)
                  </span>
                ) : (
                  'Weekday session'
                )}
              </p>
              {errors.date && <p className="mt-1 text-xs text-red-600">{errors.date}</p>}
            </div>

            <div>
              <label htmlFor="opp-start" className="block text-xs font-semibold text-slate-700">
                Start Time *
              </label>
              <input
                id="opp-start"
                type="text"
                value={values.startTime}
                onChange={(e) => updateField('startTime', e.target.value)}
                placeholder="09:00 AM"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.startTime && <p className="mt-1 text-xs text-red-600">{errors.startTime}</p>}
            </div>

            <div>
              <label htmlFor="opp-end" className="block text-xs font-semibold text-slate-700">
                End Time *
              </label>
              <input
                id="opp-end"
                type="text"
                value={values.endTime}
                onChange={(e) => updateField('endTime', e.target.value)}
                placeholder="12:30 PM"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.endTime && <p className="mt-1 text-xs text-red-600">{errors.endTime}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="opp-timezone" className="block text-xs font-semibold text-slate-700">
              Event Timezone *
            </label>
            <select
              id="opp-timezone"
              value={values.timezone}
              onChange={(e) => updateField('timezone', e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
              {!TIMEZONES.some((tz) => tz.value === values.timezone) && (
                <option value={values.timezone}>{values.timezone}</option>
              )}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              Automatic 24h, event-day, and 1h reminders are scheduled in this timezone.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="opp-capacity" className="block text-xs font-semibold text-slate-700">
                Volunteer Capacity *
              </label>
              <input
                id="opp-capacity"
                type="number"
                min={editingOpportunity ? Math.max(1, editingOpportunity.registeredCount) : 1}
                max={500}
                value={values.capacity}
                onChange={(e) => updateField('capacity', Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.capacity && <p className="mt-1 text-xs text-red-600">{errors.capacity}</p>}
            </div>

            <div>
              <label htmlFor="opp-hours" className="block text-xs font-semibold text-slate-700">
                Volunteering Hours *
              </label>
              <input
                id="opp-hours"
                type="number"
                step="0.5"
                min={0.5}
                max={24}
                value={values.hours}
                onChange={(e) => updateField('hours', Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.hours && <p className="mt-1 text-xs text-red-600">{errors.hours}</p>}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={values.isRemote}
                onChange={(e) => setValues({ ...values, isRemote: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-600"
              />
              <span>This is a Remote / Virtual volunteering activity</span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!values.isRemote && (
                <div>
                  <label htmlFor="opp-location" className="block text-xs font-semibold text-slate-700">
                    Area / Campus Hub *
                  </label>
                  <input
                    id="opp-location"
                    type="text"
                    value={values.location}
                    onChange={(e) => updateField('location', e.target.value)}
                    placeholder="e.g., Downtown Library"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                  />
                  {errors.location && (
                    <p className="mt-1 text-xs text-red-600">{errors.location}</p>
                  )}
                </div>
              )}

              <div className={values.isRemote ? 'sm:col-span-2' : ''}>
                <label htmlFor="opp-address" className="block text-xs font-semibold text-slate-700">
                  {values.isRemote ? 'Meeting Link Instructions *' : 'Street Address & Room *'}
                </label>
                <input
                  id="opp-address"
                  type="text"
                  value={values.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder={
                    values.isRemote
                      ? 'Virtual room link sent 24 hours prior'
                      : '410 Oakridge Ave, Room 2B'
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                />
                {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="opp-org-name" className="block text-xs font-semibold text-slate-700">
                Organizer Name *
              </label>
              <input
                id="opp-org-name"
                type="text"
                value={values.organizerName}
                onChange={(e) => updateField('organizerName', e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.organizerName && (
                <p className="mt-1 text-xs text-red-600">{errors.organizerName}</p>
              )}
            </div>

            <div>
              <label htmlFor="opp-org-email" className="block text-xs font-semibold text-slate-700">
                Contact Email *
              </label>
              <input
                id="opp-org-email"
                type="email"
                value={values.organizerEmail}
                onChange={(e) => updateField('organizerEmail', e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
              {errors.organizerEmail && (
                <p className="mt-1 text-xs text-red-600">{errors.organizerEmail}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="opp-resp" className="block text-xs font-semibold text-slate-700">
                Responsibilities <span className="font-normal text-slate-400">(one per line)</span>
              </label>
              <textarea
                id="opp-resp"
                rows={3}
                value={values.responsibilitiesText}
                onChange={(e) => setValues({ ...values, responsibilitiesText: e.target.value })}
                placeholder="Guide small-group exercises&#10;Support setup and cleanup"
                className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="opp-req" className="block text-xs font-semibold text-slate-700">
                Requirements <span className="font-normal text-slate-400">(one per line)</span>
              </label>
              <textarea
                id="opp-req"
                rows={3}
                value={values.requirementsText}
                onChange={(e) => setValues({ ...values, requirementsText: e.target.value })}
                placeholder="Arrive 10 minutes early&#10;No prior experience required"
                className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : editingOpportunity
                    ? 'Save Changes'
                    : 'Publish Opportunity'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
