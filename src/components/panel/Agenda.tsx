"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ban, ChevronLeft, ChevronRight, Lock, Plus, UserX } from "lucide-react";
import { pt } from "@/content/pt-BR";
import { addDays, formatDayMonth, formatTime, longDateLabel, localToIso, todayLocal, weekdayOf, weekdayShort } from "@/lib/domain/format";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminAgenda } from "@/lib/rpc";
import { errorText } from "@/lib/rpc/errors";
import type { AgendaItem } from "@/lib/rpc/schemas";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";
import { useAgendaRealtime } from "./useAgendaRealtime";
import { AppointmentSheet } from "./AppointmentSheet";
import { FreeSlotSheet } from "./FreeSlotSheet";
import { BlockDaySheet } from "./BlockDaySheet";

const ROW_H = 76;

type Cell = { barberId: string; date: string; hour: string };

export function Agenda() {
  const { slug, config } = usePanel();
  const { barbers, working_hours, shop } = config;
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const supabase = getBrowserClient();

  const today = todayLocal(shop.timezone);
  const date = sp.get("dia") ?? today;
  const tab = sp.get("aba") ?? "lado"; // "lado" | barberId
  const view = tab === "lado" ? "dia" : (sp.get("visao") ?? "dia");

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
    router.replace(`/${slug}/painel/agenda?${next.toString()}`, { scroll: false });
  };

  // semana: segunda a sábado da semana da data
  const weekStart = useMemo(() => addDays(date, -((weekdayOf(date) + 6) % 7)), [date]);
  const weekDays = useMemo(() => Array.from({ length: 6 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const range = view === "semana" ? { from: weekDays[0]!, to: weekDays[5]! } : { from: date, to: date };
  const barberFilter = tab === "lado" ? null : tab;

  const [items, setItems] = useState<AgendaItem[] | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [openItem, setOpenItem] = useState<AgendaItem | null>(null);
  const [freeCell, setFreeCell] = useState<Cell | null>(null);
  const [blockDayOpen, setBlockDayOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const r = await adminAgenda(supabase, { slug, from: range.from, to: range.to, barberId: barberFilter });
      setItems(r);
      setOpenItem((cur) => (cur ? (r.find((i) => i.id === cur.id) ?? null) : cur));
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [supabase, slug, range.from, range.to, barberFilter, toast]);

  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 60_000);
    const onVis = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(i);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  // Realtime: refaz a agenda (debounce 300ms) quando muda algo no período em tela
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useAgendaRealtime(shop.id, (c) => {
    if (c.date < range.from || c.date > range.to) return;
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      void load().then(() => {
        if (c.op !== "DELETE") {
          setFlash((s) => new Set(s).add(c.id));
          setTimeout(() => setFlash((s) => { const n = new Set(s); n.delete(c.id); return n; }), 1200);
        }
      });
    }, 300);
  });

  const hoursFor = (d: string, barberIds: string[]) => {
    const wd = weekdayOf(d);
    const whs = working_hours.filter((w) => w.weekday === wd && barberIds.includes(w.barber_id));
    if (whs.length === 0) return [];
    const start = Math.min(...whs.map((w) => Number(w.start_time.slice(0, 2))));
    const end = Math.max(...whs.map((w) => Number(w.end_time.slice(0, 2))));
    const step = shop.slot_minutes / 60;
    const out: string[] = [];
    for (let h = start; h + step <= end; h += step) out.push(`${String(h).padStart(2, "0")}:00`);
    return out;
  };

  const visibleBarbers = tab === "lado" ? barbers : barbers.filter((b) => b.id === tab);
  const itemAt = (barberId: string, d: string, hour: string) => {
    const s = new Date(localToIso(d, hour)).getTime();
    const e = s + shop.slot_minutes * 60000;
    return items?.find((i) => i.barber_id === barberId && new Date(i.starts_at).getTime() < e && new Date(i.ends_at).getTime() > s) ?? null;
  };
  const worksAt = (barberId: string, d: string, hour: string) =>
    working_hours.some((w) => w.barber_id === barberId && w.weekday === weekdayOf(d) && w.start_time <= hour && w.end_time > hour);

  const onCell = (barberId: string, d: string, hour: string) => {
    const it = itemAt(barberId, d, hour);
    if (it) setOpenItem(it);
    else setFreeCell({ barberId, date: d, hour });
  };

  const hours = view === "semana" ? Array.from(new Set(weekDays.flatMap((d) => hoursFor(d, visibleBarbers.map((b) => b.id))))).sort() : hoursFor(date, visibleBarbers.map((b) => b.id));

  // Linha do "agora"
  const nowLine = (() => {
    if (view !== "dia" || date !== today || hours.length === 0) return null;
    const first = new Date(localToIso(date, hours[0]!)).getTime();
    const mins = (now - first) / 60000;
    const total = hours.length * shop.slot_minutes;
    if (mins < 0 || mins > total) return null;
    return (mins / shop.slot_minutes) * ROW_H;
  })();

  const barberColor = (id: string) => barbers.find((b) => b.id === id)?.color ?? "var(--border-strong)";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[28px]">{pt.panel.navAgenda}</h1>
        <Button variant="secondary" size="sm" icon={<Lock className="size-4" aria-hidden="true" />} onClick={() => setBlockDayOpen(true)}>
          {pt.panel.blockDay}
        </Button>
      </div>

      {/* abas */}
      <div role="tablist" aria-label="Visão" className="grid grid-cols-3 gap-1 rounded-[var(--radius)] bg-surface p-1">
        {[{ id: "lado", label: "Lado a lado" }, ...barbers.map((b) => ({ id: b.id, label: b.name }))].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setParams({ aba: t.id, visao: null })}
            className={`h-11 rounded-[10px] text-[15px] font-medium ${tab === t.id ? "bg-text text-primary-fg" : "text-muted hover:text-text"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* navegação de data */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={view === "semana" ? "Semana anterior" : "Dia anterior"}
          onClick={() => setParams({ dia: addDays(date, view === "semana" ? -7 : -1) })}
          className="flex size-12 items-center justify-center rounded-full border border-border hover:bg-surface-2"
        >
          <ChevronLeft className="size-5" />
        </button>
        <button type="button" onClick={() => setParams({ dia: null })} className="h-12 rounded-full border border-border px-4 font-medium hover:bg-surface-2">
          Hoje
        </button>
        <button
          type="button"
          aria-label={view === "semana" ? "Próxima semana" : "Próximo dia"}
          onClick={() => setParams({ dia: addDays(date, view === "semana" ? 7 : 1) })}
          className="flex size-12 items-center justify-center rounded-full border border-border hover:bg-surface-2"
        >
          <ChevronRight className="size-5" />
        </button>
        <label className="sr-only" htmlFor="dia">Escolher data</label>
        <input
          id="dia"
          type="date"
          value={date}
          onChange={(e) => e.target.value && setParams({ dia: e.target.value })}
          className="h-12 min-w-0 flex-1 rounded-full border border-border bg-surface px-3 text-[15px] [color-scheme:dark]"
        />
        {tab !== "lado" && (
          <button
            type="button"
            onClick={() => setParams({ visao: view === "semana" ? "dia" : "semana" })}
            className="h-12 rounded-full border border-border px-4 text-[15px] font-medium hover:bg-surface-2"
          >
            {view === "semana" ? "Dia" : "Semana"}
          </button>
        )}
      </div>

      <p className="font-display text-[20px] font-semibold">
        {view === "semana" ? `Semana de ${formatDayMonth(weekDays[0]!)} a ${formatDayMonth(weekDays[5]!)}` : longDateLabel(date)}
      </p>

      {!items ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-[68px]" />
          ))}
        </div>
      ) : hours.length === 0 ? (
        <p className="rounded-[var(--radius)] border border-dashed border-border-strong p-6 text-center text-muted">Fechado neste dia.</p>
      ) : view === "semana" ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-1 text-[13px]">
            <thead>
              <tr>
                <th className="w-12" />
                {weekDays.map((d) => (
                  <th key={d} className={`font-medium ${d === today ? "text-text" : "text-muted"}`}>
                    <button type="button" className="min-h-10 w-full" onClick={() => setParams({ dia: d, visao: "dia" })}>
                      {weekdayShort(d)} {formatDayMonth(d)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h}>
                  <th className="text-right font-normal tabular-nums text-muted">{h}</th>
                  {weekDays.map((d) => {
                    const b = visibleBarbers[0]!;
                    if (!worksAt(b.id, d, h)) return <td key={d} className="h-12 rounded-lg bg-surface/40" />;
                    const it = itemAt(b.id, d, h);
                    return (
                      <td key={d} className="p-0">
                        <button
                          type="button"
                          onClick={() => onCell(b.id, d, h)}
                          className={`h-12 w-full truncate rounded-lg px-1 text-left ${
                            !it
                              ? "border border-dashed border-border-strong text-muted"
                              : it.kind === "block"
                                ? "hatched border border-border text-muted"
                                : it.status === "no_show"
                                  ? "border border-danger bg-surface text-danger"
                                  : "border-l-4 bg-surface-2"
                          } ${it && flash.has(it.id) ? "animate-flash" : ""}`}
                          style={it?.kind === "booking" && it.status !== "no_show" ? { borderLeftColor: barberColor(b.id) } : undefined}
                          aria-label={`${weekdayShort(d)} ${h}: ${it ? (it.kind === "block" ? pt.panel.blocked : it.client?.name) : pt.panel.free}`}
                        >
                          {it ? (it.kind === "block" ? "—" : it.client?.name.split(" ")[0]) : "+"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <div className="grid gap-x-2" style={{ gridTemplateColumns: `3rem repeat(${visibleBarbers.length}, minmax(0, 1fr))` }}>
            <div />
            {visibleBarbers.map((b) => (
              <div key={b.id} className="flex items-center gap-2 pb-2 text-[15px] font-semibold">
                <span className="size-3 rounded-full" style={{ background: b.color ?? undefined }} aria-hidden="true" />
                {b.name}
              </div>
            ))}
          </div>
          <div className="relative">
            {nowLine !== null && (
              <div className="pointer-events-none absolute left-10 right-0 z-10 flex items-center" style={{ top: nowLine }} aria-hidden="true">
                <span className="size-2.5 rounded-full bg-pole-red" />
                <span className="h-0.5 flex-1 bg-pole-red" />
              </div>
            )}
            {hours.map((h) => (
              <div key={h} className="grid gap-x-2" style={{ gridTemplateColumns: `3rem repeat(${visibleBarbers.length}, minmax(0, 1fr))`, height: ROW_H }}>
                <div className="pt-1 text-[14px] tabular-nums text-muted">{h}</div>
                {visibleBarbers.map((b) => {
                  if (!worksAt(b.id, date, h)) return <div key={b.id} className="mb-2 rounded-xl bg-surface/40" />;
                  const it = itemAt(b.id, date, h);
                  return (
                    <div key={b.id} className="pb-2">
                      <AgendaCell item={it} color={barberColor(b.id)} flash={!!it && flash.has(it.id)} onClick={() => onCell(b.id, date, h)} hour={h} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <AppointmentSheet item={openItem} onClose={() => setOpenItem(null)} onChanged={load} />
      <FreeSlotSheet cell={freeCell} onClose={() => setFreeCell(null)} onChanged={load} />
      <BlockDaySheet open={blockDayOpen} defaultDate={date} onClose={() => setBlockDayOpen(false)} onChanged={load} />
    </div>
  );
}

function AgendaCell({ item, color, flash, onClick, hour }: { item: AgendaItem | null; color: string; flash: boolean; onClick: () => void; hour: string }) {
  const base = `flex h-full w-full flex-col justify-center overflow-hidden rounded-xl px-3 text-left transition-colors ${flash ? "animate-flash" : ""}`;
  if (!item) {
    return (
      <button type="button" onClick={onClick} aria-label={`${hour}: ${pt.panel.free}`} className={`${base} items-center border border-dashed border-border-strong text-muted hover:border-text hover:text-text`}>
        <Plus className="size-5" aria-hidden="true" />
        <span className="sr-only">{pt.panel.free}</span>
      </button>
    );
  }
  if (item.kind === "block") {
    return (
      <button type="button" onClick={onClick} className={`${base} hatched border border-border text-muted`}>
        <span className="flex items-center gap-1.5 text-[14px] font-medium"><Ban className="size-4" aria-hidden="true" /> {pt.panel.blocked}</span>
        {item.note && <span className="truncate text-[13px]">{item.note}</span>}
      </button>
    );
  }
  const noShow = item.status === "no_show";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} bg-surface-2 ${noShow ? "border-2 border-danger" : "border-l-4"}`}
      style={noShow ? undefined : { borderLeftColor: color }}
    >
      {/* nome em até 2 linhas; o horário já aparece na coluna da esquerda, então não repete aqui */}
      <span className="flex items-start gap-1.5 text-[15px] font-semibold leading-[1.2]">
        {noShow && <UserX className="mt-0.5 size-4 shrink-0 text-danger" aria-label={pt.panel.noShow} />}
        <span className="line-clamp-2 break-words">{item.client?.name}</span>
      </span>
      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
        <span className="truncate">
          {item.service?.short_name}
          {noShow ? ` · ${pt.panel.noShow}` : ""}
        </span>
        {item.visit_number === 1 && <span className="shrink-0 rounded-full bg-pole-blue px-1.5 text-[11px] font-semibold text-text">novo</span>}
      </span>
      <span className="sr-only">{formatTime(item.starts_at)}</span>
    </button>
  );
}
