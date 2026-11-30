"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, Navigation, Users } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { addDays, formatBRL, formatDayMonth, longDateLabel, localToIso, relativeDayLabel, todayLocal, weekdayLong, weekdayOf } from "@/lib/domain/format";
import { choiceFromServiceCode, isServiceCode, serviceCodeFromChoice, type ServiceChoice } from "@/lib/domain/services";
import { getBrowserClient } from "@/lib/supabase/browser";
import { bookAppointment, getAvailableDays, getAvailableSlots } from "@/lib/rpc";
import { errorText, toDomainError } from "@/lib/rpc/errors";
import type { AvailableDay, Profile, ShopConfig, Slot } from "@/lib/rpc/schemas";
import { downloadIcs } from "@/lib/ics";
import { Avatar } from "@/components/ui/Avatar";
import { Button, LinkButton } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonClass";
import { ChoiceCard } from "@/components/ui/ChoiceCard";
import { DayStrip } from "@/components/ui/DayStrip";
import { PoleStripe } from "@/components/ui/PoleStripe";
import { Skeleton } from "@/components/ui/Skeleton";
import { SlotGrid } from "@/components/ui/SlotGrid";
import { StepHeader } from "@/components/ui/StepHeader";
import { StickyFooter } from "@/components/ui/StickyFooter";
import { ToggleRow } from "@/components/ui/ToggleRow";
import { useToast } from "@/components/ui/Toast";
import { IdentifyForm } from "./IdentifyForm";

type Step = "1" | "2" | "3" | "4" | "confirmar" | "sucesso";

