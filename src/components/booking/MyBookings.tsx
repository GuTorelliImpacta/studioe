"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarPlus, ChevronDown, LogOut } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { formatBRL, formatDayMonth, formatTime, relativeDayLabel, relativeDayWord, toLocalDate, weekdayLong } from "@/lib/domain/format";
import { getBrowserClient } from "@/lib/supabase/browser";
import { cancelMyAppointment, getMyProfile, logoutClient } from "@/lib/rpc";
import { errorText } from "@/lib/rpc/errors";
import type { Profile, ShopConfig, UpcomingBooking } from "@/lib/rpc/schemas";
import { downloadIcs } from "@/lib/ics";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, LinkButton } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonClass";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { IdentifyForm } from "./IdentifyForm";

export function MyBookings({ slug, shop, initialProfile }: { slug: string; shop: ShopConfig["shop"]; initialProfile: Profile | null }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = getBrowserClient();
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [toCancel, setToCancel] = useState<UpcomingBooking | null>(null);
  const [tooLate, setTooLate] = useState<UpcomingBooking | null>(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    try {
      const p = await getMyProfile(supabase, slug);
      setProfile(p.client ? p : null);
    } catch (e) {
      toast(errorText(e), "error");
    }
  }

  async function doCancel(b: UpcomingBooking) {
    setBusy(true);
    try {
      const r = await cancelMyAppointment(supabase, b.id);
      setToCancel(null);
      if (r.status === "too_late") setTooLate(b);
      else toast(pt.my.cancelled, "success");
      await reload();
      router.refresh();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await logoutClient(supabase);
    } catch {
      /* segue para o signOut mesmo assim */
    }
    await supabase.auth.signOut();
    setProfile(null);
    setBusy(false);
    router.refresh();
  }

  if (!profile?.client) {
    return (
      <div className="animate-in flex flex-col gap-4">
        <h1 className="text-[28px]">{pt.my.title}</h1>
        <p className="text-muted">{pt.my.loginTitle}</p>
        <IdentifyForm slug={slug} mode="login" shopWhatsapp={shop.whatsapp} onDone={(p) => setProfile(p)} />
      </div>
    );
  }

  const name = profile.client.name;
  const lateMsg = (b: UpcomingBooking) => {
    const day = toLocalDate(new Date(b.starts_at));
    return waLink(shop.whatsapp, msg.lateCancel({ nome: name, dia: relativeDayWord(day), hora: formatTime(b.starts_at), barbeiro: b.barber_name }));
  };

  return (
    <div className="animate-in flex flex-col gap-6">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-[28px]">{pt.my.title}</h1>
        <span className="text-muted">{name}</span>
      </div>

      {profile.upcoming.length === 0 ? (
        <EmptyState
          text={pt.my.empty}
          action={
            <Link href={`/${slug}/agendar`} className={buttonClass("primary", "lg")}>
              {pt.home.ctaBook}
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {profile.upcoming.map((b) => {
            const day = toLocalDate(new Date(b.starts_at));
            return (
              <li key={b.id} className="flex flex-col gap-3 rounded-[var(--radius)] border border-border-strong bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-[22px] font-bold">
                      {relativeDayLabel(day)}, {formatDayMonth(day)} · {formatTime(b.starts_at)}
                    </p>
                    <p className="text-muted">
                      com o {b.barber_name} · {b.service_name}
                    </p>
                  </div>
                  <span className="text-[19px] font-semibold tabular-nums">{formatBRL(b.price_cents)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    icon={<CalendarPlus className="size-5" aria-hidden="true" />}
                    onClick={() =>
                      downloadIcs({
                        uid: b.id,
                        start: b.starts_at,
                        end: b.ends_at,
                        title: `${b.service_name} com o ${b.barber_name} · ${shop.name}`,
                        location: shop.address_line ?? undefined,
                      })
                    }
                  >
                    Agenda
                  </Button>
                  {b.can_cancel ? (
                    <Button variant="danger" size="md" onClick={() => setToCancel(b)}>
                      {pt.my.cancel}
                    </Button>
                  ) : (
                    <LinkButton variant="whatsapp" size="md" href={lateMsg(b)} target="_blank" rel="noopener noreferrer">
                      Avisar
                    </LinkButton>
                  )}
                </div>
                {!b.can_cancel && <p className="text-[15px] text-muted">{pt.my.tooLate}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {profile.upcoming.length > 0 && profile.upcoming.length < shop.max_active_bookings && (
        <Link href={`/${slug}/agendar`} className={buttonClass("secondary", "md", true)}>
          {pt.home.ctaBook}
        </Link>
      )}

      {profile.history.length > 0 && (
        <details className="group rounded-[var(--radius)] border border-border bg-surface">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 font-medium">
            {pt.my.history}
            <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="divide-y divide-border border-t border-border">
            {profile.history.map((h) => {
              const day = toLocalDate(new Date(h.starts_at));
              return (
                <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
                  <span>
                    {formatDayMonth(day)} · {h.service_name} com o {h.barber_name}
                  </span>
                  <span className={h.status === "no_show" ? "text-danger" : "text-muted"}>
                    {h.status === "no_show" ? pt.status.no_show : formatBRL(h.price_cents)}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <button type="button" onClick={() => void logout()} disabled={busy} className="flex min-h-12 items-center gap-2 self-center text-[15px] text-muted underline-offset-4 hover:text-text hover:underline">
        <LogOut className="size-4" aria-hidden="true" /> {pt.my.logout}
      </button>

      <BottomSheet open={!!toCancel} onClose={() => setToCancel(null)} title={pt.my.cancel}>
        {toCancel && (
          <div className="flex flex-col gap-4">
            <p className="text-[17px]">
              {t(pt.my.cancelConfirm, {
                diaSemana: weekdayLong(toLocalDate(new Date(toCancel.starts_at))),
                hora: formatTime(toCancel.starts_at),
              })}
            </p>
            <Button variant="danger" size="lg" full loading={busy} onClick={() => void doCancel(toCancel)}>
              {pt.my.cancelYes}
            </Button>
            <Button variant="secondary" full onClick={() => setToCancel(null)}>
              {pt.my.cancelKeep}
            </Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={!!tooLate} onClose={() => setTooLate(null)} title={pt.my.cancel}>
        {tooLate && (
          <div className="flex flex-col gap-4">
            <p>{pt.my.tooLate}</p>
            <LinkButton variant="whatsapp" full href={lateMsg(tooLate)} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </LinkButton>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
