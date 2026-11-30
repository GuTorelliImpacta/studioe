"use client";
import { ChevronLeft } from "lucide-react";
import { pt, t } from "@/content/pt-BR";

export function StepHeader({ step, title, onBack }: { step?: number; title: string; onBack: () => void }) {
  return (
    <header className="sticky top-0 z-20 bg-bg/95 pb-3 pt-2 backdrop-blur">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="-ml-2 flex h-12 items-center gap-1 rounded-xl px-2 text-[16px] text-muted hover:text-text">
          <ChevronLeft className="size-5" /> {pt.step.back}
        </button>
        {step && <span className="text-[15px] text-muted">{t(pt.step.of, { n: step })}</span>}
      </div>
      {step && (
        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div className="h-full rounded-full bg-text transition-[width] duration-200 ease-out" style={{ width: `${(step / 4) * 100}%` }} />
        </div>
      )}
      <h1 className="mt-4 text-[28px]">{title}</h1>
    </header>
  );
}
