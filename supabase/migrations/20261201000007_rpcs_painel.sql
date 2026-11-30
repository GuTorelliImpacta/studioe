-- 7. RPCs do painel (authenticated não anônimo + membro da barbearia)

create or replace function public.am_i_member(p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.is_shop_member(s.id) from public.barbershops s where s.slug = p_slug), false);
$$;

-- Nº da visita de um agendamento (1 = primeira vez)
create or replace function private.visit_number(p_client uuid, p_start timestamptz)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.appointments a
  where a.client_id = p_client and a.kind = 'booking'
    and a.status in ('confirmed', 'no_show') and a.starts_at <= p_start;
$$;

create or replace function public.admin_today(p_slug text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_day date := (now() at time zone v_shop.timezone)::date;
  v_from timestamptz := v_day::timestamp at time zone v_shop.timezone;
  v_to timestamptz := (v_day + 1)::timestamp at time zone v_shop.timezone;
begin
  return (
    select json_build_object(
      'date', v_day,
      'total', count(*) filter (where a.status in ('confirmed', 'no_show')),
      'done', count(*) filter (where a.status = 'confirmed' and a.ends_at < now()),
      'revenue_forecast_cents', coalesce(sum(a.price_cents) filter (where a.status = 'confirmed'), 0),
      'next', (
        select json_build_object(
          'id', n.id, 'starts_at', n.starts_at, 'client_name', c.name, 'client_phone', c.phone,
          'barber_id', n.barber_id, 'barber_name', b.name, 'reminder_sent_at', n.reminder_sent_at,
          'service_short_name', s.short_name)
        from public.appointments n
        join public.clients c on c.id = n.client_id
        join public.barbers b on b.id = n.barber_id
        join public.services s on s.id = n.service_id
        where n.barbershop_id = v_shop.id and n.kind = 'booking' and n.status = 'confirmed'
          and n.ends_at > now() and n.starts_at < v_to
        order by n.starts_at limit 1)
    )
    from public.appointments a
    where a.barbershop_id = v_shop.id and a.kind = 'booking'
      and a.starts_at >= v_from and a.starts_at < v_to
  );
end $$;

create or replace function public.admin_get_agenda(p_slug text, p_from date, p_to date, p_barber_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
begin
  if p_to < p_from or p_to - p_from > 42 then
    raise exception using errcode = 'PT422', message = 'invalid_range';
  end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', a.id, 'kind', a.kind, 'status', a.status, 'barber_id', a.barber_id,
      'starts_at', a.starts_at, 'ends_at', a.ends_at, 'note', a.note,
      'price_cents', a.price_cents, 'reminder_sent_at', a.reminder_sent_at,
      'created_by', a.created_by,
      'client', case when c.id is null then null else json_build_object('id', c.id, 'name', c.name, 'phone', c.phone) end,
      'service', case when s.id is null then null else json_build_object('code', s.code, 'name', s.name, 'short_name', s.short_name) end,
      'visit_number', case when a.kind = 'booking' then private.visit_number(a.client_id, a.starts_at) end)
      order by a.starts_at, a.barber_id)
    from public.appointments a
    left join public.clients c on c.id = a.client_id
    left join public.services s on s.id = a.service_id
    where a.barbershop_id = v_shop.id
      and a.status in ('confirmed', 'no_show')
      and (p_barber_id is null or a.barber_id = p_barber_id)
      and a.starts_at < ((p_to + 1)::timestamp at time zone v_shop.timezone)
      and a.ends_at > (p_from::timestamp at time zone v_shop.timezone)
  ), '[]'::json);
end $$;

-- Confere se o intervalo está dentro do expediente e alinhado à grade
create or replace function private.check_in_working_hours(
  p_shop public.barbershops, p_barber uuid, p_start timestamptz, p_end timestamptz)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_local timestamp := p_start at time zone p_shop.timezone;
  v_local_end timestamp := p_end at time zone p_shop.timezone;
  v_wh public.working_hours;
begin
  select * into v_wh from public.working_hours
  where barber_id = p_barber and weekday = extract(dow from v_local);
  if not found
     or v_local::time < v_wh.start_time
     or v_local_end::date <> v_local::date
     or v_local_end::time > v_wh.end_time
     or (extract(epoch from (v_local::time - v_wh.start_time)) / 60)::int % p_shop.slot_minutes <> 0 then
    raise exception using errcode = 'PT422', message = 'outside_working_hours';
  end if;
