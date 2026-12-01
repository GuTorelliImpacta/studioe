"use client";
import { useEffect, useRef } from "react";
import { dayNumber, relativeDayLabel } from "@/lib/domain/format";
import { pt } from "@/content/pt-BR";

export type DayPill = { day: string; available: boolean };

export function DayStrip({ days, selected, onSelect }: { days: DayPill[]; selected: string | null; onSelect: (d: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`);
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [selected]);
  return (
    <div ref={ref} role="radiogroup" aria-label={pt.step.dayTitle} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 py-1">
      {days.map((d) => {
        const sel = d.day === selected;
        return (
          <button
            key={d.day}
            type="button"
            role="radio"
            aria-checked={sel}
            data-day={d.day}
            disabled={!d.available}
            onClick={() => onSelect(d.day)}
            aria-label={`${relativeDayLabel(d.day)} ${dayNumber(d.day)}${d.available ? "" : `, ${pt.step.full}`}`}
            className={`flex h-[84px] w-[68px] shrink-0 snap-start flex-col items-center justify-center rounded-[var(--radius)] border-2 transition-colors duration-150 ${
              sel ? "border-text bg-text text-primary-fg" : d.available ? "border-border bg-surface hover:border-border-strong" : "border-border bg-transparent text-[#8f92c4]"
            }`}
          >
            <span className="text-[14px] font-medium">{relativeDayLabel(d.day)}</span>
            <span className="text-[24px] font-semibold leading-tight tabular-nums">{dayNumber(d.day)}</span>
            <span className="text-[12px]">{d.available ? " " : pt.step.full}</span>
          </button>
        );
      })}
    </div>
  );
}
