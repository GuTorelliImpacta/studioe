import { z } from "zod";

export const shopConfigSchema = z.object({
  shop: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
    whatsapp: z.string(),
    address_line: z.string().nullable(),
    maps_query: z.string().nullable(),
    instagram_url: z.string().nullable(),
    timezone: z.string(),
    slot_minutes: z.number(),
    min_lead_minutes: z.number(),
    cancel_min_hours: z.number(),
    booking_window_days: z.number(),
    max_active_bookings: z.number(),
    lapsed_client_days: z.number(),
    logo_url: z.string().nullable(),
  }),
  barbers: z.array(
    z.object({ id: z.string().uuid(), name: z.string(), photo_url: z.string().nullable(), color: z.string().nullable(), display_order: z.number() }),
  ),
  services: z.array(
    z.object({
      id: z.string().uuid(),
      code: z.string(),
      name: z.string(),
      short_name: z.string(),
      price_cents: z.number(),
      duration_minutes: z.number(),
      includes_cut: z.boolean(),
      includes_beard: z.boolean(),
      includes_eyebrow: z.boolean(),
    }),
  ),
  working_hours: z.array(z.object({ barber_id: z.string().uuid(), weekday: z.number(), start_time: z.string(), end_time: z.string() })),
});
export type ShopConfig = z.infer<typeof shopConfigSchema>;
export type Barber = ShopConfig["barbers"][number];
export type Service = ShopConfig["services"][number];

export const slotSchema = z.object({ slot_start: z.string(), slot_label: z.string(), barber_ids: z.array(z.string()) });
export type Slot = z.infer<typeof slotSchema>;
export const daySchema = z.object({ day: z.string(), has_slots: z.boolean() });
export type AvailableDay = z.infer<typeof daySchema>;

export const checkPhoneSchema = z.object({
  status: z.enum(["new", "existing", "needs_pin"]),
  name: z.string().optional(),
});

export const loginSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), client: z.object({ id: z.string(), name: z.string() }) }),
  z.object({ status: z.literal("wrong_pin"), attempts_left: z.number() }),
  z.object({ status: z.literal("locked"), locked_until: z.string() }),
  z.object({ status: z.literal("needs_pin"), name: z.string().optional() }),
  z.object({ status: z.literal("rate_limited") }),
]);
export type LoginResult = z.infer<typeof loginSchema>;

export const registerSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), client: z.object({ id: z.string(), name: z.string() }) }),
  z.object({ status: z.literal("wrong_code"), attempts_left: z.number() }),
  z.object({ status: z.literal("code_expired") }),
  z.object({ status: z.literal("code_locked") }),
  z.object({ status: z.literal("rate_limited") }),
]);
export type RegisterResult = z.infer<typeof registerSchema>;

export const resetPinSchema = z.object({ status: z.literal("reset"), code: z.string().regex(/^\d{6}$/), expires_at: z.string() });
export const createAppointmentSchema = z.object({
  id: z.string(),
  client_id: z.string(),
  client_name: z.string(),
  client_phone: z.string(),
  activation_code: z.string().nullable(),
});

const upcomingSchema = z.object({
  id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.string(),
  barber_id: z.string(),
  barber_name: z.string(),
  service_code: z.string(),
  service_name: z.string(),
  price_cents: z.number(),
  can_cancel: z.boolean(),
});
export type UpcomingBooking = z.infer<typeof upcomingSchema>;

export const profileSchema = z.object({
  client: z.object({ id: z.string(), name: z.string(), phone: z.string() }).nullable(),
  last_barber_id: z.string().nullable().optional(),
  upcoming: z.array(upcomingSchema).optional().default([]),
  history: z
    .array(
      z.object({
        id: z.string(),
        starts_at: z.string(),
        status: z.string(),
        barber_name: z.string(),
        service_name: z.string(),
        price_cents: z.number(),
      }),
    )
    .optional()
    .default([]),
});
export type Profile = z.infer<typeof profileSchema>;

