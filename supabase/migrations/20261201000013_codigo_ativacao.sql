-- 13. Código de ativação de 6 dígitos
-- Cliente sem senha (criado por encaixe ou com senha liberada pela barbearia) só cria
-- a senha nova informando o código que a barbearia manda pelo WhatsApp dele.
-- Antes disso, quem soubesse o telefone podia criar a senha e ver/desmarcar os horários.

alter table private.client_secrets
  add column if not exists activation_hash text,
  add column if not exists activation_expires_at timestamptz,
  add column if not exists activation_attempts int not null default 0;

-- Gera (e guarda só o hash) de um código novo; devolve o código em texto uma única vez.
create or replace function private.new_activation_code(p_client uuid, p_valid interval)
returns json language plpgsql security definer set search_path = '' as $$
declare
  -- gerador criptográfico (não usar random())
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  v_exp timestamptz := now() + p_valid;
begin
  insert into private.client_secrets (client_id, pin_hash, activation_hash, activation_expires_at, activation_attempts)
  values (p_client, null, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), v_exp, 0)
  on conflict (client_id) do update
    set pin_hash = null, failed_attempts = 0, locked_until = null,
        activation_hash = excluded.activation_hash,
        activation_expires_at = excluded.activation_expires_at,
        activation_attempts = 0;
  return json_build_object('code', v_code, 'expires_at', v_exp);
end $$;
revoke all on function private.new_activation_code(uuid, interval) from public, anon, authenticated;

-- Painel: "Liberar nova senha" agora devolve o código para mandar ao cliente.
create or replace function private.admin_reset_client_pin(p_client_id uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_shop uuid; v_res json;
begin
  select barbershop_id into v_shop from public.clients where id = p_client_id;
  perform private.require_member(v_shop);
  v_res := private.new_activation_code(p_client_id, interval '7 days');
  delete from public.client_devices where client_id = p_client_id;
  return json_build_object('status', 'reset', 'code', v_res ->> 'code', 'expires_at', v_res ->> 'expires_at');
end $$;

-- Encaixe: cliente novo já nasce com código de ativação (30 dias).
create or replace function private.admin_create_appointment(
  p_slug text, p_phone text, p_name text, p_service_code text, p_barber_id uuid, p_slot_start timestamptz)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.barbershops := private.member_shop(p_slug);
  v_phone text := private.normalize_phone(p_phone);
  v_client public.clients;
  v_service public.services;
  v_end timestamptz;
  v_id uuid;
  v_code json;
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
    v_code := private.new_activation_code(v_client.id, interval '30 days');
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

  return json_build_object('id', v_id, 'client_id', v_client.id, 'client_name', v_client.name,
                           'client_phone', v_client.phone, 'activation_code', v_code ->> 'code');
end $$;

-- Cadastro do cliente: agora com p_code (obrigatório só para quem já existe sem senha).
drop function if exists public.client_register(text, text, text, text, boolean);
drop function if exists private.client_register(text, text, text, text, boolean);

create function private.client_register(
  p_slug text, p_phone text, p_name text, p_pin text, p_consent boolean, p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_phone text;
  v_name text;
  v_hash text;
  v_client public.clients;
  v_secret private.client_secrets;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  select id into v_shop from public.barbershops where slug = p_slug;
  if v_shop is null then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  v_phone := private.normalize_phone(p_phone);
  if private.hit_rate_limit('register:' || auth.uid(), 5, interval '1 minute')
     or private.hit_rate_limit('registerphone:' || v_phone, 5, interval '1 hour')
     or private.hit_rate_limit('registerip:' || private.client_ip(), 60, interval '1 hour') then
    return json_build_object('status', 'rate_limited');
  end if;
  if not coalesce(p_consent, false) then
    raise exception using errcode = 'PT422', message = 'consent_required';
  end if;
  v_name := private.clean_name(p_name);
  v_hash := private.hash_pin(p_pin);

  select * into v_client from public.clients where barbershop_id = v_shop and phone = v_phone for update;
  if found then
    select * into v_secret from private.client_secrets where client_id = v_client.id for update;
    if v_secret.pin_hash is not null then
      raise exception using errcode = 'PT409', message = 'phone_exists';
    end if;
    -- conta sem senha: exige o código de ativação mandado pela barbearia
    if v_secret.activation_hash is null or v_secret.activation_expires_at < now() then
      return json_build_object('status', 'code_expired');
    end if;
    if v_secret.activation_attempts >= 5 then
      return json_build_object('status', 'code_locked');
    end if;
    if p_code is null or p_code !~ '^[0-9]{6}$'
       or v_secret.activation_hash <> extensions.crypt(p_code, v_secret.activation_hash) then
      -- retorna status (sem raise) para o contador de tentativas ser gravado
      update private.client_secrets set activation_attempts = activation_attempts + 1 where client_id = v_client.id;
      return json_build_object('status', 'wrong_code', 'attempts_left', greatest(0, 4 - v_secret.activation_attempts));
    end if;
    update public.clients set name = v_name, whatsapp_consent_at = coalesce(whatsapp_consent_at, now())
      where id = v_client.id returning * into v_client;
    update private.client_secrets
      set pin_hash = v_hash, failed_attempts = 0, locked_until = null,
          activation_hash = null, activation_expires_at = null, activation_attempts = 0
    where client_id = v_client.id;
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
revoke all on function private.client_register(text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function private.client_register(text, text, text, text, boolean, text) to authenticated;

create function public.client_register(
  p_slug text, p_phone text, p_name text, p_pin text, p_consent boolean, p_code text default null)
returns json language sql volatile security invoker set search_path = '' as $f$
  select private.client_register($1, $2, $3, $4, $5, $6)
$f$;
revoke all on function public.client_register(text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.client_register(text, text, text, text, boolean, text) to authenticated;

-- admin_get_client: informa se há código de ativação válido
create or replace function private.admin_get_client(p_client_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_secret private.client_secrets;
begin
  select * into v_client from public.clients where id = p_client_id;
  if not found then raise exception using errcode = 'PT404', message = 'not_found'; end if;
  perform private.require_member(v_client.barbershop_id);
  select * into v_secret from private.client_secrets where client_id = v_client.id;
  return json_build_object(
    'client', (select row_to_json(s) from private.client_summaries(v_client.barbershop_id) s
               where s.client_id = v_client.id),
    'has_pin', v_secret.pin_hash is not null,
    'activation_valid_until', case when v_secret.activation_expires_at > now() then v_secret.activation_expires_at end,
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

-- Clientes que já existiam sem senha recebem um código (válido 30 dias)
do $$
declare r record;
begin
  for r in select s.client_id from private.client_secrets s join public.clients c on c.id = s.client_id
           where s.pin_hash is null and s.activation_hash is null and c.phone not like 'anon-%'
  loop
    perform private.new_activation_code(r.client_id, interval '30 days');
  end loop;
end $$;
