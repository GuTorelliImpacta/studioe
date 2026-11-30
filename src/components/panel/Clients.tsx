"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { KeyRound, Pencil, Phone, Search, Trash2 } from "lucide-react";
import { pt } from "@/content/pt-BR";
import { msg, telLink, waLink } from "@/content/whatsapp";
import { formatBRLFull, formatDayMonth, formatTime, toLocalDate } from "@/lib/domain/format";
import { formatPhone } from "@/lib/domain/phone";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminAnonymize, adminGetClient, adminResetPin, adminSearchClients, adminUpdateClientName } from "@/lib/rpc";
import { errorText } from "@/lib/rpc/errors";
import type { ClientDetail, ClientRow } from "@/lib/rpc/schemas";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";
import { ActivationCode } from "./ActivationCode";

const day = (iso: string | null) => (iso ? formatDayMonth(toLocalDate(new Date(iso))) : "—");

export function Clients() {
  const { slug, config } = usePanel();
  const sp = useSearchParams();
  const toast = useToast();
  const supabase = getBrowserClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "lapsed">(sp.get("filtro") === "sumidos" ? "lapsed" : "all");
  const [rows, setRows] = useState<ClientRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await adminSearchClients(supabase, { slug, query, filter }));
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [supabase, slug, query, filter, toast]);

  useEffect(() => {
    const h = setTimeout(() => void load(), 250);
    return () => clearTimeout(h);
  }, [load]);

  const link = typeof window !== "undefined" ? `${window.location.origin}/${slug}` : `/${slug}`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[28px]">{pt.panel.navClients}</h1>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <label htmlFor="q" className="sr-only">Buscar por nome ou telefone</label>
        <input
          id="q"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nome ou telefone"
          className="h-12 w-full rounded-[var(--radius)] border border-border-strong bg-surface pl-11 pr-3 outline-none focus:border-text"
        />
      </div>
      <div role="radiogroup" aria-label="Filtro" className="flex gap-2">
        {(
          [
            ["all", "Todos"],
            ["lapsed", "Sumidos"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="radio"
            aria-checked={filter === id}
            onClick={() => setFilter(id)}
            className={`h-11 rounded-full border px-4 text-[15px] font-medium ${filter === id ? "border-text bg-text text-primary-fg" : "border-border-strong text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {!rows ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState text={filter === "lapsed" ? "Nenhum cliente sumido. 👊" : "Nenhum cliente encontrado."} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full flex-col gap-1 rounded-[var(--radius)] border border-border bg-surface p-3 text-left hover:border-border-strong">
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="truncate text-[17px] font-semibold">{r.name}</span>
                  <span className="shrink-0 text-[14px] text-muted">{formatPhone(r.phone)}</span>
                </span>
                <span className="text-[14px] text-muted">
                  {r.visits} visita{r.visits === 1 ? "" : "s"} · {formatBRLFull(r.total_spent_cents)} · última {day(r.last_visit_at)}
                  {r.last_barber_name ? ` (${r.last_barber_name})` : ""}
                  {r.next_booking_at ? ` · próximo ${day(r.next_booking_at)} ${formatTime(r.next_booking_at)}` : ""}
                </span>
              </button>
              {filter === "lapsed" && (
                <LinkButton variant="whatsapp" size="sm" className="mt-1" href={waLink(r.phone, msg.lapsed({ nome: r.name, link }))} target="_blank" rel="noopener noreferrer">
                  Chamar de volta
                </LinkButton>
              )}
            </li>
          ))}
        </ul>
      )}

      <ClientSheet id={openId} onClose={() => setOpenId(null)} onChanged={load} shopWhatsapp={config.shop.whatsapp} />
    </div>
  );
}

function ClientSheet({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => Promise<void>; shopWhatsapp: string }) {
  const toast = useToast();
  const supabase = getBrowserClient();
  const [d, setD] = useState<ClientDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newCode, setNewCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const r = await adminGetClient(supabase, id);
      setD(r);
      setName(r.client.name);
    } catch (e) {
      toast(errorText(e), "error");
    }
  }, [id, supabase, toast]);

  useEffect(() => {
    setD(null);
    setEditing(false);
    setConfirmDelete(false);
    setNewCode(null);
    void load();
  }, [load]);

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast(ok, "success");
      await load();
      await onChanged();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(null);
    }
  }

  if (!id) return null;
  const statusLabel = (s: string, starts: string) =>
    s === "confirmed" ? (new Date(starts) < new Date() ? pt.status.done : pt.status.confirmed) : pt.status[s as keyof typeof pt.status] ?? s;

  return (
    <BottomSheet open onClose={onClose} title={d?.client.name ?? "Cliente"}>
      {!d ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="text-muted">
            <p className="text-[17px] text-text">{formatPhone(d.client.phone)}</p>
            <p>
              {d.client.visits} visitas · {formatBRLFull(d.client.total_spent_cents)} · {d.client.no_shows} faltas
            </p>
            <p className="text-[14px]">
              {d.has_pin
                ? "Tem senha cadastrada"
                : d.activation_valid_until
                  ? `Sem senha · código de ativação válido até ${day(d.activation_valid_until)}`
                  : "Sem senha · gere um código para ele criar"}
              {d.consent_at ? " · autorizou WhatsApp" : ""}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <LinkButton variant="whatsapp" href={waLink(d.client.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</LinkButton>
            <LinkButton variant="secondary" href={telLink(d.client.phone)} icon={<Phone className="size-5" aria-hidden="true" />}>Ligar</LinkButton>
          </div>

          {editing ? (
            <div className="flex gap-2">
              <label htmlFor="cname" className="sr-only">Nome</label>
              <input id="cname" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} className="h-12 min-w-0 flex-1 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text" />
              <Button size="md" loading={busy === "name"} onClick={() => void run("name", () => adminUpdateClientName(supabase, id, name), "Nome atualizado").then(() => setEditing(false))}>
                Salvar
              </Button>
            </div>
          ) : (
            <Button variant="ghost" full icon={<Pencil className="size-5" aria-hidden="true" />} onClick={() => setEditing(true)}>Editar nome</Button>
          )}
          {newCode ? (
            <ActivationCode name={d.client.name} phone={d.client.phone} code={newCode} days={7} />
          ) : (
            <Button
              variant="ghost"
              full
              loading={busy === "pin"}
              icon={<KeyRound className="size-5" aria-hidden="true" />}
              onClick={() => void run("pin", async () => setNewCode((await adminResetPin(supabase, id)).code), "Código gerado")}
            >
              {d.has_pin ? pt.panel.resetPin : "Gerar código de ativação"}
            </Button>
          )}

          <section>
            <h3 className="mb-2 text-[18px]">Histórico</h3>
            {d.history.length === 0 ? (
              <p className="text-muted">Sem atendimentos.</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border text-[14px]">
                {d.history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span>
                      {day(h.starts_at)} {formatTime(h.starts_at)} · {h.service_name} · {h.barber_name}
                    </span>
                    <span className={h.status === "no_show" || h.status.startsWith("cancelled") ? "text-danger" : "text-muted"}>{statusLabel(h.status, h.starts_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="flex min-h-12 items-center gap-2 self-start text-[14px] text-muted hover:text-danger">
              <Trash2 className="size-4" aria-hidden="true" /> Apagar dados pessoais (LGPD)
            </button>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl border border-danger/50 p-3">
              <p className="text-[15px]">Nome e telefone viram anônimos e a senha é apagada. Os horários ficam só nas estatísticas. Não dá pra desfazer.</p>
              <Button variant="danger" full loading={busy === "anon"} onClick={() => void run("anon", () => adminAnonymize(supabase, id), "Dados apagados").then(onClose)}>
                Apagar dados
              </Button>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
