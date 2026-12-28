import { pageTitle, pillOutline } from "@/components/studio/styles";

export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 pt-2 text-[0.875rem] text-graphite">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span>{label}</span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}

export function AuthDone({
  headingId,
  title,
  message,
  onBack,
  backLabel,
}: {
  headingId: string;
  title: string;
  message: string;
  onBack: () => void;
  backLabel: string;
}) {
  return (
    <div role="status">
      <h1 id={headingId} className={pageTitle}>
        {title}
      </h1>
      <p className="mt-3 text-graphite">{message}</p>
      <button
        type="button"
        onClick={onBack}
        className={pillOutline + " mt-6"}
      >
        {backLabel}
      </button>
    </div>
  );
}
