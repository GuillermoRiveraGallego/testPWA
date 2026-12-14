-- =====================================================================================
-- mysterPou · Verificación del endurecimiento. Transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/hardening_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-0000000000e9', 'verificacion-k@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  -- Nombre con salto de línea y tabulador en los extremos: se normaliza (no error de restricción).
  r := public.create_my_pet(E'\tMichi\n');
  assert r -> 'pet' ->> 'name' = 'Michi', 'Nombre normalizado';
  begin
    perform private.decayed_pet(null, null, now());
    assert false, 'El esquema privado no es accesible';
  exception when insufficient_privilege then null;
  end;

  -- Equipar lo que ya está puesto no escribe nada.
  perform public.buy_item('bow_pink', 1, gen_random_uuid());
  r := public.equip_item('bow_pink', gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Se pone el lazo';
  r := public.equip_item('bow_pink', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_equipped', 'Ya lo lleva puesto';
  assert (r -> 'pet' ->> 'revision')::int = 2, 'No escribe (revisión sin cambios)';
end;
$$;

-- Precisión: 0,3 s de deterioro ya no se pierden al redondear.
reset role;
update public.pets set hunger = 50, energy = 40, last_stats_update_at = now() - interval '0.3 seconds'
where user_id = '00000000-0000-4000-8000-0000000000e9';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e9","role":"authenticated"}', true);

create temporary table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

do $$
declare
  r jsonb;
begin
  r := public.start_minigame('memory', gen_random_uuid());
  insert into ids values ('game', (r -> 'result' ->> 'session_id')::uuid);
  assert (r -> 'pet' ->> 'hunger')::numeric < 50 and (r -> 'pet' ->> 'hunger')::numeric > 49.999,
    'Un deterioro de 0,3 s se guarda (no se redondea a 0)';

  -- Dormirse abandona la partida en curso.
  r := public.sleep_pet(gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Se duerme';
  r := public.finish_minigame((select id from ids where name = 'game'), 50, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'invalid_session', 'No se cobra una partida dormida';
end;
$$;

-- Registro acotado: 230 acciones de dormir/despertar dejan como mucho 200 peticiones guardadas.
do $$
begin
  for i in 1..115 loop
    perform public.wake_pet(gen_random_uuid());
    perform public.sleep_pet(gen_random_uuid());
  end loop;
end;
$$;
reset role;
do $$
begin
  assert (select count(*) from private.action_requests
          where user_id = '00000000-0000-4000-8000-0000000000e9') <= 200,
    'Como mucho 200 peticiones guardadas por jugador';
end;
$$;

rollback;

select 'Endurecimiento: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
