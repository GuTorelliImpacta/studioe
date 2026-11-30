"use client";
import { useEffect, useState } from "react";
import { BellRing, KeyRound, Phone, UserX, XCircle } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { msg, telLink, waLink } from "@/content/whatsapp";
import { formatBRL, formatTime, longDateLabel, relativeDayWord, toLocalDate, weekdayLong } from "@/lib/domain/format";
import { formatPhone } from "@/lib/domain/phone";
import { getBrowserClient } from "@/lib/supabase/browser";
import { adminCancel, adminDeleteBlock, adminNoShow, adminReminderSent, adminResetPin } from "@/lib/rpc";
import { errorText } from "@/lib/rpc/errors";
import type { AgendaItem } from "@/lib/rpc/schemas";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, LinkButton } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";
import { ActivationCode } from "./ActivationCode";

export function AppointmentSheet({ item, onClose, onChanged }: { item: AgendaItem | null; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const { slug, config } = usePanel();
  const toast = useToast();
  const supabase = getBrowserClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelMode, setCancelMode] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelledMsg, setCancelledMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [newCode, setNewCode] = useState<string | null>(null);

  useEffect(() => {
    setCancelMode(false);
    setReason("");
    setConfirmReset(false);
    setNewCode(null);
  }, [item?.id]);

  const open = !!item || !!cancelledMsg;
  const close = () => {
    setCancelledMsg(null);
    onClose();
  };

  if (cancelledMsg && !item) {
    return (
      <BottomSheet open title="Horário desmarcado" onClose={close}>
        <div className="flex flex-col gap-3">
          <p>Quer avisar o cliente pelo WhatsApp com a mensagem pronta?</p>
          <LinkButton variant="whatsapp" full href={cancelledMsg} target="_blank" rel="noopener noreferrer" onClick={close}>
            Avisar no WhatsApp
          </LinkButton>
          <Button variant="secondary" full onClick={close}>Agora não</Button>
        </div>
      </BottomSheet>
    );
  }
  if (!item) return null;

  const barber = config.barbers.find((b) => b.id === item.barber_id);
  const day = toLocalDate(new Date(item.starts_at));
  const hora = formatTime(item.starts_at);
  const link = typeof window !== "undefined" ? `${window.location.origin}/${slug}` : `/${slug}`;

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast(ok, "success");
      await onChanged();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(null);
    }
  }

  if (item.kind === "block") {
    return (
      <BottomSheet open={open} onClose={close} title={pt.panel.blocked}>
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            {barber?.name} · {longDateLabel(day)} · {hora}–{formatTime(item.ends_at)}
          </p>
          {item.note && <p>Motivo: {item.note}</p>}
          <Button
            variant="secondary"
            full
            loading={busy === "unblock"}
            onClick={() => void run("unblock", () => adminDeleteBlock(supabase, item.id), "Horário desbloqueado").then(close)}
          >
            {pt.panel.unblock}
          </Button>
        </div>
      </BottomSheet>
    );
  }

  const c = item.client!;
  const started = new Date(item.starts_at).getTime() <= Date.now();
  const isConfirmed = item.status === "confirmed";
  const reminderText = msg.reminder({ nome: c.name, dia: relativeDayWord(day), hora, barbeiro: barber?.name ?? "", link: `${link}/meus-horarios` });

  return (
    <BottomSheet open={open} onClose={close} title={c.name}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-[17px]">{formatPhone(c.phone)}</p>
          <p className="text-muted">
            {item.service?.name} · {formatBRL(item.price_cents ?? 0)}
          </p>
          <p className="text-muted">
            {longDateLabel(day)} · {hora} · {barber?.name}
          </p>
          <p className="font-medium">{item.visit_number === 1 ? pt.panel.newClient : t(pt.panel.visits, { n: item.visit_number ?? 1 })}</p>
          {item.status === "no_show" && <p className="flex items-center gap-1.5 text-danger"><UserX className="size-4" aria-hidden="true" /> {pt.panel.noShow}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <LinkButton variant="whatsapp" href={waLink(c.phone)} target="_blank" rel="noopener noreferrer">
            {pt.panel.whatsapp}
          </LinkButton>
          <LinkButton variant="secondary" href={telLink(c.phone)} icon={<Phone className="size-5" aria-hidden="true" />}>
            {pt.panel.call}
          </LinkButton>
        </div>

        {isConfirmed && !started && (
          <LinkButton
            variant="secondary"
            full
            href={waLink(c.phone, reminderText)}
            target="_blank"
            rel="noopener noreferrer"
            icon={<BellRing className="size-5" aria-hidden="true" />}
            onClick={() => void run("remind", () => adminReminderSent(supabase, item.id))}
          >
            {item.reminder_sent_at ? t(pt.panel.reminded, { hora: formatTime(item.reminder_sent_at) }) : pt.panel.remind}
          </LinkButton>
        )}

        {isConfirmed && started && (
          <Button
            variant="danger"
            full
            loading={busy === "noshow"}
            icon={<UserX className="size-5" aria-hidden="true" />}
            onClick={() => void run("noshow", () => adminNoShow(supabase, item.id), "Falta registrada")}
          >
            {pt.panel.noShowAction}
          </Button>
        )}

        {isConfirmed && !started && !cancelMode && (
          <Button variant="danger" full icon={<XCircle className="size-5" aria-hidden="true" />} onClick={() => setCancelMode(true)}>
            {pt.panel.cancel}
          </Button>
        )}
        {cancelMode && (
          <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-border p-3">
            <label htmlFor="reason" className="font-medium">Motivo (opcional)</label>
            <input
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-12 rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text"
            />
            <Button
              variant="danger"
              full
              loading={busy === "cancel"}
              onClick={() =>
                void run("cancel", async () => {
                  await adminCancel(supabase, item.id, reason || null);
                  setCancelledMsg(waLink(c.phone, msg.shopCancelled({ nome: c.name, diaSemana: weekdayLong(day), hora, link: `${link}/agendar` })));
                  onClose();
                }, "Horário desmarcado")
              }
            >
              Confirmar desmarcação
            </Button>
          </div>
        )}

        {newCode ? (
          <ActivationCode name={c.name} phone={c.phone} code={newCode} days={7} />
        ) : !confirmReset ? (
          <Button variant="ghost" full icon={<KeyRound className="size-5" aria-hidden="true" />} onClick={() => setConfirmReset(true)}>
            {pt.panel.resetPin}
          </Button>
        ) : (
          <div className="flex flex-col gap-2 rounded-[var(--radius)] border border-border p-3">
            <p className="text-[15px]">Gera um código para o cliente criar uma senha nova. Os celulares lembrados dele saem da conta. Só faça isso se o pedido veio do WhatsApp do próprio cliente.</p>
            <Button
              variant="secondary"
              full
              loading={busy === "reset"}
              onClick={() => void run("reset", async () => setNewCode((await adminResetPin(supabase, c.id)).code), "Senha liberada").then(() => setConfirmReset(false))}
            >
              Liberar
            </Button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
