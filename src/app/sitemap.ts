import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = `${env.NEXT_PUBLIC_SITE_URL}/${env.NEXT_PUBLIC_DEFAULT_SLUG}`;
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/agendar`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/privacidade`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
