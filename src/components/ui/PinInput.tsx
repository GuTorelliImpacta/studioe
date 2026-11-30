"use client";
import { Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";

export function PinInput({
  value, onChange, label, id = "pin", error, autoFocus, onComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  id?: string;
  error?: string | null;
  autoFocus?: boolean;
  onComplete?: (v: string) => void;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [visible, setVisible] = useState(false);
  const digits = [0, 1, 2, 3].map((i) => value[i] ?? "");

  const set = (next: string) => {
    const v = next.replace(/\D/g, "").slice(0, 4);
    onChange(v);
    if (v.length === 4) onComplete?.(v);
    return v;
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend id={`${id}-label`} className="mb-2 text-[16px] font-medium">{label}</legend>
      <div className="flex items-center gap-3">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={i === 0 ? id : undefined}
            aria-label={`Dígito ${i + 1} de 4`}
            type={visible ? "text" : "password"}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={1}
            autoFocus={autoFocus && i === 0}
            value={d}
            aria-invalid={!!error || undefined}
            onFocus={(e) => e.target.select()}
            onPaste={(e) => {
              e.preventDefault();
              const v = set(e.clipboardData.getData("text"));
              refs.current[Math.min(v.length, 3)]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) {
                e.preventDefault();
                set(value.slice(0, i - 1));
                refs.current[i - 1]?.focus();
              }
            }}
            onChange={(e) => {
              const ch = e.target.value.replace(/\D/g, "").slice(-1);
              if (!ch) {
                set(value.slice(0, i) + value.slice(i + 1));
                return;
              }
              const arr = digits.slice();
              arr[i] = ch;
              const v = set(arr.join(""));
              if (i < 3 && v.length > i) refs.current[i + 1]?.focus();
            }}
            className={`size-16 rounded-[var(--radius)] border bg-surface text-center text-[28px] font-semibold outline-none focus:border-text ${error ? "border-danger" : "border-border-strong"}`}
          />
        ))}
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Esconder senha" : "Mostrar senha"}
          className="flex size-12 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
        >
          {visible ? <EyeOff className="size-6" /> : <Eye className="size-6" />}
        </button>
      </div>
      {error && <p className="text-[15px] text-danger" role="alert">{error}</p>}
    </fieldset>
  );
}