end $$;

create or replace function public.admin_create_appointment(
  p_slug text, p_phone text, p_name text, p_service_code text, p_barber_id uuid, p_slot_start timestamptz)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_phone text := private.normalize_phone(p_phone);
  v_client public.clients;
  v_service public.services;
  v_end timestamptz;
  v_id uuid;
begin
  if not exists (select 1 from public.barbers where id = p_barber_id and barbershop_id = v_shop.id and active) then
    raise exception using errcode = 'PT422', message = 'invalid_barber';
  end if;
  select * into v_service from public.services
  where barbershop_id = v_shop.id and code = p_service_code and active;
  if not found then raise exception using errcode = 'PT422', message = 'invalid_service'; end if;
  v_end := p_slot_start + make_interval(mins => v_service.duration_minutes);
  perform private.check_in_working_hours(v_shop, p_barber_id, p_slot_start, v_end);

  select * into v_client from public.clients where barbershop_id = v_shop.id and phone = v_phone;
  if not found then
    insert into public.clients (barbershop_id, phone, name, created_by)
    values (v_shop.id, v_phone, private.clean_name(p_name), 'shop')
    returning * into v_client;
    insert into private.client_secrets (client_id, pin_hash) values (v_client.id, null);
  end if;

  begin
    insert into public.appointments
      (barbershop_id, barber_id, kind, client_id, service_id, price_cents, starts_at, ends_at, created_by)
    values
      (v_shop.id, p_barber_id, 'booking', v_client.id, v_service.id, v_service.price_cents,
       p_slot_start, v_end, 'shop')
    returning id into v_id;
  exception when exclusion_violation then
    raise exception using errcode = 'PT409', message = 'slot_unavailable';
  end;

  return json_build_object('id', v_id, 'client_id', v_client.id, 'client_name', v_client.name);
end $$;

create or replace function public.admin_cancel_appointment(p_id uuid, p_reason text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_id for update;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_appt.barbershop_id);
  if v_appt.kind <> 'booking' or v_appt.status <> 'confirmed' then
    raise exception using errcode = 'PT422', message = 'not_cancellable';
  end if;
  update public.appointments
    set status = 'cancelled_by_shop', cancelled_at = now(),
        cancel_reason = nullif(btrim(coalesce(p_reason, '')), '')
  where id = p_id;
  return json_build_object('status', 'cancelled');
end $$;

create or replace function public.admin_mark_no_show(p_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_id for update;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_appt.barbershop_id);
  if v_appt.kind <> 'booking' or v_appt.status <> 'confirmed' then
    raise exception using errcode = 'PT422', message = 'invalid_status';
  end if;
  if v_appt.starts_at > now() then
    raise exception using errcode = 'PT422', message = 'too_early';
  end if;
  update public.appointments set status = 'no_show' where id = p_id;
  return json_build_object('status', 'no_show');
end $$;

create or replace function public.admin_mark_reminder_sent(p_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_appt public.appointments; v_at timestamptz := now();
begin
  select * into v_appt from public.appointments where id = p_id for update;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_appt.barbershop_id);
  update public.appointments set reminder_sent_at = v_at where id = p_id;
  return json_build_object('reminder_sent_at', v_at);
end $$;

