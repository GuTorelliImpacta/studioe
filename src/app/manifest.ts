import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Estúdio É · Agendamento",
    short_name: "Estúdio É",
    description: "Agende seu horário no Estúdio É em menos de 1 minuto.",
    start_url: `/${env.NEXT_PUBLIC_DEFAULT_SLUG}`,
    display: "standalone",
    background_color: "#04045C",
    theme_color: "#04045C",
    lang: "pt-BR",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
