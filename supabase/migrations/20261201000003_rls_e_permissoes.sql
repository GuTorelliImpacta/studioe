-- 3. Helpers das policies + RLS + permissões
create or replace function private.is_shop_member(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and auth.uid() is not null
     and exists (select 1 from public.shop_members m
                 where m.user_id = auth.uid() and m.barbershop_id = p_shop);
$$;

create or replace function private.current_client_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select d.client_id from public.client_devices d where d.user_id = auth.uid();
$$;

revoke all on all functions in schema private from public;
grant execute on function private.is_shop_member(uuid), private.current_client_id() to anon, authenticated;

alter table public.barbershops    enable row level security;
alter table public.barbers        enable row level security;
alter table public.working_hours  enable row level security;
alter table public.services       enable row level security;
alter table public.clients        enable row level security;
alter table public.client_devices enable row level security;
alter table public.shop_members   enable row level security;
alter table public.appointments   enable row level security;

create policy "catalogo: barbearia" on public.barbershops for select to anon, authenticated using (true);
create policy "catalogo: barbeiros" on public.barbers for select to anon, authenticated
  using (active or (select private.is_shop_member(barbershop_id)));
create policy "catalogo: expediente" on public.working_hours for select to anon, authenticated using (true);
create policy "catalogo: servicos" on public.services for select to anon, authenticated
  using (active or (select private.is_shop_member(barbershop_id)));

create policy "clientes: proprio ou barbearia" on public.clients for select to authenticated
  using (id = (select private.current_client_id()) or (select private.is_shop_member(barbershop_id)));
create policy "dispositivo: proprio" on public.client_devices for select to authenticated
  using (user_id = (select auth.uid()));
create policy "membros: proprio" on public.shop_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "agenda: proprio ou barbearia" on public.appointments for select to authenticated
  using ((kind = 'booking' and client_id = (select private.current_client_id()))
         or (select private.is_shop_member(barbershop_id)));

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke all on all sequences in schema private from anon, authenticated;

-- Tabelas criadas no futuro no public também não aceitam escrita direta
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;
