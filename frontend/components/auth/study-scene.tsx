export function StudyScene({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`relative mx-auto aspect-[6/5] w-full max-w-[34rem] select-none ${className}`}>
      <svg viewBox="0 0 480 400" className="absolute inset-0 h-full w-full">
        <circle cx="250" cy="250" r="150" fill="#b30101" />
        <circle cx="250" cy="250" r="150" fill="none" stroke="#ff8a80" strokeWidth="2" strokeDasharray="2 10" />
        <ellipse cx="240" cy="386" rx="210" ry="10" fill="#8f1414" />

        <rect x="196" y="196" width="108" height="110" rx="18" fill="#8f1414" />

        <path d="M200 300 C200 236 214 214 250 214 C286 214 300 236 300 300 Z" fill="#262626" />
        <path d="M262 216 C288 222 300 244 300 300 L270 300 C276 262 272 236 262 216 Z" fill="#1a1a1a" />
        <path d="M232 214 Q250 232 268 214" fill="none" stroke="#5e5e5e" strokeWidth="3" strokeLinecap="round" />
        <rect x="241" y="190" width="18" height="24" rx="6" fill="#b97a57" />
        <circle cx="250" cy="170" r="28" fill="#c98d6b" />
        <path d="M222 168 C220 138 240 130 254 132 C272 133 282 146 279 166 C270 156 256 152 240 156 C232 158 226 162 222 168 Z" fill="#1f1f1f" />
        <path d="M238 176 q4 3 8 0 M256 176 q4 3 8 0" fill="none" stroke="#5a3a28" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M245 188 q5 3 10 0" fill="none" stroke="#8a5a40" strokeWidth="2" strokeLinecap="round" />

        <rect x="20" y="292" width="440" height="14" rx="3" fill="#ffffff" />
        <rect x="20" y="304" width="440" height="5" fill="#f3c9c9" />
        <rect x="44" y="309" width="12" height="74" fill="#f3c9c9" />
        <rect x="424" y="309" width="12" height="74" fill="#f3c9c9" />

        <rect x="186" y="214" width="128" height="78" rx="7" fill="#f4f4f4" />
        <rect x="186" y="214" width="128" height="4" rx="2" fill="#ffffff" />
        <path d="M300 214 h7 a7 7 0 0 1 7 7 v71 h-14 Z" fill="#d9d9d9" />
        <rect x="236" y="258" width="8" height="12" fill="#d32f2f" />
        <rect x="246" y="250" width="8" height="20" fill="#d32f2f" />
        <rect x="256" y="242" width="8" height="28" fill="#d32f2f" />
        <rect x="174" y="288" width="152" height="6" rx="3" fill="#b4b4b4" />
        <circle cx="178" cy="290" r="9" fill="#c98d6b" />
        <circle cx="322" cy="290" r="9" fill="#c98d6b" />

        <rect x="58" y="276" width="92" height="16" rx="2" fill="#ff8a80" />
        <rect x="62" y="260" width="84" height="16" rx="2" fill="#ffffff" />
        <rect x="54" y="244" width="88" height="16" rx="2" fill="#8f1414" />
        <rect x="58" y="279" width="4" height="10" fill="#b30101" />
        <rect x="66" y="263" width="4" height="10" fill="#f3c9c9" />
        <rect x="58" y="247" width="4" height="10" fill="#5e5e5e" />

        <path d="M100 196 h18 v26 l26 52 a10 10 0 0 1 -9 14 h-52 a10 10 0 0 1 -9 -14 l26 -52 Z" fill="#ffffff" opacity="0.92" transform="translate(16 -46)" />
        <path d="M100 252 h18 l14 28 a6 6 0 0 1 -5 9 h-36 a6 6 0 0 1 -5 -9 Z" fill="#ff8a80" transform="translate(16 -46)" />
        <rect x="114" y="146" width="22" height="6" rx="2" fill="#f3c9c9" />
        <circle cx="122" cy="224" r="3" fill="#ffffff" />
        <circle cx="132" cy="216" r="2" fill="#ffffff" />
        <circle cx="126" cy="206" r="2.5" fill="#ffffff" />

        <rect x="356" y="258" width="34" height="34" rx="5" fill="#ffffff" />
        <path d="M390 266 h6 a8 8 0 0 1 0 16 h-6" fill="none" stroke="#ffffff" strokeWidth="5" />
        <rect x="356" y="258" width="34" height="7" rx="3" fill="#b4b4b4" />
        <path d="M366 250 q-6 -8 0 -16 q6 -8 0 -16 M380 250 q-6 -8 0 -16" fill="none" stroke="#f3c9c9" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />

        <g transform="rotate(-12 420 286)">
          <rect x="396" y="282" width="48" height="7" rx="1" fill="#f4f4f4" />
          <path d="M444 282 l10 3.5 -10 3.5 Z" fill="#e7c9a0" />
          <rect x="390" y="282" width="7" height="7" fill="#1f1f1f" />
        </g>
      </svg>

      <div className="absolute top-0 left-0 hidden w-[13.5rem] max-w-[48%] sm:block -rotate-2 rounded-xl bg-surface p-3 text-ink shadow-[0_6px_0_#8f1414] sm:p-4">
        <p className="flex justify-between gap-2 text-[0.8125rem] text-graphite">
          <span className="font-bold text-ink">Today</span>
          <span className="whitespace-nowrap">1 h 30 min</span>
        </p>
        <ul className="mt-2 space-y-1.5 text-[0.8125rem] leading-snug">
          <PlanRow done label="Mass transfer" tag="Revision" />
          <PlanRow label="Pandas groupby" tag="New" />
          <PlanRow label="10 GATE PYQs" tag="New" />
        </ul>
      </div>

      <div className="absolute top-0 right-0 flex sm:top-[24%] rotate-2 items-center gap-3 rounded-xl bg-surface p-3 text-ink shadow-[0_6px_0_#8f1414]">
        <Ring value={66} />
        <p className="text-[0.8125rem] leading-snug">
          <span className="block font-bold">Ready for your goal</span>
          <span className="text-graphite">Data scientist, sem 5</span>
        </p>
      </div>
    </div>
  );
}

function PlanRow({ label, tag, done = false }: { label: string; tag: "New" | "Revision"; done?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={`grid size-4 shrink-0 place-items-center rounded-[4px] border-2 ${done ? "border-accent bg-accent" : "border-rule"}`}
      >
        {done && (
          <svg viewBox="0 0 12 12" className="size-3">
            <path d="M2.5 6.5 5 9l4.5-6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className={`min-w-0 flex-1 truncate ${done ? "text-graphite line-through" : ""}`}>{label}</span>
      <span
        className={`shrink-0 rounded-md px-1.5 text-[0.75rem] font-bold ${
          tag === "New" ? "bg-accent-wash text-accent-strong" : "bg-chalk text-ink ring-1 ring-rule"
        }`}
      >
        {tag}
      </span>
    </li>
  );
}

function Ring({ value }: { value: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 44 44" className="size-11 shrink-0">
      <circle cx="22" cy="22" r={r} fill="none" stroke="#fdecec" strokeWidth="5" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke="#d32f2f"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(c * value) / 100} ${c}`}
        transform="rotate(-90 22 22)"
      />
      <text x="22" y="26" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1f1f1f">
        {value}%
      </text>
    </svg>
  );
}
