import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getShopConfig } from "@/lib/rpc/shop";
import { getServerProfile } from "@/lib/profile-server";
import { BookingFlow } from "@/components/booking/BookingFlow";

export const metadata: Metadata = { title: "Agendar horário" };

export default async function AgendarPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await getShopConfig(slug);
  if (!config) notFound();
  const profile = await getServerProfile(slug);
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-6">
      <Suspense>
        <BookingFlow slug={slug} config={config} initialProfile={profile} />
      </Suspense>
    </main>
  );
}
