"use client";
import { useEffect, useState } from "react";
import { pt } from "@/content/pt-BR";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminCreateBlock } from "@/lib/rpc";
import { errorText, toDomainError } from "@/lib/rpc/errors";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";

export function BlockDaySheet({ open, defaultDate, onClose, onChanged }: { open: boolean; defaultDate: string; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const { slug, config } = usePanel();
  const toast = useToast();
  const [who, setWho] = useState<string>("both");
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDate(defaultDate);
      setError(null);
    }
  }, [open, defaultDate]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await adminCreateBlock(getBrowserClient(), { slug, barberId: who === "both" ? null : who, date, slotStart: null, allDay: true, note: note.trim() || null });
      toast("Dia bloqueado", "success");
      await onChanged();
      onClose();
    } catch (e) {
      const de = toDomainError(e);
      setError(de.code === "block_conflict" ? `${errorText(de)} (${de.details}). Desmarque antes de bloquear o dia.` : errorText(de));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={pt.panel.blockDay}>
      <div className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-2 font-medium">Barbeiro</legend>
          <div className="grid grid-cols-3 gap-2">
            {[...config.barbers.map((b) => ({ id: b.id, label: b.name })), { id: "both", label: "Os dois" }].map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={who === o.id}
                onClick={() => setWho(o.id)}
                className={`h-12 rounded-xl border font-medium ${who === o.id ? "border-text bg-text text-primary-fg" : "border-border-strong"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <label htmlFor="bd-date" className="font-medium">Data</label>
          <input id="bd-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-12 rounded-xl border border-border-strong bg-bg px-3 [color-scheme:dark]" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="bd-note" className="font-medium">Motivo</label>
          <input id="bd-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: feriado, folga, curso" className="h-12 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text" />
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button full loading={busy} disabled={!date} onClick={() => void submit()}>{pt.panel.blockDay}</Button>
      </div>
    </BottomSheet>
  );
}
