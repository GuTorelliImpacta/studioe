-- 8. Tempo real via Broadcast disparado por trigger
create or replace function private.broadcast_appointment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.appointments; v_tz text; v_day date;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select timezone into v_tz from public.barbershops where id = r.barbershop_id;
  v_day := (r.starts_at at time zone v_tz)::date;
  -- painel (privado): só ids, sem dados pessoais
  perform realtime.send(
    jsonb_build_object('id', r.id, 'barber_id', r.barber_id, 'date', v_day, 'op', tg_op),
    'agenda_changed', 'shop:' || r.barbershop_id || ':agenda', true);
  -- página pública: só "mudou a agenda deste barbeiro neste dia"
  perform realtime.send(
    jsonb_build_object('barber_id', r.barber_id, 'date', v_day),
    'slots_changed', 'slots:' || r.barbershop_id, false);
  return null;
end $$;

create trigger appointments_broadcast
after insert or update or delete on public.appointments
for each row execute function private.broadcast_appointment_change();

create or replace function private.can_listen(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic is null or p_topic !~ '^shop:[0-9a-f-]{36}:agenda$' then return false; end if;
  return private.is_shop_member(split_part(p_topic, ':', 2)::uuid);
end $$;
revoke all on function private.can_listen(text) from public, anon;
grant execute on function private.can_listen(text) to authenticated;

create policy "painel ouve a propria agenda" on realtime.messages
for select to authenticated using ((select private.can_listen(realtime.topic())));
