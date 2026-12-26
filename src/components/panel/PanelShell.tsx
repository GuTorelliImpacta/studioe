"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Home, LogOut, Megaphone, Shield, Users } from "lucide-react";
import { pt } from "@/content/pt-BR";
import { getBrowserClient } from "@/lib/supabase/browser";
import { Logo } from "@/components/ui/Logo";
import { PoleStripe } from "@/components/ui/PoleStripe";
import { usePanel } from "./PanelContext";

export function PanelShell({ children }: { children: React.ReactNode }) {
  const { slug, config } = usePanel();
  const path = usePathname();
  const router = useRouter();
  const base = `/${slug}/painel`;
  const items = [
    { href: base, label: pt.panel.navHome, icon: Home },
    { href: `${base}/agenda`, label: pt.panel.navAgenda, icon: CalendarDays },
    { href: `${base}/clientes`, label: pt.panel.navClients, icon: Users },
    { href: `${base}/divulgar`, label: pt.panel.navShare, icon: Megaphone },
  ];
  const isActive = (href: string) => (href === base ? path === base : path.startsWith(href));

  async function logout() {
    await getBrowserClient().auth.signOut();
    router.replace(`${base}/entrar`);
    router.refresh();
  }

  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
        <PoleStripe />
        <div className="flex items-center gap-3 px-5 py-5">
          <Logo size={56} variant="emblem" />
          <span className="font-display text-[26px] font-bold leading-tight">{config.shop.name}</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Painel">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={`flex h-12 items-center gap-3 rounded-xl px-3 font-medium ${isActive(href) ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
            >
              <Icon className="size-5" aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
        <Link
          href={`${base}/seguranca`}
          aria-current={isActive(`${base}/seguranca`) ? "page" : undefined}
          className={`mx-3 flex h-12 items-center gap-3 rounded-xl px-3 font-medium ${isActive(`${base}/seguranca`) ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
        >
          <Shield className="size-5" aria-hidden="true" /> Segurança
        </Link>
        <button type="button" onClick={() => void logout()} className="m-3 flex h-12 items-center gap-3 rounded-xl px-3 text-muted hover:bg-surface-2 hover:text-text">
          <LogOut className="size-5" aria-hidden="true" /> {pt.panel.logout}
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="md:hidden">
          <PoleStripe />
          <div className="flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-3">
              <Logo size={52} variant="emblem" priority />
              <span className="font-display text-[26px] font-bold leading-tight">{config.shop.name}</span>
            </div>
            <div className="flex items-center">
            <Link href={`${base}/seguranca`} aria-label="Segurança" className="flex size-12 items-center justify-center rounded-full text-muted hover:bg-surface-2">
              <Shield className="size-5" />
            </Link>
            <button type="button" onClick={() => void logout()} aria-label={pt.panel.logout} className="flex size-12 items-center justify-center rounded-full text-muted hover:bg-surface-2">
              <LogOut className="size-5" />
            </button>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl px-5 pb-28 pt-2 md:px-8 md:pb-10 md:pt-8">{children}</main>
      </div>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-surface/95 pt-1 backdrop-blur md:hidden" aria-label="Painel">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[13px] font-medium ${isActive(href) ? "text-text" : "text-muted"}`}
          >
            <Icon className="size-6" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
