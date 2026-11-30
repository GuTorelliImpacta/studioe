"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pt } from "@/content/pt-BR";
import { getBrowserClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/Button";

type Step = "password" | "mfa";

export function LoginForm({ slug, title, notMember, needsMfa }: { slug: string; title: string; notMember: boolean; needsMfa: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(needsMfa ? "mfa" : "password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(notMember ? pt.panel.notMember : null);

  // Sessão anônima de cliente neste navegador não serve para o painel
  useEffect(() => {
    if (needsMfa) return;
    const supabase = getBrowserClient();
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user?.is_anonymous) void supabase.auth.signOut({ scope: "local" });
    });
  }, [needsMfa]);

  function done() {
    router.replace(`/${slug}/painel`);
    router.refresh();
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = getBrowserClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (err) {
      setError(/rate|too many/i.test(err.message) ? pt.error.rateLimited : pt.panel.loginError);
      setLoading(false);
      return;
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      setStep("mfa");
      setLoading(false);
      return;
    }
    done();
  }

  async function submitMfa(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = getBrowserClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totp = factors?.totp.find((f) => f.status === "verified");
    if (!totp) {
      setError(pt.error.generic);
      setLoading(false);
      return;
    }
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code });
    if (err) {
      setError("Código incorreto ou vencido. Confira o app autenticador.");
      setCode("");
      setLoading(false);
      return;
    }
    done();
  }

  const input = "h-14 w-full rounded-[var(--radius)] border border-border-strong bg-surface px-4 text-[18px] outline-none focus:border-text";

  if (step === "mfa") {
    return (
      <form onSubmit={submitMfa} className="flex flex-col gap-5">
        <h1 className="text-center text-[28px]">{title}</h1>
        <div className="flex flex-col gap-2">
          <label htmlFor="totp" className="font-medium">Código do app autenticador</label>
          <input
            id="totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${input} text-center text-[24px] tracking-[0.4em]`}
          />
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button type="submit" full loading={loading} disabled={code.length !== 6}>Confirmar</Button>
        <button
          type="button"
          className="min-h-12 text-[15px] text-muted underline underline-offset-4"
          onClick={async () => {
            await getBrowserClient().auth.signOut();
            setStep("password");
          }}
        >
          Entrar com outra conta
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submitPassword} className="flex flex-col gap-5">
      <h1 className="text-center text-[28px]">{title}</h1>
      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="font-medium">{pt.panel.email}</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="font-medium">{pt.panel.password}</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" full loading={loading}>{pt.panel.login}</Button>
    </form>
  );
}