create or replace function public.admin_create_block(
  p_slug text, p_barber_id uuid, p_date date, p_slot_start timestamptz, p_all_day boolean, p_note text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_barber record;
  v_start timestamptz;
  v_end timestamptz;
  v_conflicts text[] := '{}';
  v_ids uuid[] := '{}';
  v_id uuid;
  v_ranges jsonb := '[]'::jsonb;
  r jsonb;
begin
  if p_barber_id is not null and not exists (
    select 1 from public.barbers where id = p_barber_id and barbershop_id = v_shop.id) then
    raise exception using errcode = 'PT422', message = 'invalid_barber';
  end if;
  if not coalesce(p_all_day, false) and p_slot_start is null then
    raise exception using errcode = 'PT422', message = 'invalid_block';
  end if;

  for v_barber in
    select b.id, b.name, wh.start_time, wh.end_time
    from public.barbers b
    left join public.working_hours wh on wh.barber_id = b.id
      and wh.weekday = extract(dow from coalesce(p_date, (p_slot_start at time zone v_shop.timezone)::date))
    where b.barbershop_id = v_shop.id and b.active and (p_barber_id is null or b.id = p_barber_id)
  loop
    if coalesce(p_all_day, false) then
      if v_barber.start_time is null then continue; end if;
      v_start := (p_date + v_barber.start_time) at time zone v_shop.timezone;
      v_end := (p_date + v_barber.end_time) at time zone v_shop.timezone;
    else
      v_start := p_slot_start;
      v_end := p_slot_start + make_interval(mins => v_shop.slot_minutes);
      perform private.check_in_working_hours(v_shop, v_barber.id, v_start, v_end);
    end if;

    select v_conflicts || coalesce(array_agg(v_barber.name || ' ' ||
             to_char(a.starts_at at time zone v_shop.timezone, 'HH24:MI') order by a.starts_at), '{}')
      into v_conflicts
    from public.appointments a
    where a.barber_id = v_barber.id and a.kind = 'booking' and a.status in ('confirmed', 'no_show')
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_start, v_end, '[)');

    v_ranges := v_ranges || jsonb_build_object('barber_id', v_barber.id, 'start', v_start, 'end', v_end);
  end loop;

  if array_length(v_conflicts, 1) > 0 then
    raise exception using errcode = 'PT409', message = 'block_conflict',
      detail = array_to_string(v_conflicts, ', ');
  end if;

  for r in select * from jsonb_array_elements(v_ranges) loop
    -- um bloqueio maior engole os bloqueios menores já existentes
    delete from public.appointments a
    where a.barber_id = (r->>'barber_id')::uuid and a.kind = 'block'
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange((r->>'start')::timestamptz, (r->>'end')::timestamptz, '[)');
    insert into public.appointments (barbershop_id, barber_id, kind, starts_at, ends_at, note, created_by)
    values (v_shop.id, (r->>'barber_id')::uuid, 'block', (r->>'start')::timestamptz, (r->>'end')::timestamptz,
            nullif(btrim(coalesce(p_note, '')), ''), 'shop')
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  return json_build_object('ids', to_json(v_ids));
end $$;

create or replace function public.admin_delete_block(p_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_id;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_appt.barbershop_id);
  if v_appt.kind <> 'block' then raise exception using errcode = 'PT422', message = 'not_a_block'; end if;
  delete from public.appointments where id = p_id;
  return json_build_object('status', 'deleted');
end $$;

