import { notFound, redirect } from "next/navigation";
import { getServerClient } from "@/lib/supabase/server";
import { getShopConfig } from "@/lib/rpc/shop";
import { amIMember } from "@/lib/rpc";
import { PanelProvider } from "@/components/panel/PanelContext";
import { PanelShell } from "@/components/panel/PanelShell";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await getShopConfig(slug);
  if (!config) notFound();

  // Sessão verificada no servidor com getUser() (valida o token no Auth) + am_i_member
  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.is_anonymous) redirect(`/${slug}/painel/entrar`);
  // Com verificação em duas etapas ativada, a sessão precisa estar em AAL2
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect(`/${slug}/painel/entrar?mfa=1`);
  if (!(await amIMember(supabase, slug))) redirect(`/${slug}/painel/entrar?erro=acesso`);

  return (
    <PanelProvider slug={slug} config={config} userEmail={data.user.email ?? ""}>
      <PanelShell>{children}</PanelShell>
    </PanelProvider>
  );
}
