import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { StudioMark } from "./brand";

type StudioNavigationItem = {
  label: string;
  mobileLabel?: string;
  Icon: ComponentType;
  active: boolean;
} & ({ href: string } | { onSelect: () => void });

export function StudioNavigation({ label, items, homeHref, showLabels = false, footer }: {
  label: string;
  items: StudioNavigationItem[];
  homeHref?: string;
  showLabels?: boolean;
  footer?: ReactNode;
}) {
  return (
    <>
      <aside className="sticky top-0 z-10 hidden h-dvh w-[76px] shrink-0 flex-col items-center justify-between gap-6 overflow-y-auto border-r border-line bg-panel py-6 lg:flex">
        <div className="flex flex-col items-center gap-6">
          {homeHref ? (
            <Link href={homeHref} aria-label="Manabi home" className="rounded-field">
              <StudioMark className="size-11" />
            </Link>
          ) : <StudioMark className="size-11" />}
          <nav aria-label={label}>
            <ul className="flex flex-col items-center gap-2">
              {items.map((item) => (
                <li key={item.label}>
                  <NavigationControl item={item} className="flex w-full flex-col items-center gap-0.5 rounded-field px-1">
                    <span className={"flex size-11 items-center justify-center rounded-full " + (
                      item.active ? "bg-ink text-white" : "border border-line bg-surface text-ink hover:bg-panel-hover"
                    )}>
                      <item.Icon />
                    </span>
                    {showLabels && <span className="text-[0.625rem] leading-tight font-semibold text-ink">{item.label}</span>}
                  </NavigationControl>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {footer}
      </aside>
      <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {items.map((item) => (
          <NavigationControl
            key={item.label}
            item={item}
            accessibleLabel={item.mobileLabel ?? item.label}
            className={"flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-center text-[0.625rem] leading-tight font-semibold min-[360px]:text-[0.6875rem] " + (item.active ? "text-ink" : "text-graphite")}
          >
            <span className={"flex h-8 w-12 max-w-full items-center justify-center rounded-full " + (item.active ? "bg-ink text-white" : "")}>
              <item.Icon />
            </span>
            <span className="whitespace-nowrap">{item.mobileLabel ?? item.label}</span>
          </NavigationControl>
        ))}
      </nav>
    </>
  );
}

function NavigationControl({ item, accessibleLabel = item.label, className, children }: {
  item: StudioNavigationItem;
  accessibleLabel?: string;
  className: string;
  children: ReactNode;
}) {
  const props = { "aria-label": accessibleLabel, "aria-current": item.active ? "page" as const : undefined, title: item.label, className };
  return "href" in item
    ? <Link href={item.href} {...props}>{children}</Link>
    : <button type="button" onClick={item.onSelect} {...props}>{children}</button>;
}
