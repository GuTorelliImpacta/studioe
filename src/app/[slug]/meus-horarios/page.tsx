import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getShopConfig } from "@/lib/rpc/shop";
import { getServerProfile } from "@/lib/profile-server";
import { MyBookings } from "@/components/booking/MyBookings";
import { ShopHeader } from "@/components/booking/ShopHeader";

export const metadata: Metadata = { title: "Meus horários", robots: { index: false } };

export default async function MeusHorariosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await getShopConfig(slug);
  if (!config) notFound();
  const profile = await getServerProfile(slug);
  return (
    <>
      <ShopHeader name={config.shop.name} slug={slug} compact />
      <main className="mx-auto w-full max-w-md px-4 pb-10">
        <MyBookings slug={slug} shop={config.shop} initialProfile={profile} />
      </main>
    </>
  );
}
