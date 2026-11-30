import "server-only";
import { cache } from "react";
import { env } from "@/lib/env";
import { shopConfigSchema, type ShopConfig } from "./schemas";

/** Catálogo público lido no servidor com cache de 60s (sem supabase-js no navegador). */
export const getShopConfig = cache(async (slug: string): Promise<ShopConfig | null> => {
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_shop_config`, {
    method: "POST",
    headers: {
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_slug: slug }),
    next: { revalidate: 60, tags: [`shop:${slug}`] },
  });
  if (!res.ok) throw new Error(`get_shop_config falhou: ${res.status}`);
  const data: unknown = await res.json();
  if (data === null) return null;
  return shopConfigSchema.parse(data);
});
