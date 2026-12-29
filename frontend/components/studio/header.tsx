import Link from "next/link";
import type { ReactNode } from "react";
import { StudioWordmark } from "./brand";

export function StudioPublicHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex min-h-20 w-full max-w-[1240px] flex-wrap items-center justify-between gap-x-2 gap-y-3 px-4 py-3 sm:px-8 lg:py-0">
      <Link href="/" className="rounded-field">
        <StudioWordmark />
      </Link>
      {children && (
        <nav aria-label="Account" className="flex flex-wrap items-center gap-2">
          {children}
        </nav>
      )}
    </header>
  );
}

export function StudioHeader({ children, homeHref, className = "" }: {
  children?: ReactNode;
  homeHref?: string;
  className?: string;
}) {
  return (
    <header className={"border-b border-line bg-panel " + className}>
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 lg:px-8">
        {homeHref ? (
          <Link href={homeHref} aria-label="Manabi home" className="rounded-field">
            <StudioWordmark />
          </Link>
        ) : <StudioWordmark />}
        {children}
      </div>
    </header>
  );
}
