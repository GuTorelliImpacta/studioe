-- 12. Endurecimento de segurança (auditoria de 30/11/2026)

------------------------------------------------------------------------------
-- A. Permissões mínimas (defesa em profundidade além da RLS)
------------------------------------------------------------------------------
-- Visitante sem login não precisa nem de SELECT nas tabelas com dado pessoal.
revoke select on public.clients, public.client_devices, public.shop_members, public.appointments from anon;
revoke references, trigger on all tables in schema public from anon, authenticated;
-- Funções de gatilho não são chamáveis por ninguém de fora.
revoke all on function private.broadcast_appointment_change() from public, anon, authenticated;
revoke all on function private.touch_updated_at() from public, anon, authenticated;
-- Funções novas no schema private nascem sem EXECUTE para PUBLIC.
alter default privileges in schema private revoke execute on functions from public;

------------------------------------------------------------------------------
-- B. Ninguém cria conta de e-mail sozinho: só e-mails autorizados da equipe.
--    (Login anônimo dos clientes continua liberado.)
------------------------------------------------------------------------------
create table if not exists private.staff_allowlist (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
insert into private.staff_allowlist (email) values ('gutorelliviscondi@gmail.com') on conflict do nothing;

create or replace function private.guard_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.is_anonymous, false) then return new; end if;
  if new.email is null or not exists (select 1 from private.staff_allowlist a where a.email = lower(new.email)) then
    raise exception using errcode = 'P0001', message = 'signup_not_allowed';
  end if;
  return new;
end $$;
revoke all on function private.guard_new_auth_user() from public, anon, authenticated;

drop trigger if exists guard_new_auth_user on auth.users;
create trigger guard_new_auth_user before insert on auth.users
for each row execute function private.guard_new_auth_user();

------------------------------------------------------------------------------
-- C. IP de quem chama (para limitar abuso vindo da mesma origem)
------------------------------------------------------------------------------
create or replace function private.client_ip()
returns text language plpgsql stable set search_path = '' as $$
declare h json;
begin
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then return 'unknown';
  end;
  return coalesce(nullif(h ->> 'cf-connecting-ip', ''),
                  nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
                  'unknown');
end $$;
revoke all on function private.client_ip() from public, anon, authenticated;

