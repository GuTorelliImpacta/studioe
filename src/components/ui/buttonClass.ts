export type Variant = "primary" | "secondary" | "ghost" | "danger" | "whatsapp";
export type Size = "lg" | "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-[#e3e5f3] active:bg-[#d4d7ec]",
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

export const buttonClass = (variant: Variant = "primary", size: Size = "md", full = false) =>
  `relative inline-flex items-center justify-center gap-2 rounded-[var(--radius)] font-semibold transition-colors duration-150 ease-out select-none disabled:cursor-not-allowed disabled:border disabled:border-border-strong disabled:bg-transparent disabled:text-muted disabled:brightness-100 ${variants[variant]} ${sizes[size]} ${full ? "w-full" : ""}`;
