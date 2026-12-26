type P = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const MailIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
  </svg>
);

export const UserIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="8.5" r="3.75" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </svg>
);

export const LockIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </svg>
);

export const TodayIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="5" width="17" height="15" rx="2" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <path d="m9 14.5 2 2 4-4" />
  </svg>
);

export const PlanIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M5 4.5h14M5 9.5h14M5 14.5h9M5 19.5h6" />
  </svg>
);

export const PracticeIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="m14.5 5.5 4 4L9 19H5v-4z" />
    <path d="m12.5 7.5 4 4" />
  </svg>
);

export const ProgressIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M4 20V4M4 20h16" />
    <path d="m7.5 15 3.5-4 3 2.5 5-6" />
  </svg>
);

export const GoalIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M5.5 21V4" />
    <path d="M5.5 4.5h12l-2.5 4 2.5 4h-12" />
  </svg>
);

export const PlugIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M9 3v5M15 3v5M7 8h10v3.5a5 5 0 0 1-10 0zM12 16.5V21" />
  </svg>
);

export const ChatIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M4 5.5h16v11H9.5L5 20v-3.5H4z" />
    <path d="M8 10h8M8 13h5" />
  </svg>
);

export const MenuIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const CloseIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

export const CheckIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const ChevronIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="m9 5.5 6.5 6.5L9 18.5" />
  </svg>
);

export const MicIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
  </svg>
);

export const StopIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />
  </svg>
);

export const SpeakerIcon = ({ className = "size-5" }: P) => (
  <svg {...base} className={className}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
