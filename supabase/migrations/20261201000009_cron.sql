-- 9. Limpezas automáticas (pg_cron, horário UTC)
select cron.schedule('limpa-anonimos-sem-vinculo', '0 7 * * *', $$
  delete from auth.users u
  where u.is_anonymous and u.created_at < now() - interval '30 days'
    and not exists (select 1 from public.client_devices d where d.user_id = u.id);
$$);
select cron.schedule('limpa-aparelhos-inativos', '10 7 * * *', $$
  delete from auth.users u
  where u.is_anonymous and exists (
    select 1 from public.client_devices d
    where d.user_id = u.id and d.last_seen_at < now() - interval '180 days');
$$);
select cron.schedule('limpa-rate-limits', '20 * * * *', $$
  delete from private.rate_limits where window_start < now() - interval '2 days';
$$);
