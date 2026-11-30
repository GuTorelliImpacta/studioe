-- 6. RPCs do cliente (authenticated, inclusive sessão anônima)

create or replace function public.client_check_phone(p_slug text, p_phone text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_phone text;
  v_client public.clients;
  v_has_pin boolean;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  select id into v_shop from public.barbershops where slug = p_slug;
  if v_shop is null then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  v_phone := private.normalize_phone(p_phone);
  if private.hit_rate_limit('check:' || auth.uid(), 10, interval '1 minute')
     or private.hit_rate_limit('checkphone:' || v_phone, 20, interval '1 hour') then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;

  select * into v_client from public.clients where barbershop_id = v_shop and phone = v_phone;
  if not found then return json_build_object('status', 'new'); end if;

  select (s.pin_hash is not null) into v_has_pin from private.client_secrets s where s.client_id = v_client.id;
  if coalesce(v_has_pin, false) then
    return json_build_object('status', 'existing');
  end if;
  return json_build_object('status', 'needs_pin', 'name', v_client.name);
end $$;

create or replace function public.client_register(
  p_slug text, p_phone text, p_name text, p_pin text, p_consent boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_phone text;
  v_name text;
  v_hash text;
  v_client public.clients;
  v_has_pin boolean;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  select id into v_shop from public.barbershops where slug = p_slug;
  if v_shop is null then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  if private.hit_rate_limit('register:' || auth.uid(), 5, interval '1 minute') then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  if not coalesce(p_consent, false) then
    raise exception using errcode = 'PT422', message = 'consent_required';
  end if;
  v_phone := private.normalize_phone(p_phone);
  v_name := private.clean_name(p_name);
  v_hash := private.hash_pin(p_pin);

  select * into v_client from public.clients where barbershop_id = v_shop and phone = v_phone for update;
  if found then
    select (s.pin_hash is not null) into v_has_pin from private.client_secrets s where s.client_id = v_client.id;
    if coalesce(v_has_pin, false) then
      raise exception using errcode = 'PT409', message = 'phone_exists';
    end if;
    update public.clients set name = v_name, whatsapp_consent_at = coalesce(whatsapp_consent_at, now())
      where id = v_client.id returning * into v_client;
    insert into private.client_secrets (client_id, pin_hash) values (v_client.id, v_hash)
    on conflict (client_id) do update
      set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
  else
    insert into public.clients (barbershop_id, phone, name, whatsapp_consent_at, created_by)
    values (v_shop, v_phone, v_name, now(), 'client')
    returning * into v_client;
    insert into private.client_secrets (client_id, pin_hash) values (v_client.id, v_hash);
  end if;

  insert into public.client_devices (user_id, client_id) values (auth.uid(), v_client.id)
  on conflict (user_id) do update
    set client_id = excluded.client_id, linked_at = now(), last_seen_at = now();

  return json_build_object('status', 'ok', 'client', json_build_object('id', v_client.id, 'name', v_client.name));
end $$;

create or replace function public.client_login(p_slug text, p_phone text, p_pin text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_client public.clients;
  v_secret private.client_secrets;
  v_attempts int;
  v_lock interval;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  if private.hit_rate_limit('login:' || auth.uid(), 5, interval '1 minute') then
    return json_build_object('status', 'rate_limited');
  end if;

  select id into v_shop from public.barbershops where slug = p_slug;
  select * into v_client from public.clients
  where barbershop_id = v_shop and phone = private.normalize_phone(p_phone);
  if not found then return json_build_object('status', 'wrong_pin', 'attempts_left', 5); end if;

  select * into v_secret from private.client_secrets where client_id = v_client.id for update;
  if not found or v_secret.pin_hash is null then
    return json_build_object('status', 'needs_pin', 'name', v_client.name);
  end if;
  if v_secret.locked_until > now() then
    return json_build_object('status', 'locked', 'locked_until', v_secret.locked_until);
  end if;

  if v_secret.pin_hash = extensions.crypt(coalesce(p_pin, ''), v_secret.pin_hash) then
    update private.client_secrets set failed_attempts = 0 where client_id = v_client.id;
    insert into public.client_devices (user_id, client_id) values (auth.uid(), v_client.id)
    on conflict (user_id) do update
      set client_id = excluded.client_id, linked_at = now(), last_seen_at = now();
    return json_build_object('status', 'ok', 'client', json_build_object('id', v_client.id, 'name', v_client.name));
  end if;

  v_attempts := v_secret.failed_attempts + 1;
  if v_attempts >= 5 then
    -- 15 min no 1º e 2º bloqueio do dia; 24h a partir do 3º
    v_lock := case when v_secret.last_lockout_at > now() - interval '24 hours' and v_secret.lockouts >= 2
                   then interval '24 hours' else interval '15 minutes' end;
    update private.client_secrets
      set failed_attempts = 0,
          locked_until = now() + v_lock,
          lockouts = case when last_lockout_at > now() - interval '24 hours' then lockouts + 1 else 1 end,
          last_lockout_at = now()
    where client_id = v_client.id;
    return json_build_object('status', 'locked', 'locked_until', now() + v_lock);
  end if;

  update private.client_secrets set failed_attempts = v_attempts where client_id = v_client.id;
  return json_build_object('status', 'wrong_pin', 'attempts_left', 5 - v_attempts);
end $$;

create or replace function public.client_logout()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.client_devices where user_id = auth.uid();
end $$;

create or replace function public.get_my_profile(p_slug text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.barbershops;
  v_client public.clients;
  v_last uuid;
begin
  select * into v_shop from public.barbershops where slug = p_slug;
  if not found then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  select c.* into v_client from public.clients c
  where c.id = private.current_client_id() and c.barbershop_id = v_shop.id;
  if not found then return json_build_object('client', null); end if;

  update public.client_devices set last_seen_at = now() where user_id = auth.uid();

  select a.barber_id into v_last from public.appointments a
  where a.client_id = v_client.id and a.kind = 'booking' and a.status in ('confirmed', 'no_show')
  order by (a.starts_at < now()) desc, a.starts_at desc limit 1;

  return json_build_object(
    'client', json_build_object('id', v_client.id, 'name', v_client.name, 'phone', v_client.phone),
    'last_barber_id', v_last,
    'upcoming', coalesce((
      select json_agg(json_build_object(
        'id', a.id, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status,
        'barber_id', a.barber_id, 'barber_name', b.name,
        'service_code', s.code, 'service_name', s.name, 'price_cents', a.price_cents,
        'can_cancel', a.starts_at - now() >= make_interval(hours => v_shop.cancel_min_hours))
        order by a.starts_at)
      from public.appointments a
      join public.barbers b on b.id = a.barber_id
      join public.services s on s.id = a.service_id
      where a.client_id = v_client.id and a.kind = 'booking' and a.status = 'confirmed' and a.starts_at > now()),
      '[]'::json),
    'history', coalesce((
      select json_agg(h order by h.starts_at desc) from (
        select a.id, a.starts_at, a.status, b.name as barber_name, s.name as service_name, a.price_cents
        from public.appointments a
        join public.barbers b on b.id = a.barber_id
        join public.services s on s.id = a.service_id
        where a.client_id = v_client.id and a.kind = 'booking'
          and a.status in ('confirmed', 'no_show') and a.starts_at <= now()
        order by a.starts_at desc limit 10) h),
      '[]'::json)
  );
end $$;

create or replace function public.book_appointment(
  p_slug text, p_barber_id uuid, p_service_code text, p_slot_start timestamptz)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := private.current_client_id();
  v_shop public.barbershops;
  v_service public.services;
  v_candidates uuid[];
  v_last uuid;
  v_barber uuid;
  v_id uuid;
  v_day date;
begin
  select * into v_shop from public.barbershops where slug = p_slug;
  if not found then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;

  if v_client is null or not exists (
       select 1 from public.clients where id = v_client and barbershop_id = v_shop.id) then
    raise exception using errcode = 'PT403', message = 'not_identified';
  end if;

  if private.hit_rate_limit('book:' || auth.uid(), 10, interval '1 minute') then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;

  select * into v_service from public.services
  where barbershop_id = v_shop.id and code = p_service_code and active;
  if not found then raise exception using errcode = 'PT422', message = 'invalid_service'; end if;

  if (select count(*) from public.appointments
      where client_id = v_client and kind = 'booking' and status = 'confirmed' and starts_at > now())
     >= v_shop.max_active_bookings then
    raise exception using errcode = 'PT422', message = 'max_bookings';
  end if;

  v_day := (p_slot_start at time zone v_shop.timezone)::date;

  select s.barber_ids into v_candidates
  from public.get_available_slots(p_slug, p_barber_id, p_service_code, v_day) s
  where s.slot_start = p_slot_start;
  if v_candidates is null then
    raise exception using errcode = 'PT409', message = 'slot_unavailable';
  end if;

  select a.barber_id into v_last from public.appointments a
  where a.client_id = v_client and a.kind = 'booking' and a.status = 'confirmed' and a.starts_at < now()
  order by a.starts_at desc limit 1;

  for v_barber in
    select b.id from public.barbers b
    where b.id = any (v_candidates)
    order by (b.id = v_last) desc nulls last,
             (select count(*) from public.appointments x
               where x.barber_id = b.id and x.status = 'confirmed'
                 and (x.starts_at at time zone v_shop.timezone)::date = v_day),
             b.display_order
  loop
    begin
      insert into public.appointments
        (barbershop_id, barber_id, kind, client_id, service_id, price_cents, starts_at, ends_at, created_by)
      values
        (v_shop.id, v_barber, 'booking', v_client, v_service.id, v_service.price_cents,
         p_slot_start, p_slot_start + make_interval(mins => v_service.duration_minutes), 'client')
      returning id into v_id;
      exit;
    exception when exclusion_violation then
      null;
    end;
  end loop;

  if v_id is null then
    raise exception using errcode = 'PT409', message = 'slot_unavailable';
  end if;

  return json_build_object('id', v_id, 'barber_id', v_barber, 'starts_at', p_slot_start,
                           'service_code', v_service.code, 'price_cents', v_service.price_cents);
end $$;

create or replace function public.cancel_my_appointment(p_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := private.current_client_id();
  v_appt public.appointments;
  v_hours int;
begin
  if v_client is null then raise exception using errcode = 'PT403', message = 'not_identified'; end if;
  select * into v_appt from public.appointments
  where id = p_id and client_id = v_client and kind = 'booking' for update;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  if v_appt.status <> 'confirmed' or v_appt.starts_at <= now() then
    raise exception using errcode = 'PT422', message = 'not_cancellable';
  end if;
  select cancel_min_hours into v_hours from public.barbershops where id = v_appt.barbershop_id;
  if v_appt.starts_at - now() < make_interval(hours => v_hours) then
    return json_build_object('status', 'too_late');
  end if;
  update public.appointments
    set status = 'cancelled_by_client', cancelled_at = now()
  where id = p_id;
  return json_build_object('status', 'cancelled');
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.client_check_phone(text, text)',
    'public.client_register(text, text, text, text, boolean)',
    'public.client_login(text, text, text)',
    'public.client_logout()',
    'public.get_my_profile(text)',
    'public.book_appointment(text, uuid, text, timestamptz)',
    'public.cancel_my_appointment(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
