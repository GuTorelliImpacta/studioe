import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, Instagram, MapPin, Navigation } from "lucide-react";
import { getShopConfig } from "@/lib/rpc/shop";
import { getServerProfile } from "@/lib/profile-server";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { formatBRL } from "@/lib/domain/format";
import { ITEM_LABEL, ITEMS, itemPrices } from "@/lib/domain/services";
import { formatPhone } from "@/lib/domain/phone";
import { LinkButton } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonClass";
import { MapEmbed } from "@/components/ui/MapEmbed";
import { ShopHeader } from "@/components/booking/ShopHeader";
import { NextBookingCard } from "@/components/booking/NextBookingCard";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cfg = await getShopConfig(slug);
  if (!cfg) return {};
  const title = `${cfg.shop.name} · Agende seu horário`;
  const description = "Corte, barba e sobrancelha na Cachoeirinha. Escolha o barbeiro e o horário em menos de 1 minuto.";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/${slug}` },
    openGraph: { title, description, type: "website", locale: "pt_BR", url: `/${slug}`, siteName: cfg.shop.name },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage({ params }: Props) {
  const { slug } = await params;
  const cfg = await getShopConfig(slug);
  if (!cfg) notFound();
  const profile = await getServerProfile(slug);
  const { shop, services } = cfg;
  const mapsQuery = shop.maps_query ?? shop.address_line ?? shop.name;
  const next = profile?.upcoming[0];
  const prices = itemPrices(services);
  const allPrices = services.map((s) => s.price_cents / 100);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BarberShop",
    name: shop.name,
    url: `${env.NEXT_PUBLIC_SITE_URL}/${slug}`,
    image: `${env.NEXT_PUBLIC_SITE_URL}/brand/logo-estudio-e.png`,
    telephone: `+${shop.whatsapp}`,
    priceRange: `R$ ${Math.min(...allPrices)}–${Math.max(...allPrices)}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Avenida Parada Pinto, 2388",
      addressLocality: "São Paulo",
      addressRegion: "SP",
      postalCode: "02611-000",
      addressCountry: "BR",
    },
    openingHoursSpecification: [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "11:00", closes: "18:00" },
    ],
    sameAs: shop.instagram_url ? [shop.instagram_url] : [],
  };

  return (
    <>
      <ShopHeader name={shop.name} />
      <main className="mx-auto flex w-full max-w-md flex-col gap-8 px-4 pb-10">
        <section className="flex flex-col gap-5 text-center animate-in">
          <h1 className="text-[28px]">{profile?.client ? t(pt.home.greetingKnown, { nome: profile.client.name }) : pt.home.greetingNew}</h1>
          {next && <NextBookingCard slug={slug} booking={next} shop={shop} clientName={profile!.client!.name} />}
          <div className="flex flex-col gap-3">
            <Link href={`/${slug}/agendar`} className={buttonClass("primary", "lg", true)} prefetch>
              <CalendarDays className="size-5" aria-hidden="true" /> {pt.home.ctaBook}
            </Link>
            <Link href={`/${slug}/meus-horarios`} className={buttonClass("secondary", "md", true)}>
              {pt.home.ctaMyBookings}
            </Link>
          </div>
        </section>

        <section aria-labelledby="servicos" className="flex flex-col gap-3">
          <h2 id="servicos" className="text-[22px]">{pt.home.servicesTitle}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius)] border border-border bg-surface">
            {ITEMS.filter((i) => prices[i] !== undefined).map((i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <span>
                  {ITEM_LABEL[i]}
                  {i === "risquinho" && <span className="text-[15px] text-muted"> ({pt.home.lineOnlyWithCut})</span>}
                </span>
                <span className="font-semibold tabular-nums">{formatBRL(prices[i]!)}</span>
              </li>
            ))}
          </ul>
          <p className="text-[15px] text-muted">{pt.home.cutBeardDuration}</p>
        </section>

        <section aria-labelledby="onde" className="flex flex-col gap-3">
          <h2 id="onde" className="text-[22px]">{pt.home.whereWeAre}</h2>
          <p className="flex items-start gap-2 text-muted">
            <MapPin className="mt-1 size-5 shrink-0" aria-hidden="true" /> {shop.address_line}
          </p>
          <MapEmbed query={mapsQuery} title={`Mapa: ${shop.name}`} />
          <LinkButton
            variant="secondary"
            full
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            icon={<Navigation className="size-5" aria-hidden="true" />}
          >
            {pt.home.openGps}
          </LinkButton>
        </section>

        <section aria-labelledby="horario" className="flex flex-col gap-2">
          <h2 id="horario" className="text-[22px]">{pt.home.hoursTitle}</h2>
          <p className="flex items-center gap-2 text-muted">
            <Clock className="size-5" aria-hidden="true" /> {pt.home.hours}
          </p>
        </section>

        <footer className="flex flex-col gap-4 border-t border-border pt-6">
          <LinkButton variant="whatsapp" full href={waLink(shop.whatsapp, msg.contact(profile?.client?.name))} target="_blank" rel="noopener noreferrer">
            {formatPhone(shop.whatsapp)}
          </LinkButton>
          <div className="flex items-center justify-between text-[15px] text-muted">
            {shop.instagram_url && (
              <a href={shop.instagram_url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-2 hover:text-text">
                <Instagram className="size-5" aria-hidden="true" /> Instagram
              </a>
            )}
            <Link href={`/${slug}/privacidade`} className="flex min-h-12 items-center hover:text-text">
              {pt.home.privacy}
            </Link>
          </div>
        </footer>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
