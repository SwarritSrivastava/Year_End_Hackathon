"use client";

import { useDashboard } from "@/components/dashboard/context";

export function StudioPage({ children, companion, companionLabel }: { children: React.ReactNode; companion?: React.ReactNode; companionLabel?: string }) {
  const { chatOpen } = useDashboard();
  return (
    <div className="xl:flex">
      <div className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:px-8 lg:py-8">{children}</div>
      {companion && (
        <aside
          aria-label={companionLabel}
          className={
            "flex flex-col gap-6 border-t border-line bg-panel p-4 max-lg:pb-40 sm:p-6 xl:sticky xl:top-0 xl:h-dvh xl:w-[360px] xl:shrink-0 xl:overflow-y-auto xl:border-t-0 xl:border-l " +
            (chatOpen ? "xl:hidden" : "")
          }
        >
          {companion}
        </aside>
      )}
    </div>
  );
}
