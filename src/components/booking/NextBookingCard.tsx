"use client";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { msg, waLink } from "@/content/whatsapp";
import { formatDayMonth, formatTime, relativeDayWord, toLocalDate, weekdayLong } from "@/lib/domain/format";
import { downloadIcs } from "@/lib/ics";
import { Button, LinkButton } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonClass";
import type { ShopConfig, UpcomingBooking } from "@/lib/rpc/schemas";

export function NextBookingCard({
  slug, booking, shop, clientName,
}: {
  slug: string;
  booking: UpcomingBooking;
  shop: ShopConfig["shop"];
  clientName: string;
}) {
  const day = toLocalDate(new Date(booking.starts_at));
  const hora = formatTime(booking.starts_at);
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-border-strong bg-surface p-4 text-left">
      <p className="text-[17px]">
        {t(pt.home.nextBooking, { diaSemana: weekdayLong(day), data: formatDayMonth(day), hora, barbeiro: booking.barber_name })}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="md"
          icon={<CalendarPlus className="size-5" aria-hidden="true" />}
          onClick={() =>
            downloadIcs({
              uid: booking.id,
              start: booking.starts_at,
              end: booking.ends_at,
              title: `${booking.service_name} com o ${booking.barber_name} · ${shop.name}`,
              location: shop.address_line ?? undefined,
            })
          }
        >
          Agenda
        </Button>
        {booking.can_cancel ? (
          <Link href={`/${slug}/meus-horarios`} className={buttonClass("secondary", "md")}>
            {pt.my.cancel}
          </Link>
        ) : (
          <LinkButton
            variant="whatsapp"
            size="md"
            href={waLink(shop.whatsapp, msg.lateCancel({ nome: clientName, dia: relativeDayWord(day), hora, barbeiro: booking.barber_name }))}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp
          </LinkButton>
        )}
      </div>
    </div>
  );
}
