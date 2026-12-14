-- =====================================================================================
-- mysterPou · Verificación de la fase 8 (minijuegos). Transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/minigames_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-0000000000a8', 'verificacion-g@mysterpou.test'),
  ('00000000-0000-4000-8000-0000000000b8', 'verificacion-h@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);

-- Empezar: gasta energía, una sola sesión activa.
create temporary table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

do $$
declare
  r jsonb;
begin
  perform public.create_my_pet('Jugona');
  r := public.start_minigame('ajedrez', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'unknown_game', 'Juego desconocido';

  r := public.start_minigame('memory', '50000000-0000-4000-8000-000000000001');
  assert (r -> 'result' ->> 'ok')::boolean, 'Empieza la partida';
  assert (r -> 'pet' ->> 'energy')::numeric = 94, 'Gasta 6 de energía';
  assert (r -> 'minigames' -> 'memory' ->> 'energy_cost')::numeric = 6, 'Reglas visibles para el cliente';
  insert into ids values ('first', (r -> 'result' ->> 'session_id')::uuid);

  r := public.start_minigame('memory', '50000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean and (r -> 'pet' ->> 'energy')::numeric = 94, 'Reintento: no gasta otra vez';

  r := public.start_minigame('catch', gen_random_uuid());
  insert into ids values ('second', (r -> 'result' ->> 'session_id')::uuid);
  r := public.finish_minigame((select id from ids where name = 'first'), 10, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'invalid_session', 'Empezar otra abandona la anterior';
end;
$$;

-- Demasiado corta: sin recompensa (now() es fijo dentro de la transacción: 0 s jugados).
do $$
declare
  r jsonb := public.finish_minigame((select id from ids where name = 'second'), 0, gen_random_uuid());
begin
  assert (r -> 'result' ->> 'ok')::boolean and not (r -> 'result' ->> 'rewarded')::boolean, 'Partida demasiado corta';
  assert (r -> 'result' -> 'effects' ->> 'coins')::int = 0, 'Sin monedas';
  assert (r -> 'records' -> 'catch' ->> 'plays')::int = 1, 'Cuenta como jugada';
  r := public.finish_minigame((select id from ids where name = 'second'), 0, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'invalid_session', 'Una sesión no se puede usar dos veces';
end;
$$;

-- Puntuación imposible para el tiempo jugado (10 s de Memoria: máximo 30 × 10 + 150 = 450).
do $$
declare
  r jsonb := public.start_minigame('memory', gen_random_uuid());
begin
  insert into ids values ('cheat', (r -> 'result' ->> 'session_id')::uuid);
end;
$$;
reset role;
update public.minigame_sessions set started_at = now() - interval '10 seconds'
where id = (select id from ids where name = 'cheat');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.finish_minigame((select id from ids where name = 'cheat'), 5000, gen_random_uuid());
begin
  assert r -> 'result' ->> 'reason' = 'implausible_score', 'Puntuación imposible rechazada';
  assert (r -> 'pet' ->> 'coins')::int = 100, 'Sin recompensa';
  assert coalesce((r -> 'records' -> 'memory' ->> 'best')::int, 0) = 0, 'No cuenta para el récord';
end;
$$;

-- Partida normal: 2 minutos, 400 puntos.
do $$
declare
  r jsonb := public.start_minigame('memory', gen_random_uuid());
begin
  insert into ids values ('legit', (r -> 'result' ->> 'session_id')::uuid);
end;
$$;
reset role;
update public.minigame_sessions set started_at = now() - interval '120 seconds'
where id = (select id from ids where name = 'legit');
update public.pets set happiness = 50 where user_id = '00000000-0000-4000-8000-0000000000a8';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.finish_minigame((select id from ids where name = 'legit'), 400, '60000000-0000-4000-8000-000000000001');
begin
  assert (r -> 'result' ->> 'ok')::boolean and (r -> 'result' ->> 'rewarded')::boolean, 'Partida con recompensa';
  assert (r -> 'result' -> 'effects' ->> 'coins')::int = 26, 'Monedas = floor(400 × 0,0667) = 26';
  assert (r -> 'result' -> 'effects' ->> 'experience')::int = 18, 'Experiencia = 2 + floor(400 × 0,04) = 18';
  assert (r -> 'pet' ->> 'coins')::int = 126, 'Se suman las monedas';
  assert (r -> 'pet' ->> 'happiness')::numeric = 56, 'Jugar da felicidad';
  assert (r -> 'pet' ->> 'weight')::numeric = 4.96, 'El ejercicio baja el peso';
  assert (r -> 'result' ->> 'new_record')::boolean and (r -> 'records' -> 'memory' ->> 'best')::int = 400, 'Récord personal';
  assert (r -> 'minigame_today' ->> 'coins')::int = 26, 'Lo ganado hoy';

  r := public.finish_minigame((select id from ids where name = 'legit'), 400, '60000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean and (r -> 'pet' ->> 'coins')::int = 126, 'Reintento: no paga dos veces';
  r := public.finish_minigame((select id from ids where name = 'legit'), 400, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'invalid_session', 'La sesión ya se usó';
end;
$$;

-- Tope diario: ya ha ganado 390 monedas hoy; la siguiente partida solo da 10.
reset role;
insert into public.minigame_sessions (user_id, game, status, started_at, finished_at, score, coins_awarded, experience_awarded)
values ('00000000-0000-4000-8000-0000000000a8', 'catch', 'finished', now() - interval '1 hour', now() - interval '1 hour', 999, 364, 0);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.start_minigame('catch', gen_random_uuid());
begin
  insert into ids values ('capped', (r -> 'result' ->> 'session_id')::uuid);
end;
$$;
reset role;
update public.minigame_sessions set started_at = now() - interval '60 seconds'
where id = (select id from ids where name = 'capped');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.finish_minigame((select id from ids where name = 'capped'), 200, gen_random_uuid());
begin
  assert (r -> 'result' -> 'effects' ->> 'coins')::int = 10, 'Tope diario de monedas (400)';
  assert (r -> 'result' ->> 'daily_capped')::boolean, 'Se indica el tope';
end;
$$;

-- Caducada, dormida y cansada.
do $$
declare
  r jsonb := public.start_minigame('jump', gen_random_uuid());
begin
  insert into ids values ('old', (r -> 'result' ->> 'session_id')::uuid);
end;
$$;
reset role;
update public.minigame_sessions set started_at = now() - interval '2 hours'
where id = (select id from ids where name = 'old');
update public.pets set energy = 3 where user_id = '00000000-0000-4000-8000-0000000000a8';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare
  r jsonb;
begin
  r := public.finish_minigame((select id from ids where name = 'old'), 50, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'expired', 'Sesión caducada';
  r := public.start_minigame('jump', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'too_tired', 'Sin energía no juega';
  perform public.sleep_pet(gen_random_uuid());
  r := public.start_minigame('jump', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'sleeping', 'Dormida no juega';

  begin
    insert into public.minigame_sessions (user_id, game) values ('00000000-0000-4000-8000-0000000000a8', 'memory');
    assert false, 'No se pueden crear sesiones directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.minigame_records set best_score = 999999;
    assert false, 'No se pueden cambiar los récords';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from private.minigame_rules;
    assert false, 'Las reglas son privadas';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Otro jugador no puede usar ni ver las sesiones ajenas.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b8","role":"authenticated"}', true);
do $$
declare
  r jsonb;
begin
  perform public.create_my_pet('Otra');
  assert (select count(*) from public.minigame_sessions) = 0, 'No ve sesiones ajenas';
  assert (select count(*) from public.minigame_records) = 0, 'No ve récords ajenos';
  r := public.start_minigame('memory', gen_random_uuid());
  r := public.finish_minigame((select id from ids where name = 'legit'), 10, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'invalid_session', 'No puede usar una sesión ajena';
end;
$$;

reset role;
rollback;

select 'Fase 8: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
