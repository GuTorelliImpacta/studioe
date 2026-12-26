"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type Tone = "info" | "success" | "error";
type ToastItem = { id: number; text: string; tone: Tone };
const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const show = useCallback((text: string, tone: Tone = "info") => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((l) => l.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4"
      >
        {items.map((i) => (
          <div
            key={i.id}
            className={`animate-in pointer-events-auto w-full max-w-md rounded-[var(--radius)] border px-4 py-3 text-[15px] font-medium shadow-lg shadow-black/40 ${
              i.tone === "error"
                ? "border-danger/50 bg-[#2a0f35] text-text"
                : i.tone === "success"
                  ? "border-success/50 bg-[#0a2a36] text-text"
                  : "border-border-strong bg-surface-2 text-text"
            }`}
          >
            {i.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
