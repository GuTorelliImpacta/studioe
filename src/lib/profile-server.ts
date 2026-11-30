import "server-only";
import { getServerClient, hasAuthCookie } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/rpc";
import type { Profile } from "@/lib/rpc/schemas";

/** Perfil do cliente deste aparelho, lido no servidor (só se houver cookie de sessão). */
export async function getServerProfile(slug: string): Promise<Profile | null> {
  if (!(await hasAuthCookie())) return null;
  try {
    const supabase = await getServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user || !data.user.is_anonymous) return null;
    const profile = await getMyProfile(supabase, slug);
    return profile.client ? profile : null;
  } catch {
    return null;
  }
}
