-- 16. Nova tabela de serviços (26/12/2026)
-- Itens avulsos: corte R$ 50, barba R$ 45, sobrancelha R$ 10, pezinho R$ 25.
-- Risquinho R$ 10 só junto com corte. O cliente combina os itens; o preço é a soma.
-- Duração: 60 min; com corte + barba, 90 min.
-- Cada combinação vira uma linha em services (o código junta os itens com "_"),
-- para o agendamento continuar copiando preço e duração do pacote escolhido.

alter table public.services
  add column if not exists includes_neck boolean not null default false,  -- pezinho
  add column if not exists includes_line boolean not null default false;  -- risquinho

-- o antigo "completo" passa a usar o código padrão da combinação
update public.services set code = 'corte_barba_sobrancelha' where code = 'completo';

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
