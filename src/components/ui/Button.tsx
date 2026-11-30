"use client";
import { forwardRef } from "react";
import { Spinner } from "./Spinner";
import { WhatsAppIcon } from "./WhatsAppIcon";

import { buttonClass, type Size, type Variant } from "./buttonClass";

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  full?: boolean;
  icon?: React.ReactNode;
};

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
