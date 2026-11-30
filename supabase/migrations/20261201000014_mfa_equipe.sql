-- 14. Dois fatores (TOTP) para a equipe
-- Se o usuário da barbearia tem um fator verificado, o banco só libera o painel
-- quando a sessão está em AAL2 (senha + código do app autenticador).

create or replace function private.staff_aal_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f
                     where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function private.staff_aal_ok() from public, anon, authenticated;

create or replace function private.is_shop_member(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and auth.uid() is not null
     and exists (select 1 from public.shop_members m
                 where m.user_id = auth.uid() and m.barbershop_id = p_shop)
     and private.staff_aal_ok();
$$;

create or replace function private.is_any_shop_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.shop_members m where m.user_id = auth.uid())
     and private.staff_aal_ok();
$$;
