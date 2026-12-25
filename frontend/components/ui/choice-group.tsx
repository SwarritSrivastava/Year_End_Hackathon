import { useId } from "react";

export function ChoiceGroup<T extends string | number>({
  legend,
  hint,
  error,
  options,
  value,
  onChange,
  name,
}: {
  legend: string;
  hint?: string;
  error?: string;
  options: { value: T; label: string; detail?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  name?: string;
}) {
  const auto = useId();
  const groupName = name ?? auto;
  const errorId = error ? `${groupName}-error` : undefined;
  return (
    <fieldset aria-describedby={errorId}>
      <legend className="mb-1.5 font-bold">{legend}</legend>
      {hint && <p className="mb-2 text-[0.9375rem] text-graphite">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={String(o.value)}
              className={
                "flex min-h-12 cursor-pointer flex-col justify-center rounded-field border px-4 py-2 transition-colors " +
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent " +
                (checked ? "border-accent bg-accent-wash" : "border-rule bg-surface hover:border-graphite")
              }
            >
              <input
                type="radio"
                name={groupName}
                className="sr-only"
                checked={checked}
                onChange={() => onChange(o.value)}
              />
              <span className="font-bold">{o.label}</span>
              {o.detail && <span className="text-[0.875rem] text-graphite">{o.detail}</span>}
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-[0.9375rem] text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
