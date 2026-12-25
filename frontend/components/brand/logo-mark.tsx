export function LogoMark({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`select-none ${className}`} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="32" height="32" rx="8" fill="#d32f2f" />
      <path d="M6 21.5c3.3-1.6 6.6-1.6 10 0c3.4-1.6 6.7-1.6 10 0V26c-3.3-1.6-6.6-1.6-10 0c-3.4-1.6-6.7-1.6-10 0z" fill="#fff" />
      <path d="M16 21.5V26" stroke="#d32f2f" strokeWidth="1.2" />
      <path d="M8 17l5-4.5 4 2.5 6.5-7" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="7.5" r="2.6" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="flex select-none items-center gap-2.5">
      <LogoMark className="h-8 w-auto" />
      <span
        className={`text-lg font-extrabold leading-tight tracking-tight ${tone === "dark" ? "text-night-text" : "text-ink"}`}
      >
        Learning Buddy
      </span>
    </span>
  );
}
