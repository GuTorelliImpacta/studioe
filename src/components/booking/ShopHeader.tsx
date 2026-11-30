import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { PoleStripe } from "@/components/ui/PoleStripe";

export function ShopHeader({ name, slug, compact = false }: { name: string; slug?: string; compact?: boolean }) {
  const inner = (
    <div className={`flex flex-col items-center gap-2 ${compact ? "py-3" : "py-6"}`}>
      <Logo size={compact ? 56 : 96} priority />
      {!compact && <span className="font-display text-[20px] font-semibold tracking-wide">{name}</span>}
    </div>
  );
  return (
    <header>
      <PoleStripe />
      {slug ? <Link href={`/${slug}`} aria-label={`${name}: início`}>{inner}</Link> : inner}
    </header>
  );
}
