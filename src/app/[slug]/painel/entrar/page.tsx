import { notFound } from "next/navigation";
import { getShopConfig } from "@/lib/rpc/shop";
import { LoginForm } from "@/components/panel/LoginForm";
import { ShopHeader } from "@/components/booking/ShopHeader";

export default async function EntrarPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string; mfa?: string }> }) {
  const { slug } = await params;
  const { erro, mfa } = await searchParams;
  const config = await getShopConfig(slug);
  if (!config) notFound();
  return (
    <>
      <ShopHeader name={config.shop.name} />
      <main className="mx-auto w-full max-w-sm px-4 pb-10">
        <LoginForm slug={slug} title={`Painel do ${config.shop.name}`} notMember={erro === "acesso"} needsMfa={mfa === "1"} />
      </main>
    </>
  );
}
