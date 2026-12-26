import type { BuddyProposal } from "@/lib/api/dashboard-types";
import { chip, pillDark, pillLight } from "./styles";

export function ProposalCard({
  proposal,
  running,
  disabled,
  onConfirm,
  onDismiss,
}: {
  proposal: BuddyProposal;
  running: boolean;
  disabled: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-panel bg-pastel-peach p-6 text-ink">
      <span className={chip}>Suggested change</span>
      <h3 className="text-headline break-words">{proposal.title}</h3>
      {proposal.detail && (
        <p className="rounded-field border border-line bg-surface p-2 text-body-sm break-words">
          <strong>What changes:</strong> {proposal.detail}
        </p>
      )}
      {running ? (
        <p role="status" className="pt-1 text-label">
          Updating your plan…
        </p>
      ) : (
        <div className="flex items-center gap-2 pt-1">
          <button type="button" disabled={disabled} onClick={onConfirm} className={pillDark + " flex-1"}>
            Yes, do it
          </button>
          <button type="button" disabled={disabled} onClick={onDismiss} className={pillLight + " flex-1"}>
            Not now
          </button>
        </div>
      )}
    </div>
  );
}
