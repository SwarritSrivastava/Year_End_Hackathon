export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-6 text-graphite">
      <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-rule border-t-accent" />
      {label}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-field border border-danger/40 bg-danger-wash px-4 py-3 text-danger">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 font-bold underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-field border border-dashed border-rule px-4 py-5 text-graphite">{children}</p>;
}
