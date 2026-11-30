/**
 * Integração contra o Supabase (chave PUBLICÁVEL, nunca service_role).
 * Pré-requisitos: login anônimo ligado; .env.local com NEXT_PUBLIC_SUPABASE_URL/KEY.
 * Opcional p/ testes de painel: TEST_ADMIN_EMAIL e TEST_ADMIN_PASSWORD.
 * Os clientes de teste usam telefones 551190000xxxx; limpe com supabase/tests/limpa-dados-teste.sql.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

function loadEnv() {
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
    }
  } catch {
    /* usa o ambiente */
  }
}
loadEnv();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SLUG = "estudio-e";
const run = Date.now() % 100000;
const phone = (i: number) => `55119${String(run).padStart(5, "0")}${String(i).padStart(3, "0")}`;
const fresh = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function anonClient(i: number, name = `Teste ${i}`): Promise<SupabaseClient> {
  const c = fresh();
  const { error } = await c.auth.signInAnonymously();
  if (error) throw error;
  const r = await c.rpc("client_register", { p_slug: SLUG, p_phone: phone(i), p_name: name, p_pin: "4826", p_consent: true });
  if (r.error) throw r.error;
  return c;
}

let shop: { id: string };
let mauri: string;
let alvaro: string;
let testDay: string;

beforeAll(async () => {
  const c = fresh();
  const { data } = await c.rpc("get_shop_config", { p_slug: SLUG });
  shop = data.shop;
  mauri = data.barbers.find((b: { name: string }) => b.name === "Mauri").id;
  alvaro = data.barbers.find((b: { name: string }) => b.name === "Álvaro").id;
  // um dia útil 20–26 dias à frente, com o número do run espalhando os testes
  const d = new Date(Date.now() + (20 + (run % 6)) * 86400000);
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  testDay = d.toISOString().slice(0, 10);
});

const slotIso = (hhmm: string) => new Date(`${testDay}T${hhmm}:00-03:00`).toISOString();

describe("RLS de fora (sem login)", () => {
  it("não lê agendamentos, clientes nem aparelhos", async () => {
    const c = fresh();
    for (const t of ["appointments", "clients", "client_devices", "shop_members"] as const) {
      const { data } = await c.from(t).select("*").limit(5);
      expect(data ?? []).toEqual([]);
    }
  });
  it("nenhuma tabela aceita escrita direta", async () => {
    const c = fresh();
    const ins = await c.from("barbershops").insert({ slug: "x", name: "x", whatsapp: "x" });
    expect(ins.error).not.toBeNull();
    const up = await c.from("services").update({ price_cents: 1 }).eq("code", "corte").select();
    expect(up.error !== null || (up.data ?? []).length === 0).toBe(true);
  });
  it("catálogo e disponibilidade são públicos e sem dados pessoais", async () => {
    const c = fresh();
    const { data, error } = await c.rpc("get_available_slots", { p_slug: SLUG, p_barber_id: null, p_service_code: "corte", p_date: testDay });
    expect(error).toBeNull();
    expect(Object.keys(data[0] ?? { slot_start: 1, slot_label: 1, barber_ids: 1 }).sort()).toEqual(["barber_ids", "slot_label", "slot_start"]);
  });
});

describe("sessão anônima", () => {
  it("não executa RPC de painel (403)", async () => {
    const c = fresh();
    await c.auth.signInAnonymously();
    const r = await c.rpc("admin_today", { p_slug: SLUG });
    expect(r.error?.message).toBe("forbidden");
    expect(r.status).toBe(403);
  });
  it("não entra no canal privado do painel", async () => {
    const c = fresh();
    await c.auth.signInAnonymously();
    await c.realtime.setAuth();
    const status = await new Promise<string>((resolve) => {
      c.channel(`shop:${shop.id}:agenda`, { config: { private: true } }).subscribe((s) => {
        if (s !== "SUBSCRIBED" && s !== "CHANNEL_ERROR" && s !== "TIMED_OUT") return;
        resolve(s);
      });
      setTimeout(() => resolve("TIMEOUT"), 15000);
    });
    expect(status).not.toBe("SUBSCRIBED");
    await c.removeAllChannels();
  });
});