export const bookResultSchema = z.object({
  id: z.string(),
  barber_id: z.string(),
  starts_at: z.string(),
  service_code: z.string(),
  price_cents: z.number(),
});
export type BookResult = z.infer<typeof bookResultSchema>;

export const cancelResultSchema = z.object({ status: z.enum(["cancelled", "too_late"]) });

/* ---------- Painel ---------- */
export const todaySchema = z.object({
  date: z.string(),
  total: z.number(),
  done: z.number(),
  revenue_forecast_cents: z.number(),
  next: z
    .object({
      id: z.string(),
      starts_at: z.string(),
      client_name: z.string(),
      client_phone: z.string(),
      barber_id: z.string(),
      barber_name: z.string(),
      reminder_sent_at: z.string().nullable(),
      service_short_name: z.string(),
    })
    .nullable(),
});
export type Today = z.infer<typeof todaySchema>;

export const agendaItemSchema = z.object({
  id: z.string(),
  kind: z.enum(["booking", "block"]),
  status: z.enum(["confirmed", "no_show", "cancelled_by_client", "cancelled_by_shop"]),
  barber_id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  note: z.string().nullable(),
  price_cents: z.number().nullable(),
  reminder_sent_at: z.string().nullable(),
  created_by: z.string(),
  client: z.object({ id: z.string(), name: z.string(), phone: z.string() }).nullable(),
  service: z.object({ code: z.string(), name: z.string(), short_name: z.string() }).nullable(),
  visit_number: z.number().nullable(),
});
export type AgendaItem = z.infer<typeof agendaItemSchema>;

export const clientRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  visits: z.number(),
  total_spent_cents: z.number(),
  no_shows: z.number(),
  last_visit_at: z.string().nullable(),
  last_barber_name: z.string().nullable(),
  next_booking_at: z.string().nullable(),
});
export type ClientRow = z.infer<typeof clientRowSchema>;

export const clientDetailSchema = z.object({
  client: z.object({
    client_id: z.string(),
    name: z.string(),
    phone: z.string(),
    created_at: z.string(),
    visits: z.number(),
    total_spent_cents: z.number(),
    no_shows: z.number(),
    last_visit_at: z.string().nullable(),
    last_barber_name: z.string().nullable(),
    next_booking_at: z.string().nullable(),
  }),
  has_pin: z.boolean(),
  activation_valid_until: z.string().nullable(),
  consent_at: z.string().nullable(),
  created_by: z.string(),
  history: z.array(
    z.object({
      id: z.string(),
      starts_at: z.string(),
      status: z.string(),
      barber_name: z.string(),
      service_name: z.string(),
      price_cents: z.number(),
      cancel_reason: z.string().nullable(),
    }),
  ),
});
export type ClientDetail = z.infer<typeof clientDetailSchema>;

const kpiSchema = z.object({
  done: z.number(),
  revenue_cents: z.number(),
  avg_ticket_cents: z.number(),
  occupancy: z.number(),
  upcoming: z.number(),
  no_shows: z.number(),
  no_show_rate: z.number(),
  cancelled_by_client: z.number(),
  cancelled_by_shop: z.number(),
  new_clients: z.number(),
  recurring_clients: z.number(),
  avg_return_days: z.number().nullable(),
});
export type Kpis = z.infer<typeof kpiSchema>;

export const metricsSchema = z.object({
  current: kpiSchema,
  previous: kpiSchema,
  revenue_by_day: z.array(z.object({ day: z.string(), revenue_cents: z.number(), count: z.number() })),
  heatmap: z.array(z.object({ weekday: z.number(), hour: z.number(), count: z.number() })),
  service_mix: z.array(z.object({ code: z.string(), name: z.string(), count: z.number(), revenue_cents: z.number() })),
  by_barber: z.array(z.object({ barber_id: z.string(), name: z.string(), color: z.string().nullable(), count: z.number(), revenue_cents: z.number() })),
  lapsed: z.array(
    z.object({ id: z.string(), name: z.string(), phone: z.string(), last_visit_at: z.string().nullable(), last_barber_name: z.string().nullable() }),
  ),
});
export type Metrics = z.infer<typeof metricsSchema>;
