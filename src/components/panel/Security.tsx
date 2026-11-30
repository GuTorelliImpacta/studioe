"use client";
import { useCallback, useEffect, useState } from "react";
import { KeyRound, ShieldCheck, ShieldAlert } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";

type Factor = { id: string; friendly_name?: string; status: string; created_at: string };

export function Security() {
  const { userEmail } = usePanel();
  const toast = useToast();
  const supabase = getBrowserClient();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ a: "", b: "" });

  const load = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors((data?.totp ?? []) as Factor[]);
  }, [supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const verified = factors?.filter((f) => f.status === "verified") ?? [];

  async function startEnroll() {
    setBusy(true);
    // remove tentativas antigas não verificadas
    for (const f of factors ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Celular ${new Date().toISOString().slice(0, 16).replace("T", " ")}` });
    setBusy(false);
    if (error || !data) {
      console.error("[mfa] enroll", error?.message);
      toast("Não deu pra iniciar a ativação. Tente de novo.", "error");
      return;
    }
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirmEnroll() {
    if (!enroll) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
    setBusy(false);
    if (error) {
      console.error("[mfa] verify", error.message);
      toast("Código incorreto. Confira o app e tente de novo.", "error");
      setCode("");
      return;
    }
    setEnroll(null);
    setCode("");
    toast("Verificação em duas etapas ativada", "success");
    await load();
  }

  async function changePassword() {
    if (pw.a.length < 12) return toast("Use pelo menos 12 caracteres.", "error");
    if (pw.a !== pw.b) return toast("As senhas não batem.", "error");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    setBusy(false);
    if (error) return toast(error.message.includes("reauthentication") ? "Entre de novo e repita a troca." : "Não deu pra trocar a senha.", "error");
    setPw({ a: "", b: "" });
    toast("Senha trocada", "success");
  }

  const input = "h-12 w-full rounded-xl border border-border-strong bg-bg px-3 outline-none focus:border-text";

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px]">Segurança</h1>
      <p className="text-muted">Conta: {userEmail}</p>

      <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border-strong bg-surface p-4">
        <h2 className="flex items-center gap-2 text-[20px]">
          {verified.length ? <ShieldCheck className="size-5 text-success" aria-hidden="true" /> : <ShieldAlert className="size-5 text-warning" aria-hidden="true" />}
          Verificação em duas etapas
        </h2>
        {factors === null ? null : verified.length ? (
          <p>Ativada. Para entrar no painel é preciso a senha e o código do app autenticador.</p>
        ) : enroll ? (
          <div className="flex flex-col gap-3">
            <p>1. Abra o Google Authenticator (ou similar) e leia o QR code:</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enroll.qr} alt="QR code para o app autenticador" width={200} height={200} className="self-center rounded-xl bg-white p-2" />
            <p className="break-all text-[14px] text-muted">Ou digite a chave: <span className="font-mono text-text">{enroll.secret}</span></p>
            <label htmlFor="mfa-code" className="font-medium">2. Digite o código de 6 números que aparece no app:</label>
            <input
              id="mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${input} text-center text-[22px] tracking-[0.4em]`}
            />
            <Button full loading={busy} disabled={code.length !== 6} onClick={() => void confirmEnroll()}>Ativar</Button>
          </div>
        ) : (
          <>
            <p className="text-muted">
              Recomendado. Mesmo que alguém descubra a senha, não entra sem o código do seu celular. O painel mostra telefones e o histórico dos clientes.
            </p>
            <Button full loading={busy} onClick={() => void startEnroll()}>Ativar com app autenticador</Button>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface p-4">
        <h2 className="flex items-center gap-2 text-[20px]"><KeyRound className="size-5" aria-hidden="true" /> Trocar senha</h2>
        <label htmlFor="pw1" className="font-medium">Nova senha (mínimo 12 caracteres)</label>
        <input id="pw1" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw((p) => ({ ...p, a: e.target.value }))} className={input} />
        <label htmlFor="pw2" className="font-medium">Repita a nova senha</label>
        <input id="pw2" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw((p) => ({ ...p, b: e.target.value }))} className={input} />
        <Button variant="secondary" full loading={busy} onClick={() => void changePassword()}>Trocar senha</Button>
      </section>
    </div>
  );
}
