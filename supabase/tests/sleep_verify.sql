-- =====================================================================================
-- mysterPou · Verificación de la fase 7 (dormir). Transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/sleep_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-0000000000f1', 'verificacion-f@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  perform public.create_my_pet('Dormilona');
  r := public.sleep_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_tired', 'Con la energía llena no tiene sueño';
  assert (r -> 'pet' ->> 'sleeping_since_ms') is null, 'Sigue despierta';
  assert (r -> 'sleep_rules' ->> 'energy_per_hour')::numeric = 12.5, 'Reglas del sueño en la respuesta';
end;
$$;

reset role;
update public.pets set energy = 30, hunger = 50, happiness = 60
where user_id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.sleep_pet('40000000-0000-4000-8000-000000000001');
  assert (r -> 'result' ->> 'ok')::boolean, 'Cansada: se duerme';
  assert (r -> 'pet' ->> 'sleeping_since_ms') is not null, 'Guarda la hora a la que se durmió';
  r := public.sleep_pet('40000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean, 'Reintento idempotente';
  r := public.sleep_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_sleeping', 'Ya está dormida';

  -- Acciones incompatibles.
  r := public.feed_pet('apple', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'sleeping', 'Dormida no come';
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":3}]', 'No gasta comida';
  r := public.wash_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'sleeping', 'Dormida no se baña';
  r := public.pet_my_pet();
  assert not (r ->> 'rewarded')::boolean, 'Dormida, las caricias no dan recompensa';
end;
$$;

-- Han pasado 2 horas durmiendo (con la app cerrada).
reset role;
update public.pets
set sleeping_since = now() - interval '2 hours', last_stats_update_at = now() - interval '2 hours'
where user_id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);

do $$
declare
  r jsonb := public.get_my_pet();
begin
  assert (r -> 'pet' ->> 'energy')::numeric = 30 + 2 * 12.5, 'Recupera 12,5 de energía por hora';
  assert (r -> 'pet' ->> 'hunger')::numeric = 50 - 2 * 4 * 0.5, 'Dormida, el hambre baja a la mitad de ritmo';
  assert (r -> 'pet' ->> 'sleeping_since_ms') is not null, 'Sigue durmiendo';

  r := public.wake_pet('40000000-0000-4000-8000-000000000002');
  assert (r -> 'result' ->> 'ok')::boolean, 'Se despierta';
  assert (r -> 'result' ->> 'slept_minutes')::int = 120, 'Ha dormido 120 minutos';
  assert (r -> 'pet' ->> 'sleeping_since_ms') is null, 'Despierta';
  assert (r -> 'pet' ->> 'energy')::numeric = 55, 'Conserva la energía recuperada';
  r := public.wake_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_sleeping', 'Ya estaba despierta';
end;
$$;

-- Despertar automático: se duerme con 80 de energía y pasan 10 h. Se llena en 1,6 h y luego
-- pasa 8,4 h despierta.
reset role;
update public.pets
set energy = 80, hunger = 100, sleeping_since = now() - interval '10 hours',
    last_stats_update_at = now() - interval '10 hours'
where user_id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);

do $$
declare
  r jsonb := public.get_my_pet();
begin
  assert (r -> 'pet' ->> 'sleeping_since_ms') is null, 'Se despierta sola con la energía llena';
  assert (r -> 'pet' ->> 'energy')::numeric = 100 - 3.5 * 8.4, 'Desde que se despertó, la energía baja';
  assert (r -> 'pet' ->> 'hunger')::numeric = 100 - 4 * 0.5 * 1.6 - 4 * 8.4, 'Hambre por tramos';
  r := public.wake_pet(gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_sleeping', 'No hace falta despertarla';
end;
$$;

rollback;

select 'Fase 7: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
