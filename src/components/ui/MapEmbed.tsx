"use client";
import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Fachada: só carrega o iframe do Google Maps quando entra na tela. */
export function MapEmbed({ query, title }: { query: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting) {
        setShow(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius)] border border-border bg-surface-2">
      {show ? (
        <iframe
          title={title}
          src={`https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`}
          className="absolute inset-0 size-full"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div className="hatched absolute inset-0 flex items-center justify-center text-muted">
          <MapPin className="size-8" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
