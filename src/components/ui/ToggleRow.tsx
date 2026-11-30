"use client";

export function ToggleRow({ label, price, checked, onChange }: { label: string; price: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex min-h-[64px] w-full items-center justify-between gap-4 rounded-[var(--radius)] border bg-surface px-4 text-left transition-colors duration-150 ${
        checked ? "border-text" : "border-border hover:border-border-strong"
      }`}
    >
      <span className="text-[18px] font-medium">
        {label} <span className="text-muted">· {price}</span>
      </span>
      <span aria-hidden="true" className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? "bg-text" : "bg-border-strong"}`}>
        <span
          className={`absolute top-1 size-6 rounded-full transition-transform duration-150 ease-out ${checked ? "translate-x-7 bg-primary-fg" : "translate-x-1 bg-text"}`}
        />
      </span>
    </button>
  );
}
