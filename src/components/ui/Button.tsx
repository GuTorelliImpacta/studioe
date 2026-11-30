"use client";
import { forwardRef } from "react";
import { Spinner } from "./Spinner";
import { WhatsAppIcon } from "./WhatsAppIcon";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "whatsapp";
type Size = "lg" | "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-[#e9e3d6] active:bg-[#ddd6c6]",
  secondary: "border border-border-strong text-text hover:bg-surface-2 active:bg-surface",
  ghost: "text-text hover:bg-surface-2",
  danger: "border border-danger/60 text-danger hover:bg-danger/10",
  whatsapp: "bg-whatsapp text-[#0b2a17] hover:brightness-105 active:brightness-95",
};
const sizes: Record<Size, string> = {
  lg: "h-14 px-6 text-[17px]",
  md: "h-12 px-5 text-[16px]",
  sm: "h-10 px-4 text-[15px]",
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  full?: boolean;
  icon?: React.ReactNode;
};

export const buttonClass = (variant: Variant = "primary", size: Size = "md", full = false) =>
  `relative inline-flex items-center justify-center gap-2 rounded-[var(--radius)] font-semibold transition-colors duration-150 ease-out select-none disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${full ? "w-full" : ""}`;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size, loading, full, icon, children, className = "", disabled, type = "button", ...rest },
  ref,
) {
  const s: Size = size ?? (variant === "primary" ? "lg" : "md");
  return (
    <button
      ref={ref}
      type={type}
      className={`${buttonClass(variant, s, full)} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <span className={`inline-flex items-center gap-2 ${loading ? "invisible" : ""}`}>
        {variant === "whatsapp" && !icon ? <WhatsAppIcon className="size-5" /> : icon}
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  );
});

type LinkButtonProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; size?: Size; full?: boolean; icon?: React.ReactNode };

export function LinkButton({ variant = "primary", size, full, icon, children, className = "", ...rest }: LinkButtonProps) {
  const s: Size = size ?? (variant === "primary" ? "lg" : "md");
  return (
    <a className={`${buttonClass(variant, s, full)} ${className}`} {...rest}>
      {variant === "whatsapp" && !icon ? <WhatsAppIcon className="size-5" /> : icon}
      {children}
    </a>
  );
}
