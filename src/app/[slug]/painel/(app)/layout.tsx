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
  if (!(await amIMember(supabase, slug))) redirect(`/${slug}/painel/entrar?erro=acesso`);

  return (
    <PanelProvider slug={slug} config={config} userEmail={data.user.email ?? ""}>
      <PanelShell>{children}</PanelShell>
    </PanelProvider>
  );
}
