-- 5. RPCs públicas (anon e authenticated)

create or replace function public.get_shop_config(p_slug text)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'shop', json_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'whatsapp', s.whatsapp,
      'address_line', s.address_line, 'maps_query', s.maps_query,
      'instagram_url', s.instagram_url, 'timezone', s.timezone,
      'slot_minutes', s.slot_minutes, 'min_lead_minutes', s.min_lead_minutes,
      'cancel_min_hours', s.cancel_min_hours, 'booking_window_days', s.booking_window_days,
      'max_active_bookings', s.max_active_bookings, 'lapsed_client_days', s.lapsed_client_days,
      'logo_url', s.logo_url),
    'barbers', coalesce((
      select json_agg(json_build_object(
        'id', b.id, 'name', b.name, 'photo_url', b.photo_url, 'color', b.color,
        'display_order', b.display_order) order by b.display_order)
      from public.barbers b where b.barbershop_id = s.id and b.active), '[]'::json),
    'services', coalesce((
      select json_agg(json_build_object(
        'id', v.id, 'code', v.code, 'name', v.name, 'short_name', v.short_name,
        'price_cents', v.price_cents, 'duration_minutes', v.duration_minutes,
        'includes_cut', v.includes_cut, 'includes_beard', v.includes_beard,
        'includes_eyebrow', v.includes_eyebrow) order by v.display_order)
      from public.services v where v.barbershop_id = s.id and v.active), '[]'::json),
    'working_hours', coalesce((
      select json_agg(json_build_object(
        'barber_id', w.barber_id, 'weekday', w.weekday,
        'start_time', to_char(w.start_time, 'HH24:MI'), 'end_time', to_char(w.end_time, 'HH24:MI'))
        order by w.weekday)
      from public.working_hours w join public.barbers b on b.id = w.barber_id
      where b.barbershop_id = s.id and b.active), '[]'::json)
  )
  from public.barbershops s where s.slug = p_slug;
$$;

create or replace function public.get_available_slots(
  p_slug text, p_barber_id uuid, p_service_code text, p_date date)
returns table (slot_start timestamptz, slot_label text, barber_ids uuid[])
language sql stable security definer set search_path = '' as $$
  with shop as (
    select * from public.barbershops where slug = p_slug
  ), svc as (
    select s.duration_minutes from public.services s, shop
    where s.barbershop_id = shop.id and s.code = p_service_code and s.active
  ), cand as (
    select b.id as barber_id, b.display_order, gs as slot_start,
           gs + make_interval(mins => svc.duration_minutes) as slot_end
    from shop
    cross join svc
    join public.barbers b on b.barbershop_id = shop.id and b.active
                         and (p_barber_id is null or b.id = p_barber_id)
    join public.working_hours wh on wh.barber_id = b.id
                                and wh.weekday = extract(dow from p_date)
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone shop.timezone,
      ((p_date + wh.end_time) at time zone shop.timezone) - make_interval(mins => svc.duration_minutes),
      make_interval(mins => shop.slot_minutes)) as gs
    where gs >= now() + make_interval(mins => shop.min_lead_minutes)
      and p_date <= (now() at time zone shop.timezone)::date + shop.booking_window_days
  )
  select c.slot_start,
         to_char(c.slot_start at time zone (select timezone from shop), 'HH24:MI'),
         array_agg(c.barber_id order by c.display_order)
  from cand c
  where not exists (
    select 1 from public.appointments a
    where a.barber_id = c.barber_id
      and a.status in ('confirmed', 'no_show')
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(c.slot_start, c.slot_end, '[)'))
  group by c.slot_start
  order by c.slot_start;
$$;

create or replace function public.get_available_days(
  p_slug text, p_barber_id uuid, p_service_code text, p_from date, p_to date)
returns table (day date, has_slots boolean)
language sql stable security definer set search_path = '' as $$
  select d::date,
         exists (select 1 from public.get_available_slots(p_slug, p_barber_id, p_service_code, d::date))
  from generate_series(p_from, least(p_to, p_from + 30), interval '1 day') as d
  order by 1;
$$;

revoke execute on function public.get_shop_config(text) from public, anon, authenticated;
revoke execute on function public.get_available_slots(text, uuid, text, date) from public, anon, authenticated;
revoke execute on function public.get_available_days(text, uuid, text, date, date) from public, anon, authenticated;
grant execute on function public.get_shop_config(text) to anon, authenticated;
grant execute on function public.get_available_slots(text, uuid, text, date) to anon, authenticated;
grant execute on function public.get_available_days(text, uuid, text, date, date) to anon, authenticated;