export function BookingFlow({ slug, config, initialProfile }: { slug: string; config: ShopConfig; initialProfile: Profile | null }) {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const supabase = getBrowserClient();
  const { shop, barbers, services } = config;
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const inFlow = useRef(0);

  const servico = sp.get("servico");
  const barbeiro = sp.get("barbeiro");
  const data = sp.get("data");
  const hora = sp.get("hora");
  const rawStep = (sp.get("passo") as Step | null) ?? "1";

  // Garante consistência do passo com os dados da URL
  const step: Step = useMemo(() => {
    if (rawStep === "sucesso") return "sucesso";
    if (!isServiceCode(servico)) return "1";
    if (rawStep === "1") return "1";
    if (!barbeiro) return "2";
    if (rawStep === "2") return "2";
    if (!data || !hora || rawStep === "3") return "3";
    if (!profile?.client) return "4";
    return "confirmar";
  }, [rawStep, servico, barbeiro, data, hora, profile]);

  const go = useCallback(
    (patch: Record<string, string | null>, mode: "push" | "replace" = "push") => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      const url = `/${slug}/agendar?${next.toString()}`;
      if (mode === "push") {
        inFlow.current += 1;
        router.push(url, { scroll: true });
      } else router.replace(url, { scroll: false });
    },
    [router, slug, sp],
  );

  const back = useCallback(() => {
    if (inFlow.current > 0) {
      inFlow.current -= 1;
      router.back();
      return;
    }
    const prev: Record<Step, string | null> = { "1": null, "2": "1", "3": "2", "4": "3", confirmar: "3", sucesso: null };
    const p = prev[step];
    if (p === null) router.push(`/${slug}`);
    else go({ passo: p }, "replace");
  }, [go, router, slug, step]);

  const service = services.find((s) => s.code === servico) ?? null;
  const barberById = (id: string | null | undefined) => barbers.find((b) => b.id === id) ?? null;

  /* ---------- Passo 1: serviço ---------- */
  const [choice, setChoice] = useState<ServiceChoice | null>(() => choiceFromServiceCode(servico));
  const priceOf = (code: string) => services.find((s) => s.code === code)?.price_cents ?? 0;
  const cutPrice = priceOf("corte");
  const total = choice ? priceOf(serviceCodeFromChoice(choice)) : 0;

  if (step === "1") {
    return (
      <div className="animate-in">
        <StepHeader step={1} title={pt.step.serviceTitle} onBack={back} />
        <div role="radiogroup" aria-label={pt.step.serviceTitle} className="mt-2 flex flex-col gap-3">
          <ChoiceCard
            selected={choice?.base === "corte"}
            onSelect={() => setChoice((c) => (c?.base === "corte" ? c : { base: "corte", beard: false, brow: false }))}
            title={pt.step.cut}
            subtitle={formatBRL(cutPrice)}
          />
          {choice?.base === "corte" && (
            <div className="animate-in flex flex-col gap-3 pl-3">
              <ToggleRow
                label={pt.step.addBeard}
                price={formatBRL(priceOf("corte_barba") - cutPrice)}
                checked={choice.beard}
                onChange={(v) => setChoice({ ...choice, beard: v })}
              />
              <ToggleRow
                label={pt.step.addBrow}
                price={formatBRL(priceOf("corte_sobrancelha") - cutPrice)}
                checked={choice.brow}
                onChange={(v) => setChoice({ ...choice, brow: v })}
              />
            </div>
          )}
          <ChoiceCard
            selected={choice?.base === "barba"}
            onSelect={() => setChoice({ base: "barba", beard: false, brow: false })}
            title={pt.step.beardOnly}
            subtitle={formatBRL(priceOf("barba"))}
          />
        </div>
        <StickyFooter>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-muted">Total</span>
            <span className="text-[24px] font-semibold tabular-nums" aria-live="polite">{choice ? formatBRL(total) : "—"}</span>
          </div>
          <Button full disabled={!choice} onClick={() => choice && go({ servico: serviceCodeFromChoice(choice), passo: "2" })}>
            {pt.step.continue}
          </Button>
        </StickyFooter>
      </div>
    );
  }

  /* ---------- Passo 2: barbeiro ---------- */
  if (step === "2") {
    const preselected = barbeiro ?? profile?.last_barber_id ?? null;
    const last = barberById(profile?.last_barber_id);
    return (
      <div className="animate-in">
        <StepHeader step={2} title={pt.step.barberTitle} onBack={back} />
        <div role="radiogroup" aria-label={pt.step.barberTitle} className="mt-2 flex flex-col gap-3">
          {barbers.map((b) => (
            <ChoiceCard
              key={b.id}
              selected={preselected === b.id}
              onSelect={() => go({ barbeiro: b.id, passo: "3", data: null, hora: null })}
              title={b.name}
              badge={
                last?.id === b.id ? (
                  <span className="mt-1 text-[15px] text-pole-blue-light">{t(pt.step.lastBadge, { barbeiro: b.name })}</span>
                ) : undefined
              }
            >
              <Avatar name={b.name} photo={b.photo_url} color={b.color} />
            </ChoiceCard>
          ))}
          <ChoiceCard
            selected={preselected === "any"}
            onSelect={() => go({ barbeiro: "any", passo: "3", data: null, hora: null })}
            title={pt.step.any}
            subtitle={pt.step.anyHint}
          >
            <span className="inline-flex size-[72px] shrink-0 items-center justify-center rounded-full border-2 border-border-strong bg-surface-2" aria-hidden="true">
              <Users className="size-8 text-muted" />
            </span>
          </ChoiceCard>
        </div>
      </div>
    );
  }

  if (step === "3") {
    return (
      <DayTimeStep
        slug={slug}
        config={config}
        service={servico!}
        barberId={barbeiro === "any" ? null : barbeiro}
        data={data}
        onBack={back}
        onDay={(d) => go({ data: d, hora: null, passo: "3" }, "replace")}
        onPick={(d, h) => go({ data: d, hora: h, passo: profile?.client ? "confirmar" : "4" })}
        supabase={supabase}
      />
    );
  }

  if (step === "4") {
    return (
      <div className="animate-in">
        <StepHeader step={4} title={pt.step.idTitle} onBack={back} />
        <div className="mt-2">
          <IdentifyForm
            slug={slug}
            mode="book"
            shopWhatsapp={shop.whatsapp}
            onDone={(p) => {
              setProfile(p);
              go({ passo: "confirmar" }, "replace");
            }}
          />
        </div>
      </div>
    );
  }

  if (step === "confirmar") {
    return (
      <ConfirmStep
        slug={slug}
        config={config}
        serviceCode={servico!}
        barberParam={barbeiro!}
        data={data!}
        hora={hora!}
        onBack={back}
        onConflict={() => {
          toast(pt.conflict, "error");
          go({ hora: null, passo: "3" }, "replace");
        }}
        onNotIdentified={() => {
          setProfile(null);
          go({ passo: "4" }, "replace");
        }}
        onBooked={(id, barberId) => {
          inFlow.current = 0;
          go({ passo: "sucesso", ag: id, b: barberId }, "replace");
        }}
        supabase={supabase}
      />
    );
  }

  // sucesso
  const bookedBarber = barberById(sp.get("b"));
  const startIso = data && hora ? localToIso(data, hora) : null;
  const mapsQuery = shop.maps_query ?? shop.address_line ?? shop.name;
  return (
    <div className="animate-in -mx-4 flex flex-col">
      <PoleStripe />
      <div className="flex flex-col items-center gap-5 px-4 pt-10 text-center">
        <svg viewBox="0 0 64 64" className="animate-pop size-24" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="var(--success)" opacity="0.15" />
          <circle cx="32" cy="32" r="30" fill="none" stroke="var(--success)" strokeWidth="3" />
          <path className="check-path" d="M19 33 L28 42 L46 23" fill="none" stroke="var(--success)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h1 className="text-[28px]">{pt.success.title}</h1>
        {data && hora && (
          <p className="text-[19px]">
            {t(pt.success.body, {
              diaSemana: weekdayLong(data).replace(/^./, (c) => c.toUpperCase()),
              data: formatDayMonth(data),
              hora,
              barbeiro: bookedBarber?.name ?? "barbeiro",
            })}
          </p>
        )}
        {service && <p className="text-muted">{service.name} · {formatBRL(service.price_cents)}</p>}
        <p className="text-[15px] text-muted">{pt.success.cancelHint}</p>
        <div className="mt-2 flex w-full flex-col gap-3">
          {startIso && service && (
            <Button
              variant="primary"
              full
              icon={<CalendarPlus className="size-5" aria-hidden="true" />}
              onClick={() =>
                downloadIcs({
                  uid: sp.get("ag") ?? startIso,
                  start: startIso,
                  end: new Date(new Date(startIso).getTime() + service.duration_minutes * 60000).toISOString(),
                  title: `${service.name} com o ${bookedBarber?.name ?? "barbeiro"} · ${shop.name}`,
                  location: shop.address_line ?? undefined,
                  description: `Precisa desmarcar? ${typeof window !== "undefined" ? window.location.origin : ""}/${slug}/meus-horarios`,
                })
              }
            >
              {pt.success.addCalendar}
            </Button>
          )}
          <LinkButton
            variant="secondary"
            full
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            icon={<Navigation className="size-5" aria-hidden="true" />}
          >
            {pt.success.directions}
          </LinkButton>
          <Link href={`/${slug}`} className={buttonClass("ghost", "md", true)}>
            {pt.success.backHome}
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ---------- Passo 3: dia e horário ---------- */
function DayTimeStep({
  slug, config, service, barberId, data, onBack, onDay, onPick, supabase,
}: {
  slug: string;
  config: ShopConfig;
  service: string;
  barberId: string | null;
  data: string | null;
  onBack: () => void;
  onDay: (d: string) => void;
  onPick: (d: string, h: string) => void;
  supabase: ReturnType<typeof getBrowserClient>;
}) {
  const toast = useToast();
  const { shop, working_hours } = config;
  const [days, setDays] = useState<AvailableDay[] | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotsDay, setSlotsDay] = useState<string | null>(null);

  const workingWeekdays = useMemo(
    () => new Set(working_hours.filter((w) => !barberId || w.barber_id === barberId).map((w) => w.weekday)),
    [working_hours, barberId],
  );

  const loadDays = useCallback(async () => {
    const from = todayLocal(shop.timezone);
    try {
      const r = await getAvailableDays(supabase, { slug, barberId, service, from, to: addDays(from, shop.booking_window_days) });
      setDays(r.filter((d) => workingWeekdays.has(weekdayOf(d.day))));
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [supabase, slug, barberId, service, shop.timezone, shop.booking_window_days, workingWeekdays, toast]);

  const selected = data ?? days?.find((d) => d.has_slots)?.day ?? null;

  const loadSlots = useCallback(
    async (day: string) => {
      try {
        const r = await getAvailableSlots(supabase, { slug, barberId, service, date: day });
        setSlots(r);
        setSlotsDay(day);
      } catch (e) {
        toast(errorText(e), "error");
      }
    },
    [supabase, slug, barberId, service, toast],
  );

  useEffect(() => {
    void loadDays();
  }, [loadDays]);

  useEffect(() => {
    if (selected) void loadSlots(selected);
  }, [selected, loadSlots]);

  // Tempo real: canal público "slots:<shop>"; fallback a cada 60s e ao voltar para a aba
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (selectedRef.current) void loadSlots(selectedRef.current);
        void loadDays();
      }, 250);
    };
    // Canal privado: qualquer visitante ouve, só o banco consegue enviar
    void supabase.realtime.setAuth();
    const channel = supabase
      .channel(`slots:${shop.id}`, { config: { private: true } })
      .on("broadcast", { event: "slots_changed" }, ({ payload }) => {
        const p = payload as { barber_id?: string; date?: string };
        if (barberId && p.barber_id && p.barber_id !== barberId) return;
        refresh();
      })
      .subscribe();
    const interval = setInterval(refresh, 60_000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
      void supabase.removeChannel(channel);
    };
  }, [supabase, shop.id, barberId, loadSlots, loadDays]);

  const nextFree = days?.find((d) => d.has_slots && selected && d.day > selected)?.day ?? null;
  const currentSlots = slotsDay === selected ? slots : null;

  return (
    <div className="animate-in">
      <StepHeader step={3} title={pt.step.dayTitle} onBack={onBack} />
      {!days ? (
        <div className="flex gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[84px] w-[68px] shrink-0" />
          ))}
        </div>
      ) : days.every((d) => !d.has_slots) ? (
        <div className="flex flex-col gap-4">
          <p>{pt.step.noDays}</p>
          <LinkButton variant="whatsapp" href={waLink(shop.whatsapp, msg.contact())} target="_blank" rel="noopener noreferrer">WhatsApp</LinkButton>
        </div>
      ) : (
        <DayStrip days={days.map((d) => ({ day: d.day, available: d.has_slots }))} selected={selected} onSelect={onDay} />
      )}

      {selected && (
        <section className="mt-6" aria-live="polite">
          <h2 className="mb-3 text-[22px]">
            {pt.step.timeTitle} <span className="font-sans text-[16px] font-normal text-muted">{longDateLabel(selected)}</span>
          </h2>
          {!currentSlots ? (
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : currentSlots.length === 0 ? (
            <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-dashed border-border-strong p-4">
              <p>{t(pt.step.timeEmpty, { proximoDia: nextFree ? `${relativeDayLabel(nextFree).toLowerCase()} (${formatDayMonth(nextFree)})` : "outro dia" })}</p>
              {nextFree && (
                <Button variant="secondary" onClick={() => onDay(nextFree)}>
                  Ver {relativeDayLabel(nextFree).toLowerCase()}, {formatDayMonth(nextFree)}
                </Button>
              )}
            </div>
          ) : (
            <SlotGrid slots={currentSlots.map((s) => ({ label: s.slot_label, value: s.slot_label }))} onPick={(h) => onPick(selected, h)} />
          )}
        </section>
      )}
    </div>
  );
}

