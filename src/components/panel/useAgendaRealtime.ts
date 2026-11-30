"use client";
import { useEffect, useRef } from "react";
import { getBrowserClient } from "@/lib/supabase/browser";

export type AgendaChange = { id: string; barber_id: string; date: string; op: "INSERT" | "UPDATE" | "DELETE" };

/** Canal privado "shop:<id>:agenda" (só membros da barbearia passam pela policy de realtime.messages). */
export function useAgendaRealtime(shopId: string, onChange: (c: AgendaChange) => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const supabase = getBrowserClient();
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    void (async () => {
      await supabase.realtime.setAuth();
      if (!active) return;
      channel = supabase
        .channel(`shop:${shopId}:agenda`, { config: { private: true } })
        .on("broadcast", { event: "agenda_changed" }, ({ payload }) => cb.current(payload as AgendaChange))
        .subscribe();
    })();
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [shopId]);
}
