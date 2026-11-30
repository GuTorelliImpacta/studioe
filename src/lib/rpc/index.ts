import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { toDomainError } from "./errors";
import * as s from "./schemas";

type Supa = SupabaseClient<Database>;
type Fn = keyof Database["public"]["Functions"];
type Args<F extends Fn> = Database["public"]["Functions"][F]["Args"];

async function call<F extends Fn, T>(supabase: Supa, fn: F, args: Args<F>, schema: z.ZodType<T>): Promise<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)(fn, args);
  if (error) throw toDomainError(error);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error(`[rpc] resposta inesperada de ${fn}`, parsed.error);
    throw toDomainError(new Error("bad_response"));
  }
  return parsed.data;
}

/* ---------- Públicas ---------- */
export const getAvailableDays = (sb: Supa, a: { slug: string; barberId: string | null; service: string; from: string; to: string }) =>
  call(sb, "get_available_days", { p_slug: a.slug, p_barber_id: a.barberId, p_service_code: a.service, p_from: a.from, p_to: a.to }, s.daySchema.array());

export const getAvailableSlots = (sb: Supa, a: { slug: string; barberId: string | null; service: string; date: string }) =>
  call(sb, "get_available_slots", { p_slug: a.slug, p_barber_id: a.barberId, p_service_code: a.service, p_date: a.date }, s.slotSchema.array());

/* ---------- Cliente ---------- */
export const checkPhone = (sb: Supa, slug: string, phone: string) =>
  call(sb, "client_check_phone", { p_slug: slug, p_phone: phone }, s.checkPhoneSchema);

export const registerClient = (sb: Supa, a: { slug: string; phone: string; name: string; pin: string; consent: boolean; code?: string | null }) =>
  call(sb, "client_register", { p_slug: a.slug, p_phone: a.phone, p_name: a.name, p_pin: a.pin, p_consent: a.consent, p_code: a.code ?? null }, s.registerSchema);

export const loginClient = (sb: Supa, a: { slug: string; phone: string; pin: string }) =>
  call(sb, "client_login", { p_slug: a.slug, p_phone: a.phone, p_pin: a.pin }, s.loginSchema);

export async function logoutClient(sb: Supa) {
  const { error } = await sb.rpc("client_logout");
  if (error) throw toDomainError(error);
}

export const getMyProfile = (sb: Supa, slug: string) => call(sb, "get_my_profile", { p_slug: slug }, s.profileSchema);

export const bookAppointment = (sb: Supa, a: { slug: string; barberId: string | null; service: string; slotStart: string }) =>
  call(sb, "book_appointment", { p_slug: a.slug, p_barber_id: a.barberId, p_service_code: a.service, p_slot_start: a.slotStart }, s.bookResultSchema);

export const cancelMyAppointment = (sb: Supa, id: string) => call(sb, "cancel_my_appointment", { p_id: id }, s.cancelResultSchema);

/* ---------- Painel ---------- */
export async function amIMember(sb: Supa, slug: string): Promise<boolean> {
  const { data, error } = await sb.rpc("am_i_member", { p_slug: slug });
  if (error) return false;
  return data === true;
}

export const adminToday = (sb: Supa, slug: string) => call(sb, "admin_today", { p_slug: slug }, s.todaySchema);

export const adminAgenda = (sb: Supa, a: { slug: string; from: string; to: string; barberId: string | null }) =>
  call(sb, "admin_get_agenda", { p_slug: a.slug, p_from: a.from, p_to: a.to, p_barber_id: a.barberId }, s.agendaItemSchema.array());

const anyJson = { safeParse: (d: unknown) => ({ success: true as const, data: d }) } as unknown as z.ZodType<Record<string, unknown>>;

export const adminCreateAppointment = (sb: Supa, a: { slug: string; phone: string; name: string; service: string; barberId: string; slotStart: string }) =>
  call(sb, "admin_create_appointment", { p_slug: a.slug, p_phone: a.phone, p_name: a.name, p_service_code: a.service, p_barber_id: a.barberId, p_slot_start: a.slotStart }, s.createAppointmentSchema);

export const adminCancel = (sb: Supa, id: string, reason: string | null) =>
  call(sb, "admin_cancel_appointment", { p_id: id, p_reason: reason }, anyJson);

export const adminNoShow = (sb: Supa, id: string) => call(sb, "admin_mark_no_show", { p_id: id }, anyJson);

export const adminReminderSent = (sb: Supa, id: string) => call(sb, "admin_mark_reminder_sent", { p_id: id }, anyJson);

export const adminCreateBlock = (sb: Supa, a: { slug: string; barberId: string | null; date: string | null; slotStart: string | null; allDay: boolean; note: string | null }) =>
  call(sb, "admin_create_block", { p_slug: a.slug, p_barber_id: a.barberId, p_date: a.date, p_slot_start: a.slotStart, p_all_day: a.allDay, p_note: a.note }, anyJson);

export const adminDeleteBlock = (sb: Supa, id: string) => call(sb, "admin_delete_block", { p_id: id }, anyJson);

export const adminSearchClients = (sb: Supa, a: { slug: string; query: string; filter: "all" | "lapsed" }) =>
  call(sb, "admin_search_clients", { p_slug: a.slug, p_query: a.query, p_filter: a.filter }, s.clientRowSchema.array());

export const adminGetClient = (sb: Supa, id: string) => call(sb, "admin_get_client", { p_client_id: id }, s.clientDetailSchema);

export const adminUpdateClientName = (sb: Supa, id: string, name: string) =>
  call(sb, "admin_update_client_name", { p_client_id: id, p_name: name }, anyJson);

export const adminResetPin = (sb: Supa, id: string) => call(sb, "admin_reset_client_pin", { p_client_id: id }, s.resetPinSchema);

export const adminAnonymize = (sb: Supa, id: string) => call(sb, "admin_anonymize_client", { p_client_id: id }, anyJson);

export const adminMetrics = (sb: Supa, a: { slug: string; barberId: string | null; from: string; to: string }) =>
  call(sb, "admin_metrics", { p_slug: a.slug, p_barber_id: a.barberId, p_from: a.from, p_to: a.to }, s.metricsSchema);
