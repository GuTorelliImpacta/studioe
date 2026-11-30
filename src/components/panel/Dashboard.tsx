"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { addDays, formatBRLFull, formatDayMonth, formatTime, relativeDayWord, toLocalDate, todayLocal } from "@/lib/domain/format";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminMetrics, adminReminderSent, adminToday } from "@/lib/rpc";
import { errorText } from "@/lib/rpc/errors";
import type { Kpis, Metrics, Today } from "@/lib/rpc/schemas";
import { LinkButton } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";
import { useAgendaRealtime } from "./useAgendaRealtime";

const Charts = dynamic(() => import("./Charts"), { ssr: false, loading: () => <Skeleton className="h-64" /> });

type Period = "hoje" | "7d" | "30d" | "mes" | "custom";

export function Dashboard() {
  const { slug, config } = usePanel();
  const toast = useToast();
  const supabase = getBrowserClient();
  const tz = config.shop.timezone;
  const today = todayLocal(tz);
  const [todayData, setTodayData] = useState<Today | null>(null);
  const [barber, setBarber] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("30d");
  const [custom, setCustom] = useState({ from: addDays(today, -30), to: today });
  const [metrics, setMetrics] = useState<Metrics | null>(null);

  const range = useMemo(() => {
    switch (period) {
      case "hoje":
        return { from: today, to: today };
      case "7d":
        return { from: addDays(today, -6), to: today };
      case "30d":
        return { from: addDays(today, -29), to: today };
      case "mes":
        return { from: `${today.slice(0, 8)}01`, to: today };
      default:
        return custom;
    }
  }, [period, today, custom]);

  const loadToday = useCallback(async () => {
    try {
      setTodayData(await adminToday(supabase, slug));
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [supabase, slug, toast]);

  const loadMetrics = useCallback(async () => {
    try {
      setMetrics(await adminMetrics(supabase, { slug, barberId: barber, from: range.from, to: range.to }));
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [supabase, slug, barber, range.from, range.to, toast]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);
  useEffect(() => {
    setMetrics(null);
    void loadMetrics();
  }, [loadMetrics]);

  useAgendaRealtime(config.shop.id, (c) => {
    if (c.date === today) void loadToday();
  });

  const link = typeof window !== "undefined" ? `${window.location.origin}/${slug}` : `/${slug}`;
  const next = todayData?.next;

  return (
    <div className="flex flex-col gap-6">
      {/* Hoje */}
      <section aria-labelledby="hoje" className="flex flex-col gap-3 rounded-[var(--radius)] border border-border-strong bg-surface p-4">
        <div className="flex items-baseline justify-between">
          <h1 id="hoje" className="text-[28px]">{pt.panel.todayTitle}</h1>
          <Link href={`/${slug}/painel/agenda`} className="min-h-10 text-[15px] text-muted underline-offset-4 hover:underline">Ver agenda</Link>
        </div>
        {!todayData ? (
          <Skeleton className="h-24" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[15px] text-muted">Atendimentos</p>
                <p className="text-[28px] font-semibold tabular-nums">{todayData.total}</p>
              </div>
              <div>
                <p className="text-[15px] text-muted">Faturamento previsto</p>
                <p className="text-[24px] font-semibold tabular-nums">{formatBRLFull(todayData.revenue_forecast_cents)}</p>
              </div>
            </div>
            {next ? (
              <div className="flex flex-col gap-3 border-t border-border pt-3">
                <p className="text-[17px]">{t(pt.panel.todayNext, { nome: next.client_name, hora: formatTime(next.starts_at), barbeiro: next.barber_name })}</p>
                <div className="grid grid-cols-2 gap-2">
                  <LinkButton variant="whatsapp" size="md" href={waLink(next.client_phone)} target="_blank" rel="noopener noreferrer">WhatsApp</LinkButton>
                  <LinkButton
                    variant="secondary"
                    size="md"
                    icon={<BellRing className="size-5" aria-hidden="true" />}
                    href={waLink(next.client_phone, msg.reminder({ nome: next.client_name, dia: relativeDayWord(toLocalDate(new Date(next.starts_at))), hora: formatTime(next.starts_at), barbeiro: next.barber_name, link: `${link}/meus-horarios` }))}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void adminReminderSent(supabase, next.id).then(loadToday)}
                  >
                    {next.reminder_sent_at ? `Lembrado ${formatTime(next.reminder_sent_at)}` : "Lembrete"}
                  </LinkButton>
                </div>
              </div>
            ) : (
              <p className="text-muted">{pt.panel.todayEmpty}</p>
            )}
          </>
        )}
      </section>

      {/* Filtros */}
      <section className="flex flex-col gap-3" aria-label="Filtros">
        <Chips
          label="Visão"
          value={barber ?? "all"}
          onChange={(v) => setBarber(v === "all" ? null : v)}
          options={[{ id: "all", label: "Geral" }, ...config.barbers.map((b) => ({ id: b.id, label: b.name }))]}
        />
        <Chips
          label="Período"
          value={period}
          onChange={(v) => setPeriod(v as Period)}
          options={[
            { id: "hoje", label: "Hoje" },
            { id: "7d", label: "7 dias" },
            { id: "30d", label: "30 dias" },
            { id: "mes", label: "Este mês" },
            { id: "custom", label: "Personalizado" },
          ]}
        />
        {period === "custom" && (
          <div className="flex items-center gap-2">
            <input aria-label="De" type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="h-12 flex-1 rounded-xl border border-border-strong bg-surface px-3 [color-scheme:dark]" />
            <span className="text-muted">até</span>
            <input aria-label="Até" type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="h-12 flex-1 rounded-xl border border-border-strong bg-surface px-3 [color-scheme:dark]" />
          </div>
        )}
      </section>

      {/* KPIs */}
      {!metrics ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : (
        <>
          <KpiGrid cur={metrics.current} prev={metrics.previous} />
          <Charts metrics={metrics} showComparison={!barber} />
          <section aria-labelledby="sumidos" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 id="sumidos" className="text-[22px]">{pt.panel.lapsedTitle}</h2>
                <p className="text-[15px] text-muted">{pt.panel.lapsedHint.replace("45", String(config.shop.lapsed_client_days))}</p>
              </div>
              <Link href={`/${slug}/painel/clientes?filtro=sumidos`} className="min-h-10 text-[15px] underline underline-offset-4">{pt.panel.seeAll}</Link>
            </div>
            {metrics.lapsed.length === 0 ? (
              <p className="text-muted">Ninguém sumido por enquanto. 👊</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius)] border border-border bg-surface">
                {metrics.lapsed.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      <p className="text-[14px] text-muted">
                        {c.last_visit_at ? `${formatDayMonth(toLocalDate(new Date(c.last_visit_at)))} · ${c.last_barber_name}` : "—"}
                      </p>
                    </div>
                    <LinkButton variant="whatsapp" size="sm" href={waLink(c.phone, msg.lapsed({ nome: c.name, link }))} target="_blank" rel="noopener noreferrer">
                      Chamar
                    </LinkButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Chips({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium ${value === o.id ? "border-text bg-text text-primary-fg" : "border-border-strong text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function delta(cur: number, prev: number): number | null {
  if (prev === 0) return cur === 0 ? 0 : null;
  return ((cur - prev) / prev) * 100;
}

function KpiGrid({ cur, prev }: { cur: Kpis; prev: Kpis }) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const cards: { label: string; value: string; d: number | null; goodUp?: boolean; sub?: string }[] = [
    { label: "Atendimentos realizados", value: String(cur.done), d: delta(cur.done, prev.done) },
    { label: "Faturamento", value: formatBRLFull(cur.revenue_cents), d: delta(cur.revenue_cents, prev.revenue_cents) },
    { label: "Ticket médio", value: formatBRLFull(cur.avg_ticket_cents), d: delta(cur.avg_ticket_cents, prev.avg_ticket_cents) },
    { label: "Ocupação", value: pct(cur.occupancy), d: delta(cur.occupancy, prev.occupancy) },
    { label: "Agendados à frente", value: String(cur.upcoming), d: null },
    { label: "Faltas", value: `${cur.no_shows} · ${pct(cur.no_show_rate)}`, d: delta(cur.no_shows, prev.no_shows), goodUp: false },
    { label: "Cancelamentos", value: `${cur.cancelled_by_client + cur.cancelled_by_shop}`, sub: `${cur.cancelled_by_client} cliente · ${cur.cancelled_by_shop} barbearia`, d: delta(cur.cancelled_by_client + cur.cancelled_by_shop, prev.cancelled_by_client + prev.cancelled_by_shop), goodUp: false },
    { label: "Novos × recorrentes", value: `${cur.new_clients} × ${cur.recurring_clients}`, d: delta(cur.new_clients, prev.new_clients) },
    { label: "Retorno médio", value: cur.avg_return_days === null ? "—" : `${cur.avg_return_days} dias`, d: null },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => {
        const up = c.d !== null && c.d > 0;
        const good = c.goodUp === false ? !up : up;
        return (
          <div key={c.label} className="flex flex-col gap-1 rounded-[var(--radius)] border border-border bg-surface p-3">
            <p className="text-[14px] leading-tight text-muted">{c.label}</p>
            <p className="text-[22px] font-semibold tabular-nums leading-tight">{c.value}</p>
            {c.sub && <p className="text-[13px] text-muted">{c.sub}</p>}
            {c.d !== null && c.d !== 0 && (
              <p className={`flex items-center gap-0.5 text-[13px] ${good ? "text-success" : "text-danger"}`}>
                {up ? "▲" : "▼"} {Math.abs(Math.round(c.d))}% <span className="sr-only">em relação ao período anterior</span>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
