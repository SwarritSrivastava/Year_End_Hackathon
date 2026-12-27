import { pageTitle, pillOutline } from "@/components/studio/styles";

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
