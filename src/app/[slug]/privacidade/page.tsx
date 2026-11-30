import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getShopConfig } from "@/lib/rpc/shop";
import { ShopHeader } from "@/components/booking/ShopHeader";
import { LinkButton } from "@/components/ui/Button";
import { waLink } from "@/content/whatsapp";

export const metadata: Metadata = { title: "Privacidade" };

export default async function PrivacidadePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await getShopConfig(slug);
  if (!config) notFound();
  const { shop } = config;
  return (
    <>
      <ShopHeader name={shop.name} slug={slug} compact />
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 pb-10">
        <h1 className="text-[28px]">Privacidade</h1>
        <section className="flex flex-col gap-2">
          <h2 className="text-[22px]">O que guardamos</h2>
          <p className="text-muted">Seu número de WhatsApp, o nome ou apelido que você informar, uma senha de 4 números (guardada de forma criptografada, nem a barbearia consegue ver) e os horários que você marcou.</p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-[22px]">Pra quê</h2>
          <p className="text-muted">Só pra agendar seus horários e pra barbearia falar com você sobre eles pelo WhatsApp (lembrete, mudança ou cancelamento). Não vendemos nem passamos seus dados pra ninguém.</p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-[22px]">Por quanto tempo</h2>
          <p className="text-muted">Enquanto você for cliente. Se ficar 2 anos sem marcar horário, apagamos seu nome e telefone automaticamente. Este celular fica lembrado por até 180 dias sem uso; depois disso pedimos seu WhatsApp e senha de novo.</p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-[22px]">Como protegemos</h2>
          <p className="text-muted">Os dados ficam num banco em São Paulo, com acesso só pela barbearia (com senha e verificação em duas etapas). Sua senha é guardada embaralhada (ninguém consegue ler). A conexão é sempre criptografada (HTTPS). Quem erra a senha várias vezes é bloqueado por um tempo.</p>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-[22px]">Como pedir a exclusão</h2>
          <p className="text-muted">É só chamar a barbearia no WhatsApp e pedir. Apagamos seu nome e telefone; os horários antigos ficam só como número nas estatísticas, sem identificar você.</p>
          <LinkButton variant="whatsapp" href={waLink(shop.whatsapp, "Oi! Quero pedir a exclusão dos meus dados do agendamento do Estudio É.")} target="_blank" rel="noopener noreferrer">
            Pedir exclusão
          </LinkButton>
        </section>
        <Link href={`/${slug}`} className="min-h-12 text-muted underline underline-offset-4">Voltar ao início</Link>
      </main>
    </>
  );
}
