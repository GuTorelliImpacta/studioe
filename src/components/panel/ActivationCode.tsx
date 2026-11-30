"use client";
import { ShieldCheck } from "lucide-react";
import { msg, waLink } from "@/content/whatsapp";
import { LinkButton } from "@/components/ui/Button";
import { usePanel } from "./PanelContext";

/** Mostra o código de ativação UMA vez (o banco só guarda o hash) e manda pelo WhatsApp do cliente. */
export function ActivationCode({ name, phone, code, days }: { name: string; phone: string; code: string; days: number }) {
  const { slug } = usePanel();
  const link = typeof window !== "undefined" ? `${window.location.origin}/${slug}/meus-horarios` : `/${slug}/meus-horarios`;
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-success/50 bg-[#10241a] p-4" role="status">
      <p className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="size-5 text-success" aria-hidden="true" /> Código para {name} criar a senha
      </p>
      <p className="text-center font-mono text-[32px] font-bold tracking-[0.3em]">{code}</p>
      <p className="text-[14px] text-muted">
        Vale {days} dias e só aparece agora. Mande só para o WhatsApp do próprio cliente.
      </p>
      <LinkButton variant="whatsapp" full href={waLink(phone, msg.activationCode({ nome: name, codigo: code, link, dias: days }))} target="_blank" rel="noopener noreferrer">
        Mandar código no WhatsApp
      </LinkButton>
    </div>
  );
}