------------------------------------------------------------------------------
-- D. Identificação do cliente
--    - não devolve mais o nome de quem tem o telefone (evita descobrir nomes)
--    - limites por sessão, por telefone e por IP
--    - bloqueio progressivo do PIN contado em 7 dias (não "zera" após 24h)
------------------------------------------------------------------------------
create or replace function private.client_check_phone(p_slug text, p_phone text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_phone text;
  v_client uuid;
  v_has_pin boolean;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  select id into v_shop from public.barbershops where slug = p_slug;
  if v_shop is null then raise exception using errcode = 'PT404', message = 'shop_not_found'; end if;
  v_phone := private.normalize_phone(p_phone);
  if private.hit_rate_limit('check:' || auth.uid(), 10, interval '1 minute')
     or private.hit_rate_limit('checkphone:' || v_phone, 20, interval '1 hour')
     or private.hit_rate_limit('checkip:' || private.client_ip(), 120, interval '1 hour') then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;

  select id into v_client from public.clients where barbershop_id = v_shop and phone = v_phone;
  if v_client is null then return json_build_object('status', 'new'); end if;
  select (s.pin_hash is not null) into v_has_pin from private.client_secrets s where s.client_id = v_client;
  return json_build_object('status', case when coalesce(v_has_pin, false) then 'existing' else 'needs_pin' end);
end $$;

create or replace function private.client_register(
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
  v_phone := private.normalize_phone(p_phone);
  if private.hit_rate_limit('register:' || auth.uid(), 5, interval '1 minute')
     or private.hit_rate_limit('registerphone:' || v_phone, 5, interval '1 hour')
     or private.hit_rate_limit('registerip:' || private.client_ip(), 60, interval '1 hour') then
    raise exception using errcode = 'PT429', message = 'rate_limited';
  end if;
  if not coalesce(p_consent, false) then
    raise exception using errcode = 'PT422', message = 'consent_required';
  end if;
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

create or replace function private.client_login(p_slug text, p_phone text, p_pin text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_client public.clients;
  v_secret private.client_secrets;
  v_attempts int;
  v_lock interval;
  v_lockouts int;
begin
  if auth.uid() is null then raise exception using errcode = 'PT403', message = 'no_session'; end if;
  if private.hit_rate_limit('login:' || auth.uid(), 5, interval '1 minute')
     or private.hit_rate_limit('loginip:' || private.client_ip(), 60, interval '1 hour') then
    return json_build_object('status', 'rate_limited');
  end if;

  select id into v_shop from public.barbershops where slug = p_slug;
  select * into v_client from public.clients
  where barbershop_id = v_shop and phone = private.normalize_phone(p_phone);
  if not found then return json_build_object('status', 'wrong_pin', 'attempts_left', 5); end if;

  select * into v_secret from private.client_secrets where client_id = v_client.id for update;
  if not found or v_secret.pin_hash is null then
    return json_build_object('status', 'needs_pin');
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
    -- bloqueios contados numa janela de 7 dias: 1º e 2º = 15 min; 3º em diante = 24h
    v_lockouts := case when v_secret.last_lockout_at > now() - interval '7 days' then v_secret.lockouts + 1 else 1 end;
    v_lock := case when v_lockouts >= 3 then interval '24 hours' else interval '15 minutes' end;
    update private.client_secrets
      set failed_attempts = 0, locked_until = now() + v_lock, lockouts = v_lockouts, last_lockout_at = now()
    where client_id = v_client.id;
    return json_build_object('status', 'locked', 'locked_until', now() + v_lock);
  end if;

  update private.client_secrets set failed_attempts = v_attempts where client_id = v_client.id;
  return json_build_object('status', 'wrong_pin', 'attempts_left', 5 - v_attempts);
end $$;

------------------------------------------------------------------------------
-- E. Tamanho máximo dos textos livres (motivo, observação, busca)
------------------------------------------------------------------------------
alter table public.appointments add constraint appointments_note_len check (char_length(note) <= 200);
alter table public.appointments add constraint appointments_reason_len check (char_length(cancel_reason) <= 200);

create or replace function private.admin_cancel_appointment(p_id uuid, p_reason text)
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
        cancel_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 200)
  where id = p_id;
  return json_build_object('status', 'cancelled');
end $$;

------------------------------------------------------------------------------
-- F. Tempo real: canal dos horários livres também privado.
--    Qualquer um pode OUVIR "slots:<barbearia>", ninguém consegue ENVIAR
--    (só o gatilho do banco). Evita mensagens falsas para os clientes.
------------------------------------------------------------------------------
create or replace function private.broadcast_appointment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.appointments; v_tz text; v_day date;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select timezone into v_tz from public.barbershops where id = r.barbershop_id;
  v_day := (r.starts_at at time zone v_tz)::date;
  perform realtime.send(
    jsonb_build_object('id', r.id, 'barber_id', r.barber_id, 'date', v_day, 'op', tg_op),
    'agenda_changed', 'shop:' || r.barbershop_id || ':agenda', true);
  perform realtime.send(
    jsonb_build_object('barber_id', r.barber_id, 'date', v_day),
    'slots_changed', 'slots:' || r.barbershop_id, true);
  return null;
end $$;
revoke all on function private.broadcast_appointment_change() from public, anon, authenticated;

create or replace function private.is_slots_topic(p_topic text)
returns boolean language sql immutable set search_path = '' as $$
  select p_topic ~ '^slots:[0-9a-f-]{36}$';
$$;
revoke all on function private.is_slots_topic(text) from public;
grant execute on function private.is_slots_topic(text) to anon, authenticated;

create policy "todos ouvem os horarios livres" on realtime.messages
for select to anon, authenticated
using (realtime.messages.extension = 'broadcast' and (select private.is_slots_topic(realtime.topic())));

------------------------------------------------------------------------------
-- G. Storage: cada barbearia só mexe na própria pasta "<barbershop_id>/..."
------------------------------------------------------------------------------
drop policy if exists "brand: membros sobem" on storage.objects;
drop policy if exists "brand: membros atualizam" on storage.objects;
drop policy if exists "brand: membros apagam" on storage.objects;

create or replace function private.is_member_of_folder(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-f-]{36}$' then return false; end if;
  return private.is_shop_member(v_folder::uuid);
end $$;
revoke all on function private.is_member_of_folder(text) from public, anon;
grant execute on function private.is_member_of_folder(text) to authenticated;

create policy "brand: membros sobem na propria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'brand' and (select private.is_member_of_folder(name)));
create policy "brand: membros atualizam a propria pasta" on storage.objects for update to authenticated
  using (bucket_id = 'brand' and (select private.is_member_of_folder(name)));
create policy "brand: membros apagam da propria pasta" on storage.objects for delete to authenticated
  using (bucket_id = 'brand' and (select private.is_member_of_folder(name)));

------------------------------------------------------------------------------
-- H. Trilha de auditoria: quem mudou o quê e quando (sem copiar dado pessoal)
------------------------------------------------------------------------------
create table if not exists private.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,                 -- auth.uid() de quem fez (null = sistema/cron)
  actor_kind text not null,   -- staff | client | system
  table_name text not null,
  op text not null,
  row_id uuid,
  changed text[]              -- só os NOMES das colunas alteradas, nunca os valores
);
create index if not exists audit_log_at on private.audit_log (at);
create index if not exists audit_log_row on private.audit_log (row_id);

create or replace function private.audit_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_changed text[];
  v_kind text;
  v_row uuid;
begin
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at', 'last_seen_at') and v_new -> k is distinct from v_old -> k;
    if v_changed is null then return null; end if;
  end if;
  v_kind := case
    when auth.uid() is null then 'system'
    when coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then 'client'
    else 'staff' end;
  v_row := coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'client_id', v_old ->> 'client_id', v_new ->> 'user_id', v_old ->> 'user_id')::uuid;
  insert into private.audit_log (actor, actor_kind, table_name, op, row_id, changed)
  values (auth.uid(), v_kind, tg_table_schema || '.' || tg_table_name, tg_op, v_row, v_changed);
  return null;
