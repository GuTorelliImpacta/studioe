import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { PoleStripe } from "@/components/ui/PoleStripe";

export function ShopHeader({ name, slug, compact = false }: { name: string; slug?: string; compact?: boolean }) {
  const inner = (
    <div className={`flex flex-col items-center ${compact ? "py-2" : "py-4"}`}>
      {/* o nome já faz parte da arte do logo */}
      <Logo size={compact ? 72 : 176} priority />
    </div>
  );
  return (
    <header>
      <PoleStripe />
      {slug ? <Link href={`/${slug}`} aria-label={`${name}: início`}>{inner}</Link> : inner}
    </header>
  );
}
