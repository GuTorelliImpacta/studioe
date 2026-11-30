"use client";
import { useState } from "react";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { isValidMobile, maskPhone } from "@/lib/domain/phone";
import { ensureSession, getBrowserClient } from "@/lib/supabase/browser";
import { checkPhone, getMyProfile, loginClient, registerClient } from "@/lib/rpc";
import { errorText, toDomainError } from "@/lib/rpc/errors";
import type { Profile } from "@/lib/rpc/schemas";
import { Button, LinkButton } from "@/components/ui/Button";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { PinInput } from "@/components/ui/PinInput";
import { StickyFooter } from "@/components/ui/StickyFooter";

type Phase = "phone" | "register" | "pin" | "not_found";

export function IdentifyForm({
  slug, mode, shopWhatsapp, onDone,
}: {
  slug: string;
  mode: "book" | "login";
  shopWhatsapp: string;
  onDone: (p: Profile) => void;
}) {
  const [phase, setPhase] = useState<Phase>("phone");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [needsPin, setNeedsPin] = useState(false);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgot, setShowForgot] = useState(false);

  const supabase = getBrowserClient();

  async function finish() {
    const profile = await getMyProfile(supabase, slug);
    if (!profile.client) throw new Error("not_identified");
    onDone(profile);
  }

  async function submitPhone() {
    setError(null);
    if (!isValidMobile(phone)) {
      setError(pt.error.invalidPhone);
      return;
    }
    setLoading(true);
    try {
      await ensureSession(supabase);
      const r = await checkPhone(supabase, slug, phone);
      if (r.status === "existing") setPhase("pin");
      else if (r.status === "needs_pin") {
        setNeedsPin(true);
        setPhase("register");
      } else setPhase(mode === "book" ? "register" : "not_found");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  async function submitRegister() {
    setError(null);
    if (!name.trim()) return setError(pt.error.invalidName);
    if (pin.length !== 4) return setError(pt.error.trivialPin);
    if (pin !== pin2) return setError(pt.step.pinMismatch);
    if (!consent) return setError(pt.step.consentRequired);
    if (needsPin && !/^\d{6}$/.test(code)) return setError(pt.step.codeHelp);
    setLoading(true);
    try {
      await ensureSession(supabase);
      const r = await registerClient(supabase, { slug, phone, name: name.trim(), pin, consent, code: needsPin ? code : null });
      switch (r.status) {
        case "ok":
          await finish();
          return;
        case "wrong_code":
          setCode("");
          setError(t(pt.step.codeWrong, { n: r.attempts_left }));
          return;
        case "code_expired":
          setError(pt.step.codeExpired);
          return;
        case "code_locked":
          setError(pt.step.codeLocked);
          return;
        case "rate_limited":
          setError(pt.error.rateLimited);
          return;
      }
    } catch (e) {
      const de = toDomainError(e);
      if (de.code === "phone_exists") {
        setPin("");
        setPhase("pin");
      } else setError(errorText(de));
    } finally {
      setLoading(false);
    }
  }

  async function submitPin(value = pin) {
    setError(null);
    if (value.length !== 4) return;
    setLoading(true);
    try {
      await ensureSession(supabase);
      const r = await loginClient(supabase, { slug, phone, pin: value });
      switch (r.status) {
        case "ok":
          await finish();
          return;
        case "wrong_pin":
          setPin("");
          setError(t(pt.error.pinWrong, { n: r.attempts_left }));
          return;
        case "locked":
          setPin("");
          setError(pt.error.pinLocked);
          setShowForgot(true);
          return;
        case "needs_pin":
          setNeedsPin(true);
          setPhase("register");
          return;
        case "rate_limited":
          setError(pt.error.rateLimited);
          return;
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  const forgotLink = waLink(shopWhatsapp, msg.forgotPin({ nome: name || null, telefone: maskPhone(phone) }));

  if (phase === "phone") {
    return (
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submitPhone();
        }}
      >
        <PhoneInput value={phone} onChange={setPhone} label={pt.step.phoneLabel} help={pt.step.phoneHelp} error={error} autoFocus />
        <StickyFooter>
          <Button type="submit" full loading={loading} disabled={!isValidMobile(phone)}>
            {pt.step.next}
          </Button>
        </StickyFooter>
      </form>
    );
  }

  if (phase === "not_found") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[17px]">{pt.step.phoneNotFound}</p>
        <LinkButton href={`/${slug}/agendar`} full>{pt.home.ctaBook}</LinkButton>
        <Button variant="ghost" onClick={() => setPhase("phone")}>Usar outro número</Button>
      </div>
    );
  }

  if (phase === "pin") {
    return (
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submitPin();
        }}
      >
        <p className="text-muted">
          WhatsApp: <span className="text-text">{maskPhone(phone)}</span>{" "}
          <button type="button" className="ml-1 underline underline-offset-4" onClick={() => setPhase("phone")}>trocar</button>
        </p>
        <PinInput value={pin} onChange={setPin} label={pt.step.enterPin} error={error} autoFocus onComplete={(v) => void submitPin(v)} />
        <div>
          <button type="button" className="min-h-12 text-[16px] underline underline-offset-4" onClick={() => setShowForgot((v) => !v)}>
            {pt.step.forgotPin}
          </button>
          {showForgot && (
            <div className="mt-2 flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface p-4">
              <p>{pt.step.forgotPinBody}</p>
              <LinkButton variant="whatsapp" href={forgotLink} target="_blank" rel="noopener noreferrer">WhatsApp</LinkButton>
            </div>
          )}
        </div>
        <StickyFooter>
          <Button type="submit" full loading={loading} disabled={pin.length !== 4}>
            {pt.step.enter}
          </Button>
        </StickyFooter>
      </form>
    );
  }

  // register (novo ou cliente criado por encaixe)
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submitRegister();
      }}
    >
      {needsPin && <p className="text-[19px] font-semibold">{pt.step.welcomeBack}</p>}
      {needsPin && (
        <div className="flex flex-col gap-2 rounded-[var(--radius)] border border-border-strong bg-surface p-4">
          <label htmlFor="activation-code" className="text-[16px] font-medium">{pt.step.codeLabel}</label>
          <input
            id="activation-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-14 w-full rounded-[var(--radius)] border border-border-strong bg-bg px-4 text-center text-[24px] font-semibold tracking-[0.4em] outline-none focus:border-text"
          />
          <p className="text-[15px] text-muted">{pt.step.codeHelp}</p>
          <LinkButton variant="whatsapp" size="md" href={waLink(shopWhatsapp, msg.needCode({ telefone: maskPhone(phone) }))} target="_blank" rel="noopener noreferrer">
            {pt.step.askCode}
          </LinkButton>
        </div>
      )}
      <p className="text-muted">
        WhatsApp: <span className="text-text">{maskPhone(phone)}</span>{" "}
        <button type="button" className="ml-1 underline underline-offset-4" onClick={() => setPhase("phone")}>trocar</button>
      </p>
      <div className="flex flex-col gap-2">
        <label htmlFor="name" className="text-[16px] font-medium">{pt.step.nameLabel}</label>
        <input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder={pt.step.namePlaceholder}
          autoComplete="given-name"
          autoCapitalize="words"
          className="h-14 w-full rounded-[var(--radius)] border border-border-strong bg-surface px-4 text-[19px] outline-none placeholder:text-[#77716a] focus:border-text"
        />
      </div>
      <div className="flex flex-col gap-1">
        <PinInput value={pin} onChange={setPin} label={pt.step.createPin} id="pin-new" />
        <p className="text-[15px] text-muted">{pt.step.createPinHelp}</p>
      </div>
      <PinInput value={pin2} onChange={setPin2} label={pt.step.confirmPin} id="pin-confirm" />
      <label className="flex min-h-12 cursor-pointer items-start gap-3 text-[16px]">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--text)]" />
        <span>{pt.step.consent}</span>
      </label>
      {error && <p role="alert" className="text-[15px] text-danger">{error}</p>}
      <StickyFooter>
        <Button type="submit" full loading={loading} disabled={!name.trim() || pin.length !== 4 || pin2.length !== 4 || !consent || (needsPin && code.length !== 6)}>
          {pt.step.next}
        </Button>
      </StickyFooter>
    </form>
  );
}
