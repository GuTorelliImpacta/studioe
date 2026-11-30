-- 2. Tabelas
create table public.barbershops (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  whatsapp text not null,
  address_line text,
  maps_query text,
  instagram_url text,
  timezone text not null default 'America/Sao_Paulo',
  slot_minutes int not null default 60,
  min_lead_minutes int not null default 30,
  cancel_min_hours int not null default 3,
  booking_window_days int not null default 30,
  max_active_bookings int not null default 2,
  lapsed_client_days int not null default 45,
  logo_url text,
  created_at timestamptz not null default now()
);

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null,
  photo_url text,
  color text,
  active boolean not null default true,
  display_order int not null default 0,
  unique (barbershop_id, name)
);
create index barbers_shop on public.barbers (barbershop_id);

create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  unique (barber_id, weekday)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  code text not null,
  name text not null,
  short_name text not null,
  price_cents int not null check (price_cents >= 0),
  duration_minutes int not null default 60,
  includes_cut boolean not null,
  includes_beard boolean not null,
  includes_eyebrow boolean not null,
  active boolean not null default true,
  display_order int not null default 0,
  unique (barbershop_id, code)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  phone text not null,
  name text not null check (char_length(name) between 1 and 40),
  whatsapp_consent_at timestamptz,
  created_by text not null default 'client' check (created_by in ('client', 'shop')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, phone)
);
create index clients_name_trgm on public.clients using gin (name extensions.gin_trgm_ops);

create table private.client_secrets (
  client_id uuid primary key references public.clients(id) on delete cascade,
  pin_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  lockouts int not null default 0,
  last_lockout_at timestamptz
);

create table public.client_devices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  linked_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index client_devices_client on public.client_devices (client_id);

create table public.shop_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (user_id, barbershop_id)
);
create index shop_members_shop on public.shop_members (barbershop_id);

create type public.appointment_kind as enum ('booking', 'block');
create type public.appointment_status as enum ('confirmed', 'no_show', 'cancelled_by_client', 'cancelled_by_shop');

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id),
  kind public.appointment_kind not null default 'booking',
  client_id uuid references public.clients(id),
  service_id uuid references public.services(id),
  price_cents int,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'confirmed',
  note text,
  created_by text not null check (created_by in ('client', 'shop')),
  reminder_sent_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (kind = 'block' or (client_id is not null and service_id is not null and price_cents is not null)),
  constraint appointments_no_overlap exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('confirmed', 'no_show'))
);
create index appointments_shop_start on public.appointments (barbershop_id, starts_at);
create index appointments_client_start on public.appointments (client_id, starts_at desc);
create index appointments_service on public.appointments (service_id);

create table private.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);

-- updated_at automático
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger clients_touch before update on public.clients
for each row execute function private.touch_updated_at();
create trigger appointments_touch before update on public.appointments
for each row execute function private.touch_updated_at();
