-- Testes SQL de domínio. Rodar inteiro via execute_sql (MCP) ou no SQL Editor.
-- Tudo acontece dentro de um DO que termina com raise: nada fica gravado.
-- Resultado esperado: erro "ALL_TESTS_PASSED". Qualquer outra mensagem = falha.
do $$
declare
  v_shop public.barbershops;
  v_mauri uuid; v_alvaro uuid;
  v_u1 uuid := gen_random_uuid(); v_u2 uuid := gen_random_uuid(); v_admin uuid := gen_random_uuid();
  v_monday date;
  v_sunday date;
  v_slot timestamptz;
  v_res json;
  v_cnt int;
  v_id uuid;
  v_client uuid;
  v_ok boolean;
  v_txt text;
begin
  select * into v_shop from public.barbershops where slug = 'estudio-e';
  select id into v_mauri from public.barbers where barbershop_id = v_shop.id and name = 'Mauri';
  select id into v_alvaro from public.barbers where barbershop_id = v_shop.id and name = 'Álvaro';
  -- próxima segunda-feira daqui a pelo menos 7 dias (dentro da janela de 30 dias)
  v_monday := (now() at time zone v_shop.timezone)::date + 7;
  v_monday := v_monday + ((8 - extract(isodow from v_monday)::int) % 7);
  v_sunday := v_monday - 1;

  insert into auth.users (id, aud, role, is_anonymous) values
    (v_u1, 'authenticated', 'authenticated', true),
    (v_u2, 'authenticated', 'authenticated', true);
  insert into private.staff_allowlist (email) values ('admin-teste@example.com');
  insert into auth.users (id, aud, role, email, is_anonymous) values
    (v_admin, 'authenticated', 'authenticated', 'admin-teste@example.com', false);
  insert into public.shop_members (user_id, barbershop_id) values (v_admin, v_shop.id);

  -- T1: domingo vazio
  select count(*) into v_cnt from public.get_available_slots('estudio-e', null, 'corte', v_sunday);
  if v_cnt <> 0 then raise exception 'T1 domingo deveria ser vazio: %', v_cnt; end if;

  -- T2: segunda tem 7 horários (11..17h) com os 2 barbeiros
  select count(*) into v_cnt from public.get_available_slots('estudio-e', null, 'corte', v_monday)
  where array_length(barber_ids, 1) = 2;
  if v_cnt <> 7 then raise exception 'T2 segunda deveria ter 7 horarios com 2 barbeiros: %', v_cnt; end if;
  select min(slot_label) || '-' || max(slot_label) into v_txt
  from public.get_available_slots('estudio-e', null, 'corte', v_monday);
  if v_txt <> '11:00-17:00' then raise exception 'T2 grade errada: %', v_txt; end if;

  -- T3: antecedência de 30 min (hoje nenhum horário antes de now()+30min)
  select count(*) into v_cnt from public.get_available_slots('estudio-e', null, 'corte', (now() at time zone v_shop.timezone)::date)
  where slot_start < now() + interval '30 minutes';
  if v_cnt <> 0 then raise exception 'T3 antecedencia violada'; end if;

  -- T4: janela de 30 dias
  select count(*) into v_cnt from public.get_available_slots('estudio-e', null, 'corte', (now() at time zone v_shop.timezone)::date + 40);
  if v_cnt <> 0 then raise exception 'T4 janela de 30 dias violada'; end if;

  -- T5: bloqueio remove o horário (só daquele barbeiro)
  v_slot := (v_monday + time '15:00') at time zone v_shop.timezone;
  insert into public.appointments (barbershop_id, barber_id, kind, starts_at, ends_at, created_by)
  values (v_shop.id, v_mauri, 'block', v_slot, v_slot + interval '1 hour', 'shop');
  select barber_ids::text into v_txt from public.get_available_slots('estudio-e', null, 'corte', v_monday) where slot_start = v_slot;
  if v_txt <> ('{' || v_alvaro || '}') then raise exception 'T5 "tanto faz" deveria ter so o Alvaro: %', v_txt; end if;
  select count(*) into v_cnt from public.get_available_slots('estudio-e', v_mauri, 'corte', v_monday) where slot_start = v_slot;
  if v_cnt <> 0 then raise exception 'T5 bloqueio nao removeu o horario'; end if;

  -- T6: exclusion constraint bloqueio x agendamento e agendamento x agendamento
  insert into public.clients (barbershop_id, phone, name) values (v_shop.id, '5511900000001', 'Teste') returning id into v_client;
  begin
    insert into public.appointments (barbershop_id, barber_id, client_id, service_id, price_cents, starts_at, ends_at, created_by)
    select v_shop.id, v_mauri, v_client, s.id, s.price_cents, v_slot + interval '30 minutes', v_slot + interval '90 minutes', 'shop'
    from public.services s where s.barbershop_id = v_shop.id and s.code = 'corte';
    raise exception 'T6 deveria violar a constraint (bloqueio x agendamento)';
  exception when exclusion_violation then null;
  end;
  insert into public.appointments (barbershop_id, barber_id, client_id, service_id, price_cents, starts_at, ends_at, created_by)
  select v_shop.id, v_alvaro, v_client, s.id, s.price_cents, v_slot, v_slot + interval '1 hour', 'shop'
  from public.services s where s.barbershop_id = v_shop.id and s.code = 'corte';
  begin
    insert into public.appointments (barbershop_id, barber_id, client_id, service_id, price_cents, starts_at, ends_at, created_by)
    select v_shop.id, v_alvaro, v_client, s.id, s.price_cents, v_slot, v_slot + interval '1 hour', 'shop'
    from public.services s where s.barbershop_id = v_shop.id and s.code = 'corte';
    raise exception 'T6 deveria violar a constraint (agendamento x agendamento)';
  exception when exclusion_violation then null;
  end;
  -- cancelado libera
  update public.appointments set status = 'cancelled_by_shop' where barber_id = v_alvaro and starts_at = v_slot;
  select count(*) into v_cnt from public.get_available_slots('estudio-e', v_alvaro, 'corte', v_monday) where slot_start = v_slot;
  if v_cnt <> 1 then raise exception 'T6 cancelado deveria liberar o horario'; end if;

  -- ===== como cliente anônimo u1 =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_u1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  perform set_config('role', 'authenticated', true);

  -- T7: PIN trivial rejeitado
  begin
    perform public.client_register('estudio-e', '(11) 90000-0002', 'Joao', '1234', true);
    raise exception 'T7 PIN trivial aceito';
  exception when sqlstate 'PT422' then
    get stacked diagnostics v_txt = message_text;
    if v_txt <> 'trivial_pin' then raise exception 'T7 erro inesperado: %', v_txt; end if;
  end;

  -- T8: cadastro + vínculo + agendamento "tanto faz" cai no Álvaro com Mauri bloqueado
  v_res := public.client_register('estudio-e', '(11) 90000-0002', 'Joao', '4826', true);
  if v_res->>'status' <> 'ok' then raise exception 'T8 cadastro falhou: %', v_res; end if;
  v_res := public.book_appointment('estudio-e', null, 'corte_barba', v_slot);
  if (v_res->>'barber_id')::uuid <> v_alvaro then raise exception 'T8 tanto faz deveria cair no Alvaro: %', v_res; end if;
  if (v_res->>'price_cents')::int <> 7000 then raise exception 'T8 preco errado'; end if;

  -- T9: agora o horário das 15h não existe para ninguém
  begin
    perform public.book_appointment('estudio-e', null, 'corte', v_slot);
    raise exception 'T9 deveria dar slot_unavailable';
  exception when sqlstate 'PT409' then null;
  end;

  -- T10: limite de 2 agendamentos ativos
  perform public.book_appointment('estudio-e', v_mauri, 'corte', v_slot + interval '1 hour');
  begin
    perform public.book_appointment('estudio-e', v_mauri, 'corte', v_slot + interval '2 hours');
    raise exception 'T10 deveria dar max_bookings';
  exception when sqlstate 'PT422' then
    get stacked diagnostics v_txt = message_text;
    if v_txt <> 'max_bookings' then raise exception 'T10 erro inesperado: %', v_txt; end if;
  end;

  -- T11: cliente não chama RPC de painel
  begin
    perform public.admin_today('estudio-e');
    raise exception 'T11 anonimo executou RPC de painel';
  exception when sqlstate 'PT403' then null;
  end;

  -- T12: cliente vê só os próprios agendamentos pela RLS
  select count(*) into v_cnt from public.appointments;
  if v_cnt <> 2 then raise exception 'T12 RLS: cliente deveria ver 2 agendamentos, viu %', v_cnt; end if;
  select count(*) into v_cnt from public.clients;
  if v_cnt <> 1 then raise exception 'T12 RLS: cliente deveria ver 1 cliente, viu %', v_cnt; end if;

  -- T13: escrita direta falha
  begin
    insert into public.barbershops (slug, name, whatsapp) values ('x', 'x', 'x');
    raise exception 'T13 insert direto permitido';
  exception when insufficient_privilege then null;
  end;

  -- ===== cliente u2 erra o PIN: contador persiste entre chamadas =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_u2, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  for i in 1..4 loop
    v_res := public.client_login('estudio-e', '11900000002', '9999');
    if (v_res->>'attempts_left')::int <> 5 - i then raise exception 'T14 tentativas: %', v_res; end if;
    -- simula chamadas separadas: zera o rate limit por sessão
    perform set_config('role', 'postgres', true);
    delete from private.rate_limits where key like 'login:%';
    perform set_config('role', 'authenticated', true);
  end loop;
  v_res := public.client_login('estudio-e', '11900000002', '9999');
  if v_res->>'status' <> 'locked' then raise exception 'T14 deveria bloquear: %', v_res; end if;
  perform set_config('role', 'postgres', true);
  delete from private.rate_limits where key like 'login:%';
  perform set_config('role', 'authenticated', true);
  v_res := public.client_login('estudio-e', '11900000002', '4826');
  if v_res->>'status' <> 'locked' then raise exception 'T14 bloqueado deveria recusar PIN certo: %', v_res; end if;

  -- ===== prazo de 3h na borda exata =====
  perform set_config('role', 'postgres', true);
  select id into v_client from public.clients where phone = '5511900000002';
  insert into public.appointments (barbershop_id, barber_id, client_id, service_id, price_cents, starts_at, ends_at, created_by)
  select v_shop.id, v_mauri, v_client, s.id, s.price_cents, now() + interval '3 hours', now() + interval '4 hours', 'client'
  from public.services s where s.barbershop_id = v_shop.id and s.code = 'corte'
  returning id into v_id;
  perform set_config('request.jwt.claims', json_build_object('sub', v_u1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  perform set_config('role', 'authenticated', true);
  v_res := public.cancel_my_appointment(v_id);
  if v_res->>'status' <> 'cancelled' then raise exception 'T15 3h exatas deveria cancelar: %', v_res; end if;
  perform set_config('role', 'postgres', true);
  insert into public.appointments (barbershop_id, barber_id, client_id, service_id, price_cents, starts_at, ends_at, created_by)
  select v_shop.id, v_mauri, v_client, s.id, s.price_cents, now() + interval '3 hours' - interval '1 second', now() + interval '4 hours', 'client'
  from public.services s where s.barbershop_id = v_shop.id and s.code = 'corte'
  returning id into v_id;
  perform set_config('role', 'authenticated', true);
  v_res := public.cancel_my_appointment(v_id);
  if v_res->>'status' <> 'too_late' then raise exception 'T15 menos de 3h deveria ser too_late: %', v_res; end if;

  -- ===== admin =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  v_res := public.admin_today('estudio-e');
  if v_res is null then raise exception 'T16 admin_today nulo'; end if;
  v_res := public.admin_get_agenda('estudio-e', v_monday, v_monday, null);
  if json_array_length(v_res) < 3 then raise exception 'T16 agenda incompleta: %', v_res; end if;
  begin
    perform public.admin_create_block('estudio-e', v_alvaro, v_monday, null, true, 'folga');
    raise exception 'T17 bloqueio do dia com cliente deveria dar block_conflict';
  exception when sqlstate 'PT409' then null;
  end;
  v_res := public.admin_create_block('estudio-e', null, v_monday + 1, null, true, 'feriado');
  if json_array_length(v_res->'ids') <> 2 then raise exception 'T17 bloqueio dos dois: %', v_res; end if;
  select count(*) into v_cnt from public.get_available_slots('estudio-e', null, 'corte', v_monday + 1);
  if v_cnt <> 0 then raise exception 'T17 dia bloqueado ainda tem horario'; end if;
  v_res := public.admin_metrics('estudio-e', null, v_monday - 30, v_monday + 1);
  if v_res->'current' is null then raise exception 'T18 metricas'; end if;
  v_res := public.admin_search_clients('estudio-e', 'joa', 'all');
  if json_array_length(v_res) <> 1 then raise exception 'T19 busca: %', v_res; end if;

  raise exception 'ALL_TESTS_PASSED';
end $$;
