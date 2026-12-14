-- =====================================================================================
-- mysterPou · Verificación de la fase 6 (baño). Transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/hygiene_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-0000000000e1', 'verificacion-e@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  perform public.create_my_pet('Burbujas');
  r := public.wash_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_clean', 'Limpia: no se lava';
  assert (r -> 'pet' ->> 'revision')::int = 0, 'Limpia: no cambia nada';
end;
$$;

-- Sucia (higiene 40): baño completo con recompensa.
reset role;
update public.pets set hygiene = 40, happiness = 50
where user_id = '00000000-0000-4000-8000-0000000000e1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.wash_pet('30000000-0000-4000-8000-000000000001');
  assert (r -> 'result' ->> 'ok')::boolean and (r -> 'result' ->> 'rewarded')::boolean, 'Sucia: baño con recompensa';
  assert (r -> 'pet' ->> 'hygiene')::numeric = 100, 'Higiene al 100 %';
  assert (r -> 'result' -> 'effects' ->> 'hygiene')::numeric = 60, 'Recupera 60 de higiene';
  assert (r -> 'pet' ->> 'experience')::int = 4, 'Da 4 de experiencia';
  assert (r -> 'pet' ->> 'happiness')::numeric = 53, 'Da 3 de felicidad';

  r := public.wash_pet('30000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean and (r -> 'pet' ->> 'experience')::int = 4, 'Un reintento no da otra recompensa';

  r := public.wash_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_clean', 'Recién bañada no se vuelve a bañar';
  assert (r -> 'pet' ->> 'experience')::int = 4, 'Sin recompensa repetida';
end;
$$;

-- Casi limpia (higiene 95): se lava, pero sin recompensa (ganaría solo 5 puntos).
reset role;
update public.pets set hygiene = 95 where user_id = '00000000-0000-4000-8000-0000000000e1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);

do $$
declare
  r jsonb := public.wash_pet(gen_random_uuid());
begin
  assert (r -> 'result' ->> 'ok')::boolean and not (r -> 'result' ->> 'rewarded')::boolean, 'Casi limpia: sin recompensa';
  assert (r -> 'pet' ->> 'hygiene')::numeric = 100 and (r -> 'pet' ->> 'experience')::int = 4, 'Higiene al 100 % sin experiencia';
end;
$$;

reset role;
set local role anon;
do $$
begin
  begin
    perform public.wash_pet(gen_random_uuid());
    assert false, 'Sin sesión no se puede bañar';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

rollback;

select 'Fase 6: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
