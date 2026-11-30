// Gerado pelo MCP do Supabase (generate_typescript_types) — projeto estudio-e-prod.
// Rode o generate de novo depois de cada migration. Único ajuste manual: parâmetros
// que aceitam null (p_barber_id, p_date, p_slot_start, p_note, p_reason) marcados como "| null".
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Rel = { foreignKeyName: string; columns: string[]; isOneToOne: boolean; referencedRelation: string; referencedColumns: string[] };

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" };
  public: {
    Tables: {
      appointments: {
        Row: {
          barber_id: string; barbershop_id: string; cancel_reason: string | null; cancelled_at: string | null;
          client_id: string | null; created_at: string; created_by: string; ends_at: string; id: string;
          kind: Database["public"]["Enums"]["appointment_kind"]; note: string | null; price_cents: number | null;
          reminder_sent_at: string | null; service_id: string | null; starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"]; updated_at: string;
        };
        Insert: {
          barber_id: string; barbershop_id: string; cancel_reason?: string | null; cancelled_at?: string | null;
          client_id?: string | null; created_at?: string; created_by: string; ends_at: string; id?: string;
          kind?: Database["public"]["Enums"]["appointment_kind"]; note?: string | null; price_cents?: number | null;
          reminder_sent_at?: string | null; service_id?: string | null; starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"]; updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["appointments"]["Insert"]>;
        Relationships: Rel[];
      };
      barbers: {
        Row: { active: boolean; barbershop_id: string; color: string | null; display_order: number; id: string; name: string; photo_url: string | null };
        Insert: { active?: boolean; barbershop_id: string; color?: string | null; display_order?: number; id?: string; name: string; photo_url?: string | null };
        Update: Partial<Database["public"]["Tables"]["barbers"]["Insert"]>;
        Relationships: Rel[];
      };
      barbershops: {
        Row: {
          address_line: string | null; booking_window_days: number; cancel_min_hours: number; created_at: string; id: string;
          instagram_url: string | null; lapsed_client_days: number; logo_url: string | null; maps_query: string | null;
          max_active_bookings: number; min_lead_minutes: number; name: string; slot_minutes: number; slug: string;
          timezone: string; whatsapp: string;
        };
        Insert: {
          address_line?: string | null; booking_window_days?: number; cancel_min_hours?: number; created_at?: string; id?: string;
          instagram_url?: string | null; lapsed_client_days?: number; logo_url?: string | null; maps_query?: string | null;
          max_active_bookings?: number; min_lead_minutes?: number; name: string; slot_minutes?: number; slug: string;
          timezone?: string; whatsapp: string;
        };
        Update: Partial<Database["public"]["Tables"]["barbershops"]["Insert"]>;
        Relationships: [];
      };
      client_devices: {
        Row: { client_id: string; last_seen_at: string; linked_at: string; user_id: string };
        Insert: { client_id: string; last_seen_at?: string; linked_at?: string; user_id: string };
        Update: Partial<Database["public"]["Tables"]["client_devices"]["Insert"]>;
        Relationships: Rel[];
      };
      clients: {
        Row: { barbershop_id: string; created_at: string; created_by: string; id: string; name: string; phone: string; updated_at: string; whatsapp_consent_at: string | null };
        Insert: { barbershop_id: string; created_at?: string; created_by?: string; id?: string; name: string; phone: string; updated_at?: string; whatsapp_consent_at?: string | null };
        Update: Partial<Database["public"]["Tables"]["clients"]["Insert"]>;
        Relationships: Rel[];
      };
      services: {
        Row: {
          active: boolean; barbershop_id: string; code: string; display_order: number; duration_minutes: number; id: string;
          includes_beard: boolean; includes_cut: boolean; includes_eyebrow: boolean; name: string; price_cents: number; short_name: string;
        };
        Insert: {
          active?: boolean; barbershop_id: string; code: string; display_order?: number; duration_minutes?: number; id?: string;
          includes_beard: boolean; includes_cut: boolean; includes_eyebrow: boolean; name: string; price_cents: number; short_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["services"]["Insert"]>;
        Relationships: Rel[];
      };
      shop_members: {
        Row: { barbershop_id: string; created_at: string; role: string; user_id: string };
        Insert: { barbershop_id: string; created_at?: string; role?: string; user_id: string };
        Update: Partial<Database["public"]["Tables"]["shop_members"]["Insert"]>;
        Relationships: Rel[];
      };
      working_hours: {
        Row: { barber_id: string; end_time: string; id: string; start_time: string; weekday: number };
        Insert: { barber_id: string; end_time: string; id?: string; start_time: string; weekday: number };
        Update: Partial<Database["public"]["Tables"]["working_hours"]["Insert"]>;
        Relationships: Rel[];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      admin_anonymize_client: { Args: { p_client_id: string }; Returns: Json };
      admin_cancel_appointment: { Args: { p_id: string; p_reason: string | null }; Returns: Json };
      admin_create_appointment: {
        Args: { p_barber_id: string; p_name: string; p_phone: string; p_service_code: string; p_slot_start: string; p_slug: string };
        Returns: Json;
      };
      admin_create_block: {
        Args: { p_all_day: boolean; p_barber_id: string | null; p_date: string | null; p_note: string | null; p_slot_start: string | null; p_slug: string };
        Returns: Json;
      };
      admin_delete_block: { Args: { p_id: string }; Returns: Json };
      admin_get_agenda: { Args: { p_barber_id: string | null; p_from: string; p_slug: string; p_to: string }; Returns: Json };
      admin_get_client: { Args: { p_client_id: string }; Returns: Json };
      admin_mark_no_show: { Args: { p_id: string }; Returns: Json };
      admin_mark_reminder_sent: { Args: { p_id: string }; Returns: Json };
      admin_metrics: { Args: { p_barber_id: string | null; p_from: string; p_slug: string; p_to: string }; Returns: Json };
      admin_reset_client_pin: { Args: { p_client_id: string }; Returns: Json };
      admin_search_clients: { Args: { p_filter: string; p_query: string; p_slug: string }; Returns: Json };
      admin_today: { Args: { p_slug: string }; Returns: Json };
      admin_update_client_name: { Args: { p_client_id: string; p_name: string }; Returns: Json };
      am_i_member: { Args: { p_slug: string }; Returns: boolean };
      book_appointment: { Args: { p_barber_id: string | null; p_service_code: string; p_slot_start: string; p_slug: string }; Returns: Json };
      cancel_my_appointment: { Args: { p_id: string }; Returns: Json };
      client_check_phone: { Args: { p_phone: string; p_slug: string }; Returns: Json };
      client_login: { Args: { p_phone: string; p_pin: string; p_slug: string }; Returns: Json };
      client_logout: { Args: never; Returns: undefined };
      client_register: { Args: { p_code?: string | null; p_consent: boolean; p_name: string; p_phone: string; p_pin: string; p_slug: string }; Returns: Json };
      get_available_days: {
        Args: { p_barber_id: string | null; p_from: string; p_service_code: string; p_slug: string; p_to: string };
        Returns: { day: string; has_slots: boolean }[];
      };
      get_available_slots: {
        Args: { p_barber_id: string | null; p_date: string; p_service_code: string; p_slug: string };
        Returns: { barber_ids: string[]; slot_label: string; slot_start: string }[];
      };
      get_my_profile: { Args: { p_slug: string }; Returns: Json };
      get_shop_config: { Args: { p_slug: string }; Returns: Json };
    };
    Enums: {
      appointment_kind: "booking" | "block";
      appointment_status: "confirmed" | "no_show" | "cancelled_by_client" | "cancelled_by_shop";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
