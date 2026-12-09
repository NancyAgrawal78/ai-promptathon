import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, UserCog, X } from 'lucide-react';
import { AuthenticatedUser, CauseType, ProfileUpdatePayload } from '../types/volunteer';

interface ProfileModalProps {
  isOpen: boolean;
  user: AuthenticatedUser;
  onClose: () => void;
  onSave: (payload: ProfileUpdatePayload) => Promise<void>;
}

const INTEREST_OPTIONS: CauseType[] = [
  'Education',
  'Environment',
  'Food Security',
  'Digital Inclusion',
  'Civic Arts',
  'Health & Wellness',
];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  user,
  onClose,
  onSave,
}) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [college, setCollege] = useState(user.college || '');
  const [course, setCourse] = useState(user.course || '');
  const [interests, setInterests] = useState<string[]>(user.interests || []);
  const [organizationName, setOrganizationName] = useState(user.organizationName || '');
  const [organizationType, setOrganizationType] = useState(user.organizationType || '');
  const [organizationDetails, setOrganizationDetails] = useState(user.organizationDetails || '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(user.fullName);
    setCollege(user.college || '');
    setCourse(user.course || '');
    setInterests(user.interests || []);
    setOrganizationName(user.organizationName || '');
    setOrganizationType(user.organizationType || '');
    setOrganizationDetails(user.organizationDetails || '');
    setError(null);
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleInterest = (cause: string) => {
    setInterests((prev) =>
      prev.includes(cause) ? prev.filter((item) => item !== cause) : [...prev, cause]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    const payload: ProfileUpdatePayload = {
      fullName: fullName.trim(),
    };

    if (user.role === 'student') {
      if (college.trim().length < 2 || course.trim().length < 2) {
        setError('Please provide both your college/university and course.');
        return;
      }
      if (interests.length === 0) {
        setError('Select at least one volunteering interest.');
        return;
      }
      payload.college = college.trim();
      payload.course = course.trim();
      payload.interests = interests;
    } else if (user.role === 'organizer') {
      if (organizationName.trim().length < 2) {
        setError('Organization name is required.');
        return;
      }
      if (organizationDetails.trim().length < 15) {
        setError('Organization details must be at least 15 characters.');
        return;
      }
      payload.organizationName = organizationName.trim();
      payload.organizationType = organizationType.trim() || 'Community Organization';
      payload.organizationDetails = organizationDetails.trim();
    }

    setIsSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <UserCog className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="profile-modal-title" className="font-display text-base font-bold text-slate-900">
                Manage Account Profile
              </h2>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="profile-fullname" className="block text-xs font-semibold text-slate-700">
              Full Name
            </label>
            <input
              id="profile-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          {user.role === 'student' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-college" className="block text-xs font-semibold text-slate-700">
                    College / University
                  </label>
                  <input
                    id="profile-college"
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-course" className="block text-xs font-semibold text-slate-700">
                    Course / Program
                  </label>
                  <input
                    id="profile-course"
                    type="text"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Volunteering Interests (used for rule-based recommendations)
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((cause) => {
                    const selected = interests.includes(cause);
                    return (
                      <button
                        key={cause}
                        type="button"
                        onClick={() => toggleInterest(cause)}
                        aria-pressed={selected}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {cause}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {user.role === 'organizer' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-org-name" className="block text-xs font-semibold text-slate-700">
                    Organization Name
                  </label>
                  <input
                    id="profile-org-name"
                    type="text"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-org-type" className="block text-xs font-semibold text-slate-700">
                    Organization Type
                  </label>
                  <input
                    id="profile-org-type"
                    type="text"
                    value={organizationType}
                    onChange={(e) => setOrganizationType(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-org-details" className="block text-xs font-semibold text-slate-700">
                  Organization Details
                </label>
                <textarea
                  id="profile-org-details"
                  rows={3}
                  value={organizationDetails}
                  onChange={(e) => setOrganizationDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
