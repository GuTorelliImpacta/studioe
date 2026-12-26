-- Seed da Estudio É (idempotente)
insert into public.barbershops (slug, name, whatsapp, address_line, maps_query, instagram_url, logo_url)
values ('estudio-e', 'Estudio É', '5511988462655',
        'Avenida Parada Pinto, 2388, Cachoeirinha, São Paulo/SP, 02611-000',
        'Avenida Parada Pinto, 2388, Cachoeirinha, São Paulo/SP, 02611-000',
        'https://instagram.com/alvaron_barber2', '/brand/logo-estudio-e.svg')
on conflict (slug) do update set
  name = excluded.name, whatsapp = excluded.whatsapp, address_line = excluded.address_line,
  maps_query = excluded.maps_query, instagram_url = excluded.instagram_url, logo_url = excluded.logo_url;

insert into public.barbers (barbershop_id, name, color, display_order)
select s.id, b.name, b.color, b.ord
from public.barbershops s
cross join (values ('Mauri', '#4C74C0', 1), ('Álvaro', '#D9534F', 2)) as b(name, color, ord)
where s.slug = 'estudio-e'
on conflict (barbershop_id, name) do update set color = excluded.color, display_order = excluded.display_order;

insert into public.working_hours (barber_id, weekday, start_time, end_time)
select b.id, d, '11:00', '18:00'
from public.barbers b
join public.barbershops s on s.id = b.barbershop_id and s.slug = 'estudio-e'
cross join generate_series(1, 6) as d
on conflict (barber_id, weekday) do update set start_time = excluded.start_time, end_time = excluded.end_time;

-- Serviços: itens combináveis (mesmo bloco da migration 16)
do $$
declare
  v_shop uuid;
  v_codes text[] := array['corte', 'barba', 'sobrancelha', 'pezinho', 'risquinho'];
  v_names text[] := array['corte', 'barba', 'sobrancelha', 'pezinho', 'risquinho'];
  v_short text[] := array['Corte', 'Barba', 'Sobr.', 'Pez.', 'Risq.'];
  v_price int[] := array[5000, 4500, 1000, 2500, 1000];
  v_mask int;
  i int;
  v_code text;
  v_name text;
  v_sname text;
  v_total int;
  v_items int;
begin
  select id into v_shop from public.barbershops where slug = 'estudio-e';
  if v_shop is null then return; end if;

  for v_mask in 1 .. 31 loop
    -- risquinho (bit 5) só com corte (bit 1)
    if (v_mask & 16) <> 0 and (v_mask & 1) = 0 then continue; end if;
    v_code := null; v_name := null; v_sname := null; v_total := 0; v_items := 0;
    for i in 1 .. 5 loop
      if (v_mask & (1 << (i - 1))) <> 0 then
        v_code := coalesce(v_code || '_', '') || v_codes[i];
        v_name := coalesce(v_name || ' + ', '') || v_names[i];
        v_sname := coalesce(v_sname || '+', '') || v_short[i];
        v_total := v_total + v_price[i];
        v_items := v_items + 1;
      end if;
    end loop;
    v_name := upper(left(v_name, 1)) || substr(v_name, 2);

    insert into public.services
      (barbershop_id, code, name, short_name, price_cents, duration_minutes,
       includes_cut, includes_beard, includes_eyebrow, includes_neck, includes_line, active, display_order)
    values
      (v_shop, v_code, v_name, v_sname, v_total,
       case when (v_mask & 3) = 3 then 90 else 60 end,
       (v_mask & 1) <> 0, (v_mask & 2) <> 0, (v_mask & 4) <> 0, (v_mask & 8) <> 0, (v_mask & 16) <> 0,
       true, v_items * 100 + v_mask)
    on conflict (barbershop_id, code) do update set
      name = excluded.name, short_name = excluded.short_name, price_cents = excluded.price_cents,
      duration_minutes = excluded.duration_minutes, includes_cut = excluded.includes_cut,
      includes_beard = excluded.includes_beard, includes_eyebrow = excluded.includes_eyebrow,
      includes_neck = excluded.includes_neck, includes_line = excluded.includes_line,
      active = true, display_order = excluded.display_order;
  end loop;
end $$;

-- Vínculo do admin (rode depois de criar o usuário no Auth)
insert into public.shop_members (user_id, barbershop_id, role)
select u.id, s.id, 'owner'
from auth.users u cross join public.barbershops s
where u.email = 'gutorelliviscondi@gmail.com' and s.slug = 'estudio-e'
on conflict do nothing;
