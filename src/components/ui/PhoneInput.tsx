"use client";
import { maskPhone } from "@/lib/domain/phone";

export function PhoneInput({
  value, onChange, id = "phone", label, help, error, autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  label: string;
  help?: string;
  error?: string | null;
  autoFocus?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[16px] font-medium">{label}</label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="(11) 9 9999-9999"
        autoFocus={autoFocus}
        value={maskPhone(value)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 13))}
        aria-invalid={!!error || undefined}
        aria-describedby={`${id}-help`}
        className={`h-14 w-full rounded-[var(--radius)] border bg-surface px-4 text-[20px] tracking-wide outline-none transition-colors placeholder:text-[#8f92c4] focus:border-text ${error ? "border-danger" : "border-border-strong"}`}
      />
      <p id={`${id}-help`} className={`text-[15px] ${error ? "text-danger" : "text-muted"}`} aria-live="polite">
        {error || help}
      </p>
    </div>
  );
}