end $$;
revoke all on function private.audit_change() from public, anon, authenticated;

create trigger audit_appointments after insert or update or delete on public.appointments
for each row execute function private.audit_change();
create trigger audit_clients after insert or update or delete on public.clients
for each row execute function private.audit_change();
create trigger audit_client_secrets after insert or update or delete on private.client_secrets
for each row execute function private.audit_change();
create trigger audit_shop_members after insert or update or delete on public.shop_members
for each row execute function private.audit_change();

------------------------------------------------------------------------------
-- I. LGPD: retenção
--    - cliente sem nenhum horário há 24 meses é anonimizado automaticamente
--    - trilha de auditoria guardada por 12 meses
------------------------------------------------------------------------------
create or replace function private.anonymize_inactive_clients()
returns int language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  select array_agg(c.id) into v_ids
  from public.clients c
  where c.phone not like 'anon-%'
    and c.created_at < now() - interval '24 months'
    and not exists (select 1 from public.appointments a
                    where a.client_id = c.id and a.starts_at > now() - interval '24 months');
  if v_ids is null then return 0; end if;
  update public.clients set name = 'Cliente removido', phone = 'anon-' || id::text, whatsapp_consent_at = null
  where id = any (v_ids);
  delete from private.client_secrets where client_id = any (v_ids);
  delete from public.client_devices where client_id = any (v_ids);
  return array_length(v_ids, 1);
end $$;
revoke all on function private.anonymize_inactive_clients() from public, anon, authenticated;

select cron.schedule('lgpd-anonimiza-inativos', '30 7 * * 0', $$ select private.anonymize_inactive_clients(); $$);
select cron.schedule('limpa-audit-log', '40 7 * * 0', $$ delete from private.audit_log where at < now() - interval '12 months'; $$);
