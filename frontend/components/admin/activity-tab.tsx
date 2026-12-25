"use client";

import { useState } from "react";
import { adminApi, type AuditEntry } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { AuditList, btnSecondary, Card } from "./ui";

export function ActivityTab({ openTarget }: { openTarget: (t: string) => void }) {
  const [round, setRound] = useState(0);
  const first = useAsync(() => adminApi.audit(), [round]);
  const [more, setMore] = useState<AuditEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (first.error) return <ErrorNote message={first.error} onRetry={first.retry} />;
  if (!first.data) return <Loading label="Loading the activity log…" />;
  const items = [...first.data, ...more];

  return (
    <Card
      title="Activity log"
      id="al-h"
      className="max-w-4xl"
      action={
        <button type="button" onClick={() => { setMore([]); setDone(false); setRound((r) => r + 1); }} className="text-[0.9375rem] font-bold text-accent">
          Refresh
        </button>
      }
    >
      <AuditList items={items} onTarget={openTarget} />
      {!done && items.length >= 50 && (
        <button
          type="button"
          disabled={busy}
          className={btnSecondary + " mt-3"}
          onClick={async () => {
            setBusy(true);
            const next = await adminApi.audit(items[items.length - 1].id).catch(() => []);
            setMore((m) => [...m, ...next]);
            if (next.length < 50) setDone(true);
            setBusy(false);
          }}
        >
          {busy ? "Loading…" : "Older entries"}
        </button>
      )}
    </Card>
  );
}
