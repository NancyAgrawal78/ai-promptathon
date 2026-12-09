import React, { useState } from 'react';
import { BookOpen, Compass, HeartHandshake, Laptop, Sprout, Utensils } from 'lucide-react';
import { CauseType } from '../types/volunteer';

interface OpportunityCoverProps {
  imageUrl?: string;
  title: string;
  cause: CauseType;
  accentTone?: 'blue' | 'purple' | 'indigo';
  className?: string;
}

function getCauseVisual(cause: CauseType) {
  switch (cause) {
    case 'Education':
      return {
        Icon: BookOpen,
        bg: 'from-blue-600 via-blue-700 to-indigo-800',
        pattern: 'text-blue-200/20',
      };
    case 'Environment':
      return {
        Icon: Sprout,
        bg: 'from-blue-700 via-indigo-700 to-slate-800',
        pattern: 'text-blue-200/20',
      };
    case 'Food Security':
      return {
        Icon: Utensils,
        bg: 'from-indigo-600 via-purple-700 to-slate-900',
        pattern: 'text-indigo-200/20',
      };
    case 'Digital Inclusion':
      return {
        Icon: Laptop,
        bg: 'from-purple-600 via-indigo-700 to-blue-800',
        pattern: 'text-purple-200/20',
      };
    case 'Civic Arts':
      return {
        Icon: Compass,
        bg: 'from-purple-700 via-violet-700 to-indigo-900',
        pattern: 'text-purple-200/20',
      };
    default:
      return {
        Icon: HeartHandshake,
        bg: 'from-blue-600 via-purple-700 to-indigo-900',
        pattern: 'text-blue-200/20',
      };
  }
}

export const OpportunityCover: React.FC<OpportunityCoverProps> = ({
  imageUrl,
  title,
  cause,
  className = 'aspect-[4/3] w-full',
}) => {
  const [imgError, setImgError] = useState(false);
  const { Icon, bg, pattern } = getCauseVisual(cause);

  if (imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br ${bg} p-5 text-white ${className}`}
      aria-label={`${cause} volunteering visual for ${title}`}
    >
      <svg
        className={`pointer-events-none absolute -right-6 -bottom-6 h-40 w-40 ${pattern}`}
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="60" cy="60" r="52" stroke="currentColor" strokeWidth="2" />
        <circle cx="60" cy="60" r="34" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M20 60H100M60 20V100" stroke="currentColor" strokeWidth="1.2" />
      </svg>

      <div className="relative z-10 flex items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-blue-100">{cause}</span>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-xs">
          <Icon className="h-4.5 w-4.5 text-white" aria-hidden="true" />
        </div>
      </div>

      <div className="relative z-10">
        <p className="line-clamp-2 font-display text-base font-semibold leading-snug text-white">
          {title}
        </p>
      </div>
    </div>
  );
};
