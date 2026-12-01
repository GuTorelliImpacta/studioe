"use client";
// Cores dos barbeiros validadas (validate_palette, modo escuro): CVD ΔE 19.1, contraste ≥ 3:1.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRLFull, formatDayMonth } from "@/lib/domain/format";
import type { Metrics } from "@/lib/rpc/schemas";

const INK = "#C3C5E6";
const GRID = "#2A2A8C";
const SERIES = "#A9ABFF";
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const tooltipStyle = {
  contentStyle: { background: "#151578", border: "1px solid #3C3CA0", borderRadius: 12, color: "#F4F5FB", fontSize: 14 },
  labelStyle: { color: "#F4F5FB", fontWeight: 600 },
  itemStyle: { color: "#F4F5FB" },
  cursor: { fill: "rgba(255,255,255,0.05)" },
};

function Card({ title, children, table }: { title: string; children: React.ReactNode; table: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface p-4">
      <h2 className="text-[20px]">{title}</h2>
      {children}
      <details className="text-[14px] text-muted">
        <summary className="min-h-10 cursor-pointer">Ver em tabela</summary>
        <div className="mt-2 max-h-60 overflow-auto">{table}</div>
      </details>
    </section>
  );
}

export default function Charts({ metrics, showComparison }: { metrics: Metrics; showComparison: boolean }) {
  const rev = metrics.revenue_by_day.map((d) => ({ label: formatDayMonth(d.day), value: d.revenue_cents / 100, count: d.count }));
  const mix = metrics.service_mix.map((s) => ({ name: s.name, value: s.count }));
  const hours = Array.from(new Set([11, 12, 13, 14, 15, 16, 17, ...metrics.heatmap.map((h) => h.hour)])).sort((a, b) => a - b);
  const max = Math.max(1, ...metrics.heatmap.map((h) => h.count));
  const heat = (wd: number, hr: number) => metrics.heatmap.find((h) => h.weekday === wd && h.hour === hr)?.count ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title="Faturamento por dia"
        table={
          <table className="w-full">
            <tbody>
              {rev.map((r) => (
                <tr key={r.label}><td>{r.label}</td><td className="text-right">{formatBRLFull(r.value * 100)}</td><td className="text-right">{r.count} atend.</td></tr>
              ))}
            </tbody>
          </table>
        }
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rev} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={{ fill: INK, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={{ fill: INK, fontSize: 12 }} axisLine={false} tickLine={false} width={48} tickFormatter={(v: number) => `R$${v}`} />
              <Tooltip {...tooltipStyle} formatter={(v) => [formatBRLFull(Number(v) * 100), "Faturamento"]} />
              <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card
        title="Onde a agenda lota"
        table={
          <table className="w-full">
            <tbody>
              {metrics.heatmap.map((h) => (
                <tr key={`${h.weekday}-${h.hour}`}><td>{WEEKDAYS[h.weekday]} {h.hour}h</td><td className="text-right">{h.count}</td></tr>
              ))}
            </tbody>
          </table>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-separate border-spacing-[2px] text-[12px]" aria-label="Mapa de calor: dia da semana por hora">
            <thead>
              <tr>
                <th className="w-9" />
                {hours.map((h) => (
                  <th key={h} className="font-normal text-muted">{h}h</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6].map((wd) => (
                <tr key={wd}>
                  <th className="text-left font-normal text-muted">{WEEKDAYS[wd]}</th>
                  {hours.map((h) => {
                    const c = heat(wd, h);
                    return (
                      <td
                        key={h}
                        title={`${WEEKDAYS[wd]} ${h}h: ${c} agendamento(s)`}
                        className="h-8 rounded text-center tabular-nums"
                        style={{ background: c === 0 ? "#151578" : `rgba(169,171,255,${0.2 + 0.8 * (c / max)})`, color: c / max > 0.55 ? "#04045C" : "#F4F5FB" }}
                      >
                        {c || ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Mix de serviços"
        table={
          <table className="w-full">
            <tbody>
              {metrics.service_mix.map((s) => (
                <tr key={s.code}><td>{s.name}</td><td className="text-right">{s.count}</td><td className="text-right">{formatBRLFull(s.revenue_cents)}</td></tr>
              ))}
            </tbody>
          </table>
        }
      >
        {mix.length === 0 ? (
          <p className="text-muted">Sem atendimentos no período.</p>
        ) : (
          <div style={{ height: 40 + mix.length * 40 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mix} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fill: "#F4F5FB", fontSize: 13 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} formatter={(v) => [String(v), "Atendimentos"]} />
                <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={22} label={{ position: "right", fill: INK, fontSize: 13 }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {showComparison && (
        <Card
          title={`${metrics.by_barber.map((b) => b.name).join(" × ")}`}
          table={
            <table className="w-full">
              <tbody>
                {metrics.by_barber.map((b) => (
                  <tr key={b.barber_id}><td>{b.name}</td><td className="text-right">{b.count} atend.</td><td className="text-right">{formatBRLFull(b.revenue_cents)}</td></tr>
                ))}
              </tbody>
            </table>
          }
        >
          <div className="flex flex-col gap-4">
            {(["count", "revenue_cents"] as const).map((k) => {
              const top = Math.max(1, ...metrics.by_barber.map((b) => b[k]));
              return (
                <div key={k} className="flex flex-col gap-2">
                  <p className="text-[14px] text-muted">{k === "count" ? "Atendimentos" : "Faturamento"}</p>
                  {metrics.by_barber.map((b) => (
                    <div key={b.barber_id} className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-[14px]">{b.name}</span>
                      <div className="h-6 flex-1 overflow-hidden rounded-r bg-surface-2">
                        <div className="h-full rounded-r" style={{ width: `${(b[k] / top) * 100}%`, background: b.color ?? SERIES, minWidth: b[k] > 0 ? 4 : 0 }} />
                      </div>
                      <span className="w-24 shrink-0 text-right text-[14px] tabular-nums">{k === "count" ? b.count : formatBRLFull(b.revenue_cents)}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
