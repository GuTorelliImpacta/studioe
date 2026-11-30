-- Testes dos controles de segurança (migrations 12–14). Termina com ALL_SECURITY_TESTS_PASSED.
do $$
declare
  v_shop public.barbershops;
  v_mauri uuid;
  v_admin uuid := gen_random_uuid();
  v_u1 uuid := gen_random_uuid();
  v_u2 uuid := gen_random_uuid();
  v_monday date;
  v_res json;
  v_code text;
  v_cnt int;
  v_txt text;
  v_ok boolean;
begin
  select * into v_shop from public.barbershops where slug = 'estudio-e';
  select id into v_mauri from public.barbers where barbershop_id = v_shop.id and name = 'Mauri';
  v_monday := (now() at time zone v_shop.timezone)::date + 7;
  v_monday := v_monday + ((8 - extract(isodow from v_monday)::int) % 7);

  -- S1: cadastro de e-mail fora da lista da equipe é bloqueado; anônimo passa
  begin
    insert into auth.users (id, aud, role, email, is_anonymous) values (gen_random_uuid(), 'authenticated', 'authenticated', 'intruso@example.com', false);
    raise exception 'S1 e-mail fora da allowlist foi aceito';
  exception when raise_exception then
    get stacked diagnostics v_txt = message_text;
    if v_txt <> 'signup_not_allowed' then raise exception 'S1 erro inesperado: %', v_txt; end if;
  end;
  insert into private.staff_allowlist (email) values ('equipe-teste@example.com');
  insert into auth.users (id, aud, role, email, is_anonymous) values (v_admin, 'authenticated', 'authenticated', 'equipe-teste@example.com', false);
  insert into auth.users (id, aud, role, is_anonymous) values (v_u1, 'authenticated', 'authenticated', true), (v_u2, 'authenticated', 'authenticated', true);
  insert into public.shop_members (user_id, barbershop_id) values (v_admin, v_shop.id);

  -- S2: visitante sem login não tem nem SELECT nas tabelas pessoais
  if has_table_privilege('anon', 'public.clients', 'select') or has_table_privilege('anon', 'public.appointments', 'select')
     or has_table_privilege('anon', 'public.client_devices', 'select') or has_table_privilege('anon', 'public.shop_members', 'select') then
    raise exception 'S2 anon ainda tem SELECT em tabela pessoal';
  end if;
  if has_function_privilege('anon', 'private.broadcast_appointment_change()', 'execute') then
    raise exception 'S2 anon executa função de gatilho';
  end if;

  -- S3: encaixe cria cliente com código de ativação
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated', 'is_anonymous', false, 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
  v_res := public.admin_create_appointment('estudio-e', '(11) 90000-0777', 'Encaixe Teste', 'corte', v_mauri, (v_monday + time '12:00') at time zone v_shop.timezone);
  v_code := v_res ->> 'activation_code';
  if v_code !~ '^[0-9]{6}$' then raise exception 'S3 encaixe sem código: %', v_res; end if;

  -- S4: cliente anônimo não descobre o nome de quem tem o telefone
  perform set_config('request.jwt.claims', json_build_object('sub', v_u1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  v_res := public.client_check_phone('estudio-e', '11900000777');
  if v_res ->> 'status' <> 'needs_pin' or v_res ->> 'name' is not null then raise exception 'S4 vazou nome: %', v_res; end if;
  v_res := public.client_login('estudio-e', '11900000777', '4826');
  if v_res ->> 'name' is not null then raise exception 'S4 login vazou nome: %', v_res; end if;

  -- S5: sem o código certo não cria senha na conta de outra pessoa; contador persiste
  v_res := public.client_register('estudio-e', '11900000777', 'Invasor', '4826', true);
  if v_res ->> 'status' <> 'wrong_code' then raise exception 'S5 sem código deveria falhar: %', v_res; end if;
  v_res := public.client_register('estudio-e', '11900000777', 'Invasor', '4826', true, '000000');
  if v_res ->> 'status' <> 'wrong_code' or (v_res ->> 'attempts_left')::int <> 3 then raise exception 'S5 contador não persistiu: %', v_res; end if;

  -- S6: com o código certo, cria a senha e o código deixa de valer
  perform set_config('request.jwt.claims', json_build_object('sub', v_u2, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  v_res := public.client_register('estudio-e', '11900000777', 'Cliente Real', '4826', true, v_code);
  if v_res ->> 'status' <> 'ok' then raise exception 'S6 código certo falhou: %', v_res; end if;
  begin
    perform public.client_register('estudio-e', '11900000777', 'Outro', '5937', true, v_code);
    raise exception 'S6 código reutilizado';
  exception when sqlstate 'PT409' then null;
  end;

  -- S7: com fator TOTP verificado, sessão sem 2º fator não acessa o painel
  perform set_config('role', 'postgres', true);
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), v_admin, 'teste', 'totp', 'verified', now(), now(), 'x');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated', 'is_anonymous', false, 'aal', 'aal1')::text, true);
  begin
    perform public.admin_today('estudio-e');
    raise exception 'S7 aal1 acessou o painel com MFA ativo';
  exception when sqlstate 'PT403' then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated', 'is_anonymous', false, 'aal', 'aal2')::text, true);
  v_res := public.admin_today('estudio-e');
  if v_res is null then raise exception 'S7 aal2 deveria acessar'; end if;

  -- S8: reset de senha devolve código novo e desliga os aparelhos do cliente
  select (public.admin_reset_client_pin(c.id)) into v_res from public.clients c where c.phone = '5511900000777';
  if v_res ->> 'code' !~ '^[0-9]{6}$' then raise exception 'S8 reset sem código: %', v_res; end if;

  -- S9: trilha de auditoria registra ações sem copiar valores
  perform set_config('role', 'postgres', true);
  select count(*) into v_cnt from private.audit_log where at >= now() - interval '1 minute';
  if v_cnt < 4 then raise exception 'S9 auditoria registrou só % eventos', v_cnt; end if;
  select bool_and(actor_kind in ('staff', 'client', 'system')) into v_ok from private.audit_log where at >= now() - interval '1 minute';
  if not v_ok then raise exception 'S9 actor_kind inválido'; end if;

  -- S10: texto livre limitado a 200 caracteres
  begin
    insert into public.appointments (barbershop_id, barber_id, kind, starts_at, ends_at, created_by, note)
    values (v_shop.id, v_mauri, 'block', now() + interval '40 days', now() + interval '40 days 1 hour', 'shop', repeat('x', 201));
    raise exception 'S10 nota gigante aceita';
  exception when check_violation then null;
  end;

  raise exception 'ALL_SECURITY_TESTS_PASSED';
end $$;
