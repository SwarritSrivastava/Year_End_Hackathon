import { BookSymbol } from "@/components/ui/symbols";

export function StudioMark({ className = "size-10" }: { className?: string }) {
  return (
    <span className={"inline-flex shrink-0 items-center justify-center rounded-field bg-ink text-white " + className}>
      <BookSymbol className="size-[22px]" />
    </span>
  );
}

export function StudioWordmark() {
  return (
    <span className="flex items-center gap-2">
      <StudioMark />
      <span className="text-headline">Manabi</span>
    </span>
  );
}

export function BookStack({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 300" className={"w-full max-w-[340px] " + className} role="img" aria-label="Stacked pastel study books">
      <rect x="40" y="218" width="280" height="44" rx="10" fill="#DDD4FC" stroke="#18181B" strokeWidth="2" />
      <rect x="56" y="232" width="120" height="10" rx="5" fill="#FFFFFF" />
      <rect x="55" y="168" width="250" height="44" rx="10" fill="#F7C5C8" stroke="#18181B" strokeWidth="2" />
      <rect x="190" y="182" width="90" height="10" rx="5" fill="#FFFFFF" />
      <rect x="48" y="118" width="264" height="44" rx="10" fill="#FADCB8" stroke="#18181B" strokeWidth="2" />
      <rect x="70" y="132" width="110" height="10" rx="5" fill="#FFFFFF" />
      <rect x="65" y="68" width="230" height="44" rx="10" fill="#C3F0D9" stroke="#18181B" strokeWidth="2" />
      <rect x="175" y="82" width="95" height="10" rx="5" fill="#FFFFFF" />
      <rect x="90" y="22" width="180" height="40" rx="10" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
      <text x="180" y="48" textAnchor="middle" fontSize="14" fontWeight="700" fill="#18181B">
        Manabi Notebook
      </text>
    </svg>
  );
}
