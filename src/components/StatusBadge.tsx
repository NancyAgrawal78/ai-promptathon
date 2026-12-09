import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { AttendanceStatus, OpportunityDisplayStatus, SignupStatus } from '../types/volunteer';

interface SignupBadgeProps {
  status: SignupStatus;
}

export const SignupStatusBadge: React.FC<SignupBadgeProps> = ({ status }) => {
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        Approved
      </span>
    );
  }
  if (status === 'Pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
        Pending
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
        <XCircle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
      <XCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      Cancelled
    </span>
  );
};

interface AttendanceBadgeProps {
  status: AttendanceStatus;
  hours?: number;
  isSamplePreview?: boolean;
}

export const AttendanceStatusBadge: React.FC<AttendanceBadgeProps> = ({
  status,
  hours,
  isSamplePreview = true,
}) => {
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        <span className="tabular-nums">
          {isSamplePreview ? 'Sample Approved' : 'Verified'}
          {typeof hours === 'number' && hours > 0 ? ` · ${hours.toFixed(1)}h` : ''}
        </span>
      </span>
    );
  }
  if (status === 'Pending Approval') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-800 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5 text-purple-600" aria-hidden="true" />
        Awaiting Organizer Review
      </span>
    );
  }
  if (status === 'Absent') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
        <AlertCircle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
        Marked Absent
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
      <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      Pending Session
    </span>
  );
};

interface OpportunityStatusBadgeProps {
  status: OpportunityDisplayStatus;
}

export const OpportunityStatusBadge: React.FC<OpportunityStatusBadgeProps> = ({ status }) => {
  if (status === 'Registered') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        Registered
      </span>
    );
  }
  if (status === 'Open') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        Open
      </span>
    );
  }
  if (status === 'Full') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
        Full
      </span>
    );
  }
  if (status === 'Cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
        <XCircle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
        Cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
      <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      Completed
    </span>
  );
};

interface SamplePreviewBannerProps {
  title?: string;
  description?: string;
}

export const SamplePreviewBanner: React.FC<SamplePreviewBannerProps> = ({
  title = 'Sample Preview Data — Not Official Verified Records',
  description = 'Activities, signups, and approved hour totals shown here use realistic sample data stored locally for UI preview. Connect your institutional backend API to issue official verified participation transcripts.',
}) => {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-slate-700"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{description}</p>
      </div>
    </div>
  );
};
