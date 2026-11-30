"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";

export function BottomSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const startY = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className="animate-sheet pb-safe relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-border bg-surface px-4 pt-2 outline-none md:rounded-[22px]"
        onTouchStart={(e) => (startY.current = e.touches[0]?.clientY ?? null)}
        onTouchEnd={(e) => {
          const end = e.changedTouches[0]?.clientY ?? 0;
          if (startY.current !== null && end - startY.current > 90 && (panel.current?.scrollTop ?? 0) <= 0) onClose();
          startY.current = null;
        }}
      >
        <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-border-strong" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[22px]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-12 items-center justify-center rounded-full hover:bg-surface-2">
            <X className="size-6" />
          </button>
        </div>
        <div className="pb-4">{children}</div>
      </div>
    </div>
  );
}
