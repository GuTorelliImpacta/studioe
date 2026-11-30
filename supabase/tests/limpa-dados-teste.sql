-- Apaga os dados criados pelos testes de integração (telefones 55119xxxxxxxx de teste).
-- Rode no SQL Editor (ou via MCP execute_sql). Não afeta clientes reais.
begin;
delete from public.appointments a using public.clients c
where a.client_id = c.id and c.phone ~ '^55119[0-9]{5}[0-9]{3}$' and c.created_at > now() - interval '7 days'
  and c.name like 'Teste %';
delete from auth.users u using public.client_devices d, public.clients c
where d.user_id = u.id and d.client_id = c.id and u.is_anonymous and c.name like 'Teste %';
delete from public.clients where name like 'Teste %' and phone ~ '^55119';
delete from auth.users where is_anonymous and created_at > now() - interval '1 day'
  and not exists (select 1 from public.client_devices d where d.user_id = auth.users.id);
commit;
