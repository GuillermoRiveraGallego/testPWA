-- =====================================================================================
-- mysterPou · Verificación de las cacas con monedas. Transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/poops_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-0000000000c9', 'verificacion-c9@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.create_my_pet('Caquitas');
  assert r -> 'poops' -> 'thresholds' = '[55, 35, 15]'::jsonb or
    r -> 'poops' -> 'thresholds' = '[55.000, 35.000, 15.000]'::jsonb, 'Umbrales en la respuesta';
  assert (r -> 'poops' ->> 'coins')::int = 3, 'Monedas por caca en la respuesta';
  assert r -> 'poops' -> 'collected' = '[]'::jsonb, 'Ninguna recogida';
  r := public.collect_poop(0, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'no_poop', 'Limpia: no hay cacas';
  assert (r -> 'pet' ->> 'coins')::int = 100, 'Sin monedas';
  r := public.collect_poop(-1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'no_poop', 'Índice negativo';
  r := public.collect_poop(7, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'no_poop', 'Índice fuera de rango';
end;
$$;

-- Sucia (higiene 50): solo hay una caca.
reset role;
update public.pets set hygiene = 50 where user_id = '00000000-0000-4000-8000-0000000000c9';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.collect_poop(0, '70000000-0000-4000-8000-000000000001');
  assert (r -> 'result' ->> 'ok')::boolean, 'Recoge la primera caca';
  assert (r -> 'result' -> 'effects' ->> 'coins')::int = 3, 'Da 3 monedas';
  assert (r -> 'pet' ->> 'coins')::int = 103, 'Se suman las monedas';
  assert r -> 'poops' -> 'collected' = '[0]'::jsonb, 'Queda recogida';

  r := public.collect_poop(0, '70000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean and (r -> 'pet' ->> 'coins')::int = 103, 'Reintento: no paga dos veces';
  r := public.collect_poop(0, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_collected', 'No se cobra dos veces la misma caca';
  assert (r -> 'pet' ->> 'coins')::int = 103, 'Sigue con 103';
  r := public.collect_poop(1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'no_poop', 'Con higiene 50 no hay segunda caca';
end;
$$;

-- Muy sucia (higiene 10): las otras dos también se pueden recoger; la primera sigue recogida.
reset role;
update public.pets set hygiene = 10 where user_id = '00000000-0000-4000-8000-0000000000c9';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.collect_poop(0, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_collected', 'Al ensuciarse más, la primera no vuelve a pagar';
  r := public.collect_poop(1, gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Segunda caca';
  r := public.collect_poop(2, gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Tercera caca';
  assert (r -> 'pet' ->> 'coins')::int = 109, 'Tres cacas = 9 monedas';
  assert r -> 'poops' -> 'collected' = '[0, 1, 2]'::jsonb, 'Las tres recogidas';

  -- El baño las olvida: pueden volver a salir y a pagarse.
  r := public.wash_pet(gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Se baña';
  assert r -> 'poops' -> 'collected' = '[]'::jsonb, 'Tras el baño no queda ninguna recogida';
end;
$$;

reset role;
update public.pets set hygiene = 50 where user_id = '00000000-0000-4000-8000-0000000000c9';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb := public.collect_poop(0, gen_random_uuid());
begin
  assert (r -> 'result' ->> 'ok')::boolean, 'Al volver a ensuciarse, la caca vuelve a pagar';
end;
$$;

-- Permisos: sin sesión no se puede; las funciones internas no son accesibles.
reset role;
do $$
begin
  assert not has_function_privilege('anon', 'public.collect_poop(integer, uuid)', 'execute'), 'anon no recoge cacas';
  assert has_function_privilege('authenticated', 'public.collect_poop(integer, uuid)', 'execute'), 'authenticated sí';
  assert not has_function_privilege('authenticated', 'private.poops_due_mask(numeric, numeric[])', 'execute'), 'Máscara privada';
end;
$$;

rollback;

select 'Cacas: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
