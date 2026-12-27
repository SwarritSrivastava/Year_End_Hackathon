export function ReadinessRing({ value, size, strokeWidth = 4, showValue = false }: {
  value: number;
  size: number;
  strokeWidth?: number;
  showValue?: boolean;
}) {
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;

  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0 items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={center} cy={center} r={radius} fill="none" stroke="var(--color-panel-hover)" strokeWidth={strokeWidth} />
        <circle cx={center} cy={center} r={radius} fill="none" stroke="var(--color-ink)" strokeWidth={strokeWidth} strokeLinecap="round" strokeDasharray={`${circumference * value} ${circumference}`} />
      </svg>
      {showValue && <span className="absolute text-label-sm">{Math.round(value * 100)}%</span>}
    </span>
  );
}