describe("concorrência", () => {
  it("20 sessões disputando o mesmo horário do Mauri → exatamente 1 sucesso", async () => {
    const clients = await Promise.all(Array.from({ length: 20 }, (_, i) => anonClient(100 + i)));
    const results = await Promise.all(
      clients.map((c) => c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: mauri, p_service_code: "corte", p_slot_start: slotIso("11:00") })),
    );
    const ok = results.filter((r) => !r.error);
    const conflicts = results.filter((r) => r.error?.message === "slot_unavailable");
    expect(ok).toHaveLength(1);
    expect(conflicts).toHaveLength(19);
  }, 120000);

  it('"tanto faz" com o Mauri ocupado cai no Álvaro', async () => {
    const c = await anonClient(200);
    const r = await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: null, p_service_code: "corte_barba", p_slot_start: slotIso("11:00") });
    expect(r.error).toBeNull();
    expect(r.data.barber_id).toBe(alvaro);
    expect(r.data.price_cents).toBe(7000);
  });

  it("limite de 2 agendamentos ativos", async () => {
    const c = await anonClient(201);
    expect((await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: mauri, p_service_code: "corte", p_slot_start: slotIso("13:00") })).error).toBeNull();
    expect((await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: mauri, p_service_code: "corte", p_slot_start: slotIso("14:00") })).error).toBeNull();
    const third = await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: mauri, p_service_code: "corte", p_slot_start: slotIso("15:00") });
    expect(third.error?.message).toBe("max_bookings");
  });
});

describe("tempo real", () => {
  it("visitante não consegue mandar mensagem falsa no canal de horários", async () => {
    const attacker = fresh();
    const victim = fresh();
    await attacker.realtime.setAuth();
    await victim.realtime.setAuth();
    let fake = false;
    const ready = (c: SupabaseClient, onMsg?: () => void) =>
      new Promise<ReturnType<SupabaseClient["channel"]>>((resolve) => {
        const ch = c.channel(`slots:${shop.id}`, { config: { private: true, broadcast: { self: false } } });
        if (onMsg) ch.on("broadcast", { event: "slots_changed" }, onMsg);
        ch.subscribe((s) => s === "SUBSCRIBED" && resolve(ch));
      });
    await ready(victim, () => (fake = true));
    const ch = await ready(attacker);
    await ch.send({ type: "broadcast", event: "slots_changed", payload: { barber_id: "x", date: "2000-01-01" } });
    await new Promise((r) => setTimeout(r, 3000));
    expect(fake).toBe(false);
    await attacker.removeAllChannels();
    await victim.removeAllChannels();
  }, 30000);

  it("agendar dispara slots_changed no canal público", async () => {
    const listener = fresh();
    await listener.realtime.setAuth();
    const got = new Promise<unknown>((resolve) => {
      listener
        .channel(`slots:${shop.id}`, { config: { private: true } })
        .on("broadcast", { event: "slots_changed" }, ({ payload }) => resolve(payload))
        .subscribe(async (s) => {
          if (s === "SUBSCRIBED") {
            const c = await anonClient(300);
            await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: alvaro, p_service_code: "corte", p_slot_start: slotIso("16:00") });
          }
        });
      setTimeout(() => resolve(null), 20000);
    });
    const payload = (await got) as { barber_id: string; date: string } | null;
    expect(payload?.barber_id).toBe(alvaro);
    expect(payload?.date).toBe(testDay);
    await listener.removeAllChannels();
  }, 30000);
});

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;

describe.skipIf(!ADMIN_EMAIL || !ADMIN_PASSWORD)("painel", () => {
  it("membro entra no canal privado e recebe agenda_changed", async () => {
    const admin = fresh();
    const { error } = await admin.auth.signInWithPassword({ email: ADMIN_EMAIL!, password: ADMIN_PASSWORD! });
    expect(error).toBeNull();
    await admin.realtime.setAuth();
    const got = new Promise<unknown>((resolve) => {
      admin
        .channel(`shop:${shop.id}:agenda`, { config: { private: true } })
        .on("broadcast", { event: "agenda_changed" }, ({ payload }) => resolve(payload))
        .subscribe(async (s) => {
          if (s === "SUBSCRIBED") {
            const c = await anonClient(400);
            await c.rpc("book_appointment", { p_slug: SLUG, p_barber_id: mauri, p_service_code: "corte", p_slot_start: slotIso("17:00") });
          }
        });
      setTimeout(() => resolve(null), 20000);
    });
    const payload = (await got) as { op: string } | null;
    expect(payload?.op).toBe("INSERT");
    expect(Object.keys(payload ?? {})).not.toContain("client_id");
    await admin.removeAllChannels();
  }, 30000);
});
