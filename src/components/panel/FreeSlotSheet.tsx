"use client";
import { useEffect, useState } from "react";
import { Ban, UserPlus } from "lucide-react";
import { pt } from "@/content/pt-BR";
import { formatBRL, longDateLabel, localToIso } from "@/lib/domain/format";
import { formatPhone, isValidMobile } from "@/lib/domain/phone";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminCreateAppointment, adminCreateBlock, adminSearchClients } from "@/lib/rpc";
import { errorText, toDomainError } from "@/lib/rpc/errors";
import type { ClientRow } from "@/lib/rpc/schemas";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";
import { EMPTY_CHOICE, formatDuration, ITEM_LABEL, ITEMS, serviceCodeFromChoice, toggleItem, type ServiceChoice } from "@/lib/domain/services";
import { ActivationCode } from "./ActivationCode";

type Cell = { barberId: string; date: string; hour: string };

export function FreeSlotSheet({ cell, onClose, onChanged }: { cell: Cell | null; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const { slug, config } = usePanel();
  const toast = useToast();
  const supabase = getBrowserClient();
  const [mode, setMode] = useState<"menu" | "fit" | "block" | "done">("menu");
  const [created, setCreated] = useState<{ name: string; phone: string; code: string } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ClientRow[]>([]);
  const [picked, setPicked] = useState<ClientRow | null>(null);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [choice, setChoice] = useState<ServiceChoice>({ ...EMPTY_CHOICE, corte: true });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode("menu");
    setCreated(null);
    setQuery("");
    setResults([]);
    setPicked(null);
    setPhone("");
    setName("");
    setChoice({ ...EMPTY_CHOICE, corte: true });
    setNote("");
  }, [cell]);

  useEffect(() => {
    if (mode !== "fit" || query.trim().length < 2) {
      setResults([]);
      return;
    }
    const h = setTimeout(async () => {
      try {
        setResults((await adminSearchClients(supabase, { slug, query, filter: "all" })).slice(0, 6));
      } catch {
        /* ignora */
      }
    }, 250);
    return () => clearTimeout(h);
  }, [query, mode, supabase, slug]);

  const chosenCode = serviceCodeFromChoice(choice);
  const chosen = config.services.find((s) => s.code === chosenCode) ?? null;

  if (!cell) return null;
  const barber = config.barbers.find((b) => b.id === cell.barberId);
  const slotStart = localToIso(cell.date, cell.hour);
  const title = `${barber?.name} · ${cell.hour}`;

  async function fit() {
    const p = picked?.phone ?? phone;
    const n = picked?.name ?? name;
    if (!picked && (!isValidMobile(phone) || !name.trim())) {
      toast("Preencha o WhatsApp e o nome do cliente.", "error");
      return;
    }
    setBusy(true);
    try {
      const r = await adminCreateAppointment(supabase, { slug, phone: p, name: n.trim(), service: chosen!.code, barberId: cell!.barberId, slotStart });
      toast(`Encaixado: ${r.client_name} às ${cell!.hour}`, "success");
      await onChanged();
      if (r.activation_code) {
        setCreated({ name: r.client_name, phone: r.client_phone, code: r.activation_code });
        setMode("done");
      } else onClose();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function block() {
    setBusy(true);
    try {
      await adminCreateBlock(supabase, { slug, barberId: cell!.barberId, date: cell!.date, slotStart, allDay: false, note: note.trim() || null });
      toast("Horário bloqueado", "success");
      await onChanged();
      onClose();
    } catch (e) {
      const de = toDomainError(e);
      toast(de.code === "block_conflict" ? `${errorText(de)} ${de.details ?? ""}` : errorText(de), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open onClose={onClose} title={title}>
      <p className="-mt-2 mb-4 text-muted">{longDateLabel(cell.date)} · {pt.panel.free}</p>
      {mode === "menu" && (
        <div className="flex flex-col gap-3">
          <Button full icon={<UserPlus className="size-5" aria-hidden="true" />} onClick={() => setMode("fit")}>
            {pt.panel.fit}
          </Button>
          <Button variant="secondary" full icon={<Ban className="size-5" aria-hidden="true" />} onClick={() => setMode("block")}>
            {pt.panel.block}
          </Button>
        </div>
      )}

      {mode === "fit" && (
        <div className="flex flex-col gap-4">
          {!picked ? (
            <>
              <div className="flex flex-col gap-2">
                <label htmlFor="busca" className="font-medium">Buscar cliente (nome ou telefone)</label>
                <input
                  id="busca"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoComplete="off"
                  className="h-12 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text"
                />
                {results.length > 0 && (
                  <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border" role="listbox">
                    {results.map((r) => (
                      <li key={r.id}>
                        <button type="button" role="option" aria-selected={false} onClick={() => setPicked(r)} className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left hover:bg-surface-2">
                          <span className="font-medium">{r.name}</span>
                          <span className="text-[14px] text-muted">{formatPhone(r.phone)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-[15px] text-muted">Ou cadastre rápido:</p>
              <PhoneInput id="fit-phone" value={phone} onChange={setPhone} label="WhatsApp do cliente" />
              <div className="flex flex-col gap-2">
                <label htmlFor="fit-name" className="font-medium">Nome</label>
                <input id="fit-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} className="h-12 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text" />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-border-strong p-3">
              <div>
                <p className="font-semibold">{picked.name}</p>
                <p className="text-[14px] text-muted">{formatPhone(picked.phone)}</p>
              </div>
              <button type="button" className="min-h-12 px-2 underline underline-offset-4" onClick={() => setPicked(null)}>trocar</button>
            </div>
          )}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-medium">Serviço</legend>
            <div className="flex flex-wrap gap-2">
              {ITEMS.filter((i) => i !== "risquinho" || choice.corte).map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={choice[i]}
                  onClick={() => setChoice((c) => toggleItem(c, i, !c[i]))}
                  className={`min-h-11 rounded-full border px-3 text-[14px] ${choice[i] ? "border-text bg-text text-primary-fg" : "border-border-strong"}`}
                >
                  {ITEM_LABEL[i]}
                </button>
              ))}
            </div>
            <p className="text-[14px] text-muted" aria-live="polite">
              {chosen ? `${chosen.name} · ${formatBRL(chosen.price_cents)} · ${formatDuration(chosen.duration_minutes)}` : "Escolha ao menos um serviço."}
            </p>
          </fieldset>
          <Button full loading={busy} disabled={!chosen} onClick={() => void fit()}>Encaixar</Button>
        </div>
      )}

      {mode === "done" && created && (
        <div className="flex flex-col gap-3">
          <p>Cliente novo cadastrado. Para ele ver e desmarcar os horários pelo celular, mande o código:</p>
          <ActivationCode name={created.name} phone={created.phone} code={created.code} days={30} />
          <Button variant="secondary" full onClick={onClose}>Fechar</Button>
        </div>
      )}

      {mode === "block" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor="block-note" className="font-medium">Motivo (opcional)</label>
            <input id="block-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: almoço, médico" className="h-12 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text" />
          </div>
          <Button full loading={busy} onClick={() => void block()}>{pt.panel.block}</Button>
        </div>
      )}
    </BottomSheet>
  );
}
