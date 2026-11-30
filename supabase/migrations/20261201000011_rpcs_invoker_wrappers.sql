-- 11. Advisors: as implementações security definer vão para o schema private
-- (fora da API) e o public fica só com invólucros security invoker.
do $$
declare
  r record;
  v_roles text;
  v_call text;
  v_n int;
  i int;
begin
  for r in
    select p.oid, p.proname, p.provolatile, p.proretset,
           pg_get_function_identity_arguments(p.oid) as ident,
           pg_get_function_arguments(p.oid) as args,
           pg_get_function_result(p.oid) as result,
           p.pronargs,
           has_function_privilege('anon', p.oid, 'execute') as anon_ok
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.proname in (
        'get_shop_config', 'get_available_slots', 'get_available_days',
        'client_check_phone', 'client_register', 'client_login', 'client_logout',
        'get_my_profile', 'book_appointment', 'cancel_my_appointment',
        'am_i_member', 'admin_today', 'admin_get_agenda', 'admin_create_appointment',
        'admin_cancel_appointment', 'admin_mark_no_show', 'admin_mark_reminder_sent',
        'admin_create_block', 'admin_delete_block', 'admin_search_clients', 'admin_get_client',
        'admin_update_client_name', 'admin_reset_client_pin', 'admin_anonymize_client', 'admin_metrics')
  loop
    v_roles := case when r.anon_ok then 'anon, authenticated' else 'authenticated' end;
    execute format('alter function public.%I(%s) set schema private', r.proname, r.ident);
    execute format('revoke all on function private.%I(%s) from public, anon, authenticated', r.proname, r.ident);
    execute format('grant execute on function private.%I(%s) to %s', r.proname, r.ident, v_roles);

    v_call := '';
    for i in 1 .. r.pronargs loop
      v_call := v_call || case when i > 1 then ', ' else '' end || '$' || i;
    end loop;

    execute format(
      'create function public.%I(%s) returns %s language sql %s security invoker set search_path = '''' as $f$ select %s private.%I(%s) $f$',
      r.proname, r.args, r.result,
      case r.provolatile when 's' then 'stable' when 'i' then 'immutable' else 'volatile' end,
      case when r.proretset then '* from' else '' end,
      r.proname, v_call);
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', r.proname, r.ident);
    execute format('grant execute on function public.%I(%s) to %s', r.proname, r.ident, v_roles);
  end loop;
end $$;
