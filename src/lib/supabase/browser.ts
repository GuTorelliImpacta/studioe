"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

export type Supa = SupabaseClient<Database>;

let client: Supa | undefined;

/** Cliente único do navegador. A sessão fica em cookies (180 dias). */
export function getBrowserClient(): Supa {
  if (!client) {
    client = createBrowserClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      cookieOptions: { maxAge: 60 * 60 * 24 * 180, sameSite: "lax", path: "/" },
    });
  }
  return client;
}

/** Garante uma sessão: cria uma anônima só quando precisa (Passo 4 ou Meus horários). */
export async function ensureSession(supabase: Supa): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}
