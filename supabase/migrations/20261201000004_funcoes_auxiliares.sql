-- 4. Funções auxiliares (schema private)

-- Telefone: só dígitos, prefixo 55, celular BR (55 + DDD + 9 + 8 dígitos)
create or replace function private.normalize_phone(p_phone text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if char_length(v) in (10, 11) then v := '55' || v; end if;
  if v !~ '^55[1-9][0-9]9[0-9]{8}$' then
    raise exception using errcode = 'PT422', message = 'invalid_phone';
  end if;
  return v;
end $$;

create or replace function private.hit_rate_limit(p_key text, p_max int, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_secs double precision := extract(epoch from p_window);
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / v_secs) * v_secs);
  v_hits int;
begin
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  return v_hits > p_max;
end $$;

create or replace function private.is_trivial_pin(p_pin text)
returns boolean language sql immutable set search_path = '' as $$
  select p_pin = any (array[
    '0000','1111','2222','3333','4444','5555','6666','7777','8888','9999',
    '1234','4321','1212','2580','0123','3210','1122','6969','1010','2020',
    '1004','2468','1357','0852','9876','6789','5678','4567','3456','2345','7890','0987'
  ]);
$$;

-- Valida e devolve o hash do PIN
create or replace function private.hash_pin(p_pin text)
returns text language plpgsql volatile set search_path = '' as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception using errcode = 'PT422', message = 'invalid_pin';
  end if;
  if private.is_trivial_pin(p_pin) then
    raise exception using errcode = 'PT422', message = 'trivial_pin';
  end if;
  return extensions.crypt(p_pin, extensions.gen_salt('bf', 8));
end $$;

-- Barbearia pelo slug, exigindo que quem chama seja membro (painel)
create or replace function private.member_shop(p_slug text)
returns public.barbershops language plpgsql stable security definer set search_path = '' as $$
declare v public.barbershops;
begin
  select * into v from public.barbershops where slug = p_slug;
  if not found then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  if not private.is_shop_member(v.id) then
    raise exception using errcode = 'PT403', message = 'forbidden';
  end if;
  return v;
end $$;

-- Garante que quem chama é membro da barbearia informada
create or replace function private.require_member(p_shop uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_shop is null or not private.is_shop_member(p_shop) then
    raise exception using errcode = 'PT403', message = 'forbidden';
  end if;
end $$;

create or replace function private.clean_name(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(v) < 1 or char_length(v) > 40 then
    raise exception using errcode = 'PT422', message = 'invalid_name';
  end if;
  return v;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_shop_member(uuid), private.current_client_id() to anon, authenticated;
