-- Seed do Estúdio É (idempotente)
insert into public.barbershops (slug, name, whatsapp, address_line, maps_query, instagram_url, logo_url)
values ('estudio-e', 'Estúdio É', '5511988462655',
        'Avenida Parada Pinto, 2388, Cachoeirinha, São Paulo/SP, 02611-000',
        'Avenida Parada Pinto, 2388, Cachoeirinha, São Paulo/SP, 02611-000',
        'https://instagram.com/alvaron_barber2', '/brand/logo-estudio-e.png')
on conflict (slug) do update set
  name = excluded.name, whatsapp = excluded.whatsapp, address_line = excluded.address_line,
  maps_query = excluded.maps_query, instagram_url = excluded.instagram_url, logo_url = excluded.logo_url;

insert into public.barbers (barbershop_id, name, color, display_order)
select s.id, b.name, b.color, b.ord
from public.barbershops s
cross join (values ('Mauri', '#9A9CF5', 1), ('Álvaro', '#E6C07B', 2)) as b(name, color, ord)
where s.slug = 'estudio-e'
on conflict (barbershop_id, name) do update set color = excluded.color, display_order = excluded.display_order;

insert into public.working_hours (barber_id, weekday, start_time, end_time)
select b.id, d, '11:00', '18:00'
from public.barbers b
join public.barbershops s on s.id = b.barbershop_id and s.slug = 'estudio-e'
cross join generate_series(1, 6) as d
on conflict (barber_id, weekday) do update set start_time = excluded.start_time, end_time = excluded.end_time;

insert into public.services
  (barbershop_id, code, name, short_name, price_cents, duration_minutes, includes_cut, includes_beard, includes_eyebrow, display_order)
select s.id, v.code, v.name, v.short_name, v.price, 60, v.cut, v.beard, v.brow, v.ord
from public.barbershops s
cross join (values
  ('corte', 'Corte', 'Corte', 5000, true, false, false, 1),
  ('corte_barba', 'Corte + barba', 'Corte+Barba', 7000, true, true, false, 2),
  ('corte_sobrancelha', 'Corte + sobrancelha', 'Corte+Sobr.', 6000, true, false, true, 3),
  ('completo', 'Corte + barba + sobrancelha', 'Completo', 8000, true, true, true, 4),
  ('barba', 'Barba', 'Barba', 2000, false, true, false, 5)
) as v(code, name, short_name, price, cut, beard, brow, ord)
where s.slug = 'estudio-e'
on conflict (barbershop_id, code) do update set
  name = excluded.name, short_name = excluded.short_name, price_cents = excluded.price_cents,
  includes_cut = excluded.includes_cut, includes_beard = excluded.includes_beard,
  includes_eyebrow = excluded.includes_eyebrow, display_order = excluded.display_order;

-- Vínculo do admin (rode depois de criar o usuário no Auth)
insert into public.shop_members (user_id, barbershop_id, role)
select u.id, s.id, 'owner'
from auth.users u cross join public.barbershops s
where u.email = 'gutorelliviscondi@gmail.com' and s.slug = 'estudio-e'
on conflict do nothing;
