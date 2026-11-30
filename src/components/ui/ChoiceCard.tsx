"use client";
import { Check } from "lucide-react";

export function ChoiceCard({
  selected, onSelect, title, subtitle, children, className = "", badge,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  className?: string;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`relative flex min-h-[76px] w-full items-center gap-4 rounded-[var(--radius)] border-2 bg-surface px-4 py-4 text-left transition-colors duration-150 ease-out ${
        selected ? "border-text bg-surface-2" : "border-border hover:border-border-strong"
      } ${className}`}
    >
      {children}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[19px] font-semibold">{title}</span>
        {subtitle && <span className="text-[15px] text-muted">{subtitle}</span>}
        {badge}
      </span>
      <span
        aria-hidden="true"
        className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-text bg-text text-primary-fg" : "border-border-strong"}`}
      >
        {selected && <Check className="size-4" strokeWidth={3} />}
      </span>
    </button>
  );
}
