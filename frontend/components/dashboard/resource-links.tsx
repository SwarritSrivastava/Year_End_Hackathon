import type { ResourceRef } from "@/lib/api";

const KIND_LABEL: Record<string, string> = {
  course: "Course",
  video: "Videos",
  book: "Free book",
  practice: "Practice",
  paper: "Paper",
  tool: "Tool",
  guide: "Guide",
  dataset: "Dataset",
};

export function ResourceLinks({ resources, className = "", compact = false }: { resources: ResourceRef[]; className?: string; compact?: boolean }) {
  if (!resources.length) return null;
  return (
    <ul className={`space-y-1.5 text-[0.9375rem] ${className}`}>
      {resources.map((r) => (
        <li key={r.resource_id} className="flex items-start gap-2">
          <svg aria-hidden viewBox="0 0 24 24" className="mt-1 size-4 shrink-0 text-graphite" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </svg>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-bold text-ink underline decoration-graphite/40 underline-offset-4 hover:decoration-ink">
            {r.title}
          </a>
          <span className="text-[0.8125rem] text-graphite">
            {r.provider} · {(KIND_LABEL[r.kind] ?? r.kind).toLowerCase()}
          </span>
          {!compact && r.find && <span className="text-graphite">({r.find})</span>}
          {!compact && r.how_to_use && <span className="basis-full text-graphite">{r.how_to_use}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