/* ---------- Confirmação ---------- */
function ConfirmStep({
  slug, config, serviceCode, barberParam, data, hora, onBack, onConflict, onNotIdentified, onBooked, supabase,
}: {
  slug: string;
  config: ShopConfig;
  serviceCode: string;
  barberParam: string;
  data: string;
  hora: string;
  onBack: () => void;
  onConflict: () => void;
  onNotIdentified: () => void;
  onBooked: (id: string, barberId: string) => void;
  supabase: ReturnType<typeof getBrowserClient>;
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const { shop, services, barbers } = config;
  const service = services.find((s) => s.code === serviceCode)!;
  const barber = barbers.find((b) => b.id === barberParam);

  async function confirm() {
    setLoading(true);
    try {
      const r = await bookAppointment(supabase, {
        slug,
        barberId: barberParam === "any" ? null : barberParam,
        service: serviceCode,
        slotStart: localToIso(data, hora),
      });
      const b = barbers.find((x) => x.id === r.barber_id);
      if (barberParam === "any" && b) toast(t(pt.step.willBeWith, { barbeiro: b.name }), "success");
      onBooked(r.id, r.barber_id);
    } catch (e) {
      const de = toDomainError(e);
      if (de.code === "slot_unavailable") onConflict();
      else if (de.code === "not_identified" || de.code === "no_session") onNotIdentified();
      else toast(errorText(de), "error");
      setLoading(false);
    }
  }

  const rows: [string, string][] = [
    ["Serviço", service.name],
    ["Barbeiro", barber?.name ?? pt.step.firstFree],
    ["Dia", `${relativeDayLabel(data)}, ${formatDayMonth(data)}`],
    ["Horário", hora],
    ["Endereço", shop.address_line ?? ""],
  ];

  return (
    <div className="animate-in">
      <StepHeader title={pt.step.confirmTitle} onBack={onBack} />
      <dl className="divide-y divide-border overflow-hidden rounded-[var(--radius)] border border-border bg-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-4 px-4 py-3.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 px-4 py-4">
          <dt className="text-muted">Total</dt>
          <dd className="text-[24px] font-semibold tabular-nums">{formatBRL(service.price_cents)}</dd>
        </div>
      </dl>
      <StickyFooter>
        <Button full loading={loading} onClick={() => void confirm()}>
          {pt.step.confirmCta}
        </Button>
      </StickyFooter>
    </div>
  );
}