-- Resumo por cliente (visitas realizadas, gasto, última e próxima visita)
create or replace function private.client_summaries(p_shop uuid)
returns table (
  client_id uuid, name text, phone text, created_at timestamptz,
  visits int, total_spent_cents bigint, no_shows int,
  last_visit_at timestamptz, last_barber_name text, next_booking_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.phone, c.created_at,
         coalesce(st.visits, 0), coalesce(st.spent, 0), coalesce(st.no_shows, 0),
         lv.starts_at, lv.barber_name, nb.starts_at
  from public.clients c
  left join lateral (
    select count(*) filter (where a.status = 'confirmed' and a.ends_at < now())::int as visits,
           sum(a.price_cents) filter (where a.status = 'confirmed' and a.ends_at < now()) as spent,
           count(*) filter (where a.status = 'no_show')::int as no_shows
    from public.appointments a where a.client_id = c.id and a.kind = 'booking') st on true
  left join lateral (
    select a.starts_at, b.name as barber_name from public.appointments a
    join public.barbers b on b.id = a.barber_id
    where a.client_id = c.id and a.kind = 'booking' and a.status = 'confirmed' and a.ends_at < now()
    order by a.starts_at desc limit 1) lv on true
  left join lateral (
    select a.starts_at from public.appointments a
    where a.client_id = c.id and a.kind = 'booking' and a.status = 'confirmed' and a.starts_at > now()
    order by a.starts_at limit 1) nb on true
  where c.barbershop_id = p_shop;
$$;

create or replace function public.admin_search_clients(p_slug text, p_query text, p_filter text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_q text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(coalesce(p_query, ''), '\D', '', 'g');
begin
  return coalesce((
    select json_agg(row_to_json(x)) from (
      select s.client_id as id, s.name, s.phone, s.visits, s.total_spent_cents, s.no_shows,
             s.last_visit_at, s.last_barber_name, s.next_booking_at
      from private.client_summaries(v_shop.id) s
      where s.phone not like 'anon-%'
        and (v_q = ''
             or (char_length(v_digits) >= 3 and s.phone like '%' || v_digits || '%')
             or s.name operator(extensions.%) v_q
             or s.name ilike '%' || v_q || '%')
        and (coalesce(p_filter, 'all') <> 'lapsed'
             or (s.last_visit_at < now() - make_interval(days => v_shop.lapsed_client_days)
                 and s.next_booking_at is null))
      order by
        case when coalesce(p_filter, 'all') = 'lapsed' then s.last_visit_at end desc nulls last,
        case when v_q <> '' then extensions.similarity(s.name, v_q) end desc nulls last,
        coalesce(s.next_booking_at, s.last_visit_at, s.created_at) desc
      limit 100) x
  ), '[]'::json);
end $$;

create or replace function public.admin_get_client(p_client_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_has_pin boolean;
begin
  select * into v_client from public.clients where id = p_client_id;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_client.barbershop_id);
  select (pin_hash is not null) into v_has_pin from private.client_secrets where client_id = v_client.id;
  return json_build_object(
    'client', (select row_to_json(s) from private.client_summaries(v_client.barbershop_id) s
               where s.client_id = v_client.id),
    'has_pin', coalesce(v_has_pin, false),
    'consent_at', v_client.whatsapp_consent_at,
    'created_by', v_client.created_by,
    'history', coalesce((
      select json_agg(json_build_object(
        'id', a.id, 'starts_at', a.starts_at, 'status', a.status, 'barber_name', b.name,
        'service_name', s.name, 'price_cents', a.price_cents, 'cancel_reason', a.cancel_reason)
        order by a.starts_at desc)
      from public.appointments a
      join public.barbers b on b.id = a.barber_id
      join public.services s on s.id = a.service_id
      where a.client_id = v_client.id and a.kind = 'booking'), '[]'::json)
  );
end $$;

create or replace function public.admin_update_client_name(p_client_id uuid, p_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_shop uuid; v_name text := private.clean_name(p_name);
begin
  select barbershop_id into v_shop from public.clients where id = p_client_id;
  perform private.require_member(v_shop);
  update public.clients set name = v_name where id = p_client_id;
  return json_build_object('name', v_name);
end $$;

create or replace function public.admin_reset_client_pin(p_client_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  select barbershop_id into v_shop from public.clients where id = p_client_id;
  perform private.require_member(v_shop);
  insert into private.client_secrets (client_id, pin_hash) values (p_client_id, null)
  on conflict (client_id) do update
    set pin_hash = null, failed_attempts = 0, locked_until = null, lockouts = 0, last_lockout_at = null;
  delete from public.client_devices where client_id = p_client_id;
  return json_build_object('status', 'reset');
end $$;

create or replace function public.admin_anonymize_client(p_client_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  select barbershop_id into v_shop from public.clients where id = p_client_id;
  perform private.require_member(v_shop);
  update public.clients
    set name = 'Cliente removido', phone = 'anon-' || id::text, whatsapp_consent_at = null
  where id = p_client_id;
  delete from private.client_secrets where client_id = p_client_id;
  delete from public.client_devices where client_id = p_client_id;
  return json_build_object('status', 'anonymized');
end $$;

-- KPIs de um período [p_from, p_to)
create or replace function private.metrics_kpis(
  p_shop public.barbershops, p_barber uuid, p_from timestamptz, p_to timestamptz)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_done int; v_revenue bigint; v_upcoming int; v_no_show int;
  v_cancel_client int; v_cancel_shop int; v_booked_min numeric;
  v_work_min numeric; v_block_min numeric; v_new int; v_recurring int; v_return numeric;
begin
  select
    count(*) filter (where a.status = 'confirmed' and a.ends_at < now()),
    coalesce(sum(a.price_cents) filter (where a.status = 'confirmed' and a.ends_at < now()), 0),
    count(*) filter (where a.status = 'confirmed' and a.starts_at > now()),
    count(*) filter (where a.status = 'no_show'),
    count(*) filter (where a.status = 'cancelled_by_client'),
    count(*) filter (where a.status = 'cancelled_by_shop'),
    coalesce(sum(extract(epoch from a.ends_at - a.starts_at) / 60) filter (where a.status in ('confirmed', 'no_show')), 0)
  into v_done, v_revenue, v_upcoming, v_no_show, v_cancel_client, v_cancel_shop, v_booked_min
  from public.appointments a
  where a.barbershop_id = p_shop.id and a.kind = 'booking'
    and (p_barber is null or a.barber_id = p_barber)
    and a.starts_at >= p_from and a.starts_at < p_to;

  select coalesce(sum(extract(epoch from wh.end_time - wh.start_time) / 60), 0) into v_work_min
  from generate_series((p_from at time zone p_shop.timezone)::date,
                       ((p_to at time zone p_shop.timezone) - interval '1 second')::date,
                       interval '1 day') d
  join public.working_hours wh on wh.weekday = extract(dow from d)
  join public.barbers b on b.id = wh.barber_id and b.barbershop_id = p_shop.id and b.active
  where p_barber is null or b.id = p_barber;

  select coalesce(sum(extract(epoch from least(a.ends_at, p_to) - greatest(a.starts_at, p_from)) / 60), 0)
  into v_block_min
  from public.appointments a
  where a.barbershop_id = p_shop.id and a.kind = 'block' and a.status = 'confirmed'
    and (p_barber is null or a.barber_id = p_barber)
    and a.starts_at < p_to and a.ends_at > p_from;

  with realized as (
    select a.client_id, a.barber_id, a.starts_at,
           row_number() over (partition by a.client_id order by a.starts_at) as n,
           lag(a.starts_at) over (partition by a.client_id order by a.starts_at) as prev
    from public.appointments a
    where a.barbershop_id = p_shop.id and a.kind = 'booking' and a.status = 'confirmed'
      and a.ends_at < now() and a.starts_at < p_to
  ), in_period as (
    select * from realized r
    where r.starts_at >= p_from and (p_barber is null or r.barber_id = p_barber)
  ), per_client as (
    select client_id, bool_or(n = 1) as is_new from in_period group by client_id
  )
  select (select count(*) from per_client where is_new),
         (select count(*) from per_client where not is_new),
         (select avg(extract(epoch from starts_at - prev) / 86400) from in_period where prev is not null)
  into v_new, v_recurring, v_return;

  return json_build_object(
    'done', v_done,
    'revenue_cents', v_revenue,
    'avg_ticket_cents', case when v_done > 0 then round(v_revenue::numeric / v_done) else 0 end,
    'occupancy', case when v_work_min - v_block_min > 0
                      then round(v_booked_min / (v_work_min - v_block_min), 4) else 0 end,
    'upcoming', v_upcoming,
    'no_shows', v_no_show,
    'no_show_rate', case when v_done + v_no_show > 0 then round(v_no_show::numeric / (v_done + v_no_show), 4) else 0 end,
    'cancelled_by_client', v_cancel_client,
    'cancelled_by_shop', v_cancel_shop,
    'new_clients', coalesce(v_new, 0),
    'recurring_clients', greatest(coalesce(v_recurring, 0), 0),
    'avg_return_days', case when v_return is null then null else round(v_return, 1) end
  );
end $$;

create or replace function public.admin_metrics(p_slug text, p_barber_id uuid, p_from date, p_to date)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_from timestamptz;
  v_to timestamptz;
  v_days int;
  v_prev_from timestamptz;
begin
  if p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = 'PT422', message = 'invalid_range';
  end if;
  v_from := p_from::timestamp at time zone v_shop.timezone;
  v_to := (p_to + 1)::timestamp at time zone v_shop.timezone;
  v_days := p_to - p_from + 1;
  v_prev_from := (p_from - v_days)::timestamp at time zone v_shop.timezone;

  return json_build_object(
    'current', private.metrics_kpis(v_shop, p_barber_id, v_from, v_to),
    'previous', private.metrics_kpis(v_shop, p_barber_id, v_prev_from, v_from),
    'revenue_by_day', coalesce((
      select json_agg(json_build_object('day', d::date, 'revenue_cents', coalesce(x.rev, 0), 'count', coalesce(x.cnt, 0)) order by d)
      from generate_series(p_from, p_to, interval '1 day') d
      left join (
        select (a.starts_at at time zone v_shop.timezone)::date as day,
               sum(a.price_cents) as rev, count(*) as cnt
        from public.appointments a
        where a.barbershop_id = v_shop.id and a.kind = 'booking' and a.status = 'confirmed'
          and a.ends_at < now() and a.starts_at >= v_from and a.starts_at < v_to
          and (p_barber_id is null or a.barber_id = p_barber_id)
        group by 1) x on x.day = d::date), '[]'::json),
    'heatmap', coalesce((
      select json_agg(json_build_object('weekday', h.dow, 'hour', h.hr, 'count', h.cnt))
      from (
        select extract(dow from a.starts_at at time zone v_shop.timezone)::int as dow,
               extract(hour from a.starts_at at time zone v_shop.timezone)::int as hr,
               count(*) as cnt
        from public.appointments a
        where a.barbershop_id = v_shop.id and a.kind = 'booking' and a.status in ('confirmed', 'no_show')
          and a.starts_at >= v_from and a.starts_at < v_to
          and (p_barber_id is null or a.barber_id = p_barber_id)
        group by 1, 2) h), '[]'::json),
    'service_mix', coalesce((
      select json_agg(json_build_object('code', m.code, 'name', m.name, 'count', m.cnt, 'revenue_cents', m.rev) order by m.cnt desc)
      from (
        select s.code, s.name, count(*) as cnt, sum(a.price_cents) as rev
        from public.appointments a join public.services s on s.id = a.service_id
        where a.barbershop_id = v_shop.id and a.kind = 'booking' and a.status = 'confirmed'
          and a.ends_at < now() and a.starts_at >= v_from and a.starts_at < v_to
          and (p_barber_id is null or a.barber_id = p_barber_id)
        group by s.code, s.name) m), '[]'::json),
    'by_barber', coalesce((
      select json_agg(json_build_object('barber_id', b.id, 'name', b.name, 'color', b.color,
                                        'count', coalesce(x.cnt, 0), 'revenue_cents', coalesce(x.rev, 0))
                      order by b.display_order)
      from public.barbers b
      left join (
        select a.barber_id, count(*) as cnt, sum(a.price_cents) as rev
        from public.appointments a
        where a.barbershop_id = v_shop.id and a.kind = 'booking' and a.status = 'confirmed'
          and a.ends_at < now() and a.starts_at >= v_from and a.starts_at < v_to
        group by a.barber_id) x on x.barber_id = b.id
      where b.barbershop_id = v_shop.id and b.active), '[]'::json),
    'lapsed', coalesce((
      select json_agg(row_to_json(l)) from (
        select s.client_id as id, s.name, s.phone, s.last_visit_at, s.last_barber_name
        from private.client_summaries(v_shop.id) s
        where s.last_visit_at < now() - make_interval(days => v_shop.lapsed_client_days)
          and s.next_booking_at is null and s.phone not like 'anon-%'
        order by s.last_visit_at desc limit 10) l), '[]'::json)
  );
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.am_i_member(text)',
    'public.admin_today(text)',
    'public.admin_get_agenda(text, date, date, uuid)',
    'public.admin_create_appointment(text, text, text, text, uuid, timestamptz)',
    'public.admin_cancel_appointment(uuid, text)',
    'public.admin_mark_no_show(uuid)',
    'public.admin_mark_reminder_sent(uuid)',
    'public.admin_create_block(text, uuid, date, timestamptz, boolean, text)',
    'public.admin_delete_block(uuid)',
    'public.admin_search_clients(text, text, text)',
    'public.admin_get_client(uuid)',
    'public.admin_update_client_name(uuid, text)',
    'public.admin_reset_client_pin(uuid)',
    'public.admin_anonymize_client(uuid)',
    'public.admin_metrics(text, uuid, date, date)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_shop_member(uuid), private.current_client_id() to anon, authenticated;
