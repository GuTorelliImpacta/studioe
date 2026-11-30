-- 15. Policies explícitas sobre sessão anônima (advisor 0012)
-- Clientes SEMPRE usam sessão anônima; a equipe NUNCA usa. Cada policy agora diz isso.

drop policy if exists "clientes: proprio ou barbearia" on public.clients;
create policy "clientes: proprio ou barbearia" on public.clients for select to authenticated
  using (
    ((select (auth.jwt() ->> 'is_anonymous')::boolean) is true and id = (select private.current_client_id()))
    or ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and (select private.is_shop_member(barbershop_id)))
  );

drop policy if exists "agenda: proprio ou barbearia" on public.appointments;
create policy "agenda: proprio ou barbearia" on public.appointments for select to authenticated
  using (
    ((select (auth.jwt() ->> 'is_anonymous')::boolean) is true and kind = 'booking' and client_id = (select private.current_client_id()))
    or ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and (select private.is_shop_member(barbershop_id)))
  );

drop policy if exists "dispositivo: proprio" on public.client_devices;
create policy "dispositivo: proprio" on public.client_devices for select to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is true and user_id = (select auth.uid()));

drop policy if exists "membros: proprio" on public.shop_members;
create policy "membros: proprio" on public.shop_members for select to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and user_id = (select auth.uid()));

drop policy if exists "painel ouve a propria agenda" on realtime.messages;
create policy "painel ouve a propria agenda" on realtime.messages for select to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and (select private.can_listen(realtime.topic())));

drop policy if exists "brand: membros sobem na propria pasta" on storage.objects;
drop policy if exists "brand: membros atualizam a propria pasta" on storage.objects;
drop policy if exists "brand: membros apagam da propria pasta" on storage.objects;
create policy "brand: membros sobem na propria pasta" on storage.objects for insert to authenticated
  with check ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and bucket_id = 'brand' and (select private.is_member_of_folder(name)));
create policy "brand: membros atualizam a propria pasta" on storage.objects for update to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and bucket_id = 'brand' and (select private.is_member_of_folder(name)));
create policy "brand: membros apagam da propria pasta" on storage.objects for delete to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true and bucket_id = 'brand' and (select private.is_member_of_folder(name)));

