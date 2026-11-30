-- 10. Storage: bucket público "brand" (fotos dos barbeiros)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true;

create or replace function private.is_any_shop_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.shop_members m where m.user_id = auth.uid());
$$;
revoke all on function private.is_any_shop_member() from public, anon;
grant execute on function private.is_any_shop_member() to authenticated;

create policy "brand: membros sobem" on storage.objects for insert to authenticated
  with check (bucket_id = 'brand' and (select private.is_any_shop_member()));
create policy "brand: membros atualizam" on storage.objects for update to authenticated
  using (bucket_id = 'brand' and (select private.is_any_shop_member()));
create policy "brand: membros apagam" on storage.objects for delete to authenticated
  using (bucket_id = 'brand' and (select private.is_any_shop_member()));
