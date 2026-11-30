"use client";

export function SlotGrid({ slots, onPick, selected }: { slots: { label: string; value: string }[]; onPick: (v: string) => void; selected?: string | null }) {
  return (
    <div role="radiogroup" aria-label="Horários livres" className="grid grid-cols-3 gap-3">
      {slots.map((s) => (
        <button
          key={s.value}
          type="button"
          role="radio"
          aria-checked={selected === s.value}
          onClick={() => onPick(s.value)}
          className={`h-14 rounded-[var(--radius)] border-2 text-[20px] font-semibold tabular-nums transition-colors duration-150 ${
            selected === s.value ? "border-text bg-text text-primary-fg" : "border-border bg-surface hover:border-text"
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
