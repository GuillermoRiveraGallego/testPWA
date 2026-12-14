-- =====================================================================================
-- mysterPou · Fase 8 — Minijuegos, monedas y progresión
-- =====================================================================================
--
-- Las partidas se juegan en el cliente, pero las recompensas las decide el servidor:
--
-- * `start_minigame` abre una SESIÓN (id aleatorio, de un solo uso) y gasta la energía de la
--   partida. Solo hay una sesión activa por jugador: empezar otra abandona la anterior.
-- * `finish_minigame` cierra la sesión con la puntuación. El servidor:
--     - comprueba que la sesión es suya, sigue activa y no ha caducado;
--     - rechaza puntuaciones imposibles para el tiempo jugado (ritmo máximo de puntos por segundo
--       de cada juego + un margen);
--     - no da recompensa a partidas demasiado cortas;
--     - calcula monedas y experiencia con las reglas del juego, con tope por partida y tope DIARIO
--       (últimas 24 h), y suma felicidad y un poco de ejercicio (baja el peso);
--     - guarda el récord personal.
--   El cliente nunca envía monedas ni experiencia, solo la puntuación.
-- * Progresión: experiencia → niveles con la curva central (`private.level_progress`) y monedas
--   por cada nivel.
--
-- Equilibrio: `private.minigame_rules` (por juego) y `private.game_settings` (topes diarios).
-- Migración idempotente y no destructiva.
-- =====================================================================================

alter table private.game_settings
  add column if not exists minigame_daily_coin_cap integer not null default 400,
  add column if not exists minigame_daily_experience_cap integer not null default 300,
  -- Margen (s) tras la duración máxima de un juego antes de que la sesión caduque.
  add column if not exists minigame_grace_seconds integer not null default 120;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'game_settings_phase8_ranges' and conrelid = 'private.game_settings'::regclass
  ) then
    alter table private.game_settings add constraint game_settings_phase8_ranges check (
      minigame_daily_coin_cap between 0 and 100000
      and minigame_daily_experience_cap between 0 and 100000
      and minigame_grace_seconds between 0 and 3600
    );
  end if;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Reglas de cada minijuego (privadas)
-- -------------------------------------------------------------------------------------
create table if not exists private.minigame_rules (
  game text primary key,
  name text not null,
  energy_cost numeric(6, 3) not null default 6,
  happiness_reward numeric(6, 3) not null default 6,
  weight_loss numeric(6, 3) not null default 0.04,
  -- Duración mínima con recompensa y máxima de una partida (s).
  min_seconds integer not null default 8,
  max_seconds integer not null default 900,
  -- Puntuación máxima creíble = max_points_per_second × segundos + points_allowance.
  max_points_per_second numeric(8, 3) not null,
  points_allowance integer not null default 100,
  -- Monedas = puntos × coins_per_point (tope max_coins). Experiencia = base + puntos × por_punto.
  coins_per_point numeric(8, 5) not null,
  max_coins integer not null default 40,
  experience_base integer not null default 2,
  experience_per_point numeric(8, 5) not null,
  max_experience integer not null default 25,
  active boolean not null default true,

  constraint minigame_rules_game_format check (game ~ '^[a-z]{2,20}$'),
  constraint minigame_rules_ranges check (
    energy_cost between 0 and 100 and happiness_reward between 0 and 100
    and weight_loss between 0 and 5 and min_seconds >= 0 and max_seconds > min_seconds
    and max_points_per_second > 0 and points_allowance >= 0
    and coins_per_point >= 0 and max_coins >= 0
    and experience_base >= 0 and experience_per_point >= 0 and max_experience >= 0
  )
);
alter table private.minigame_rules enable row level security;
revoke all on table private.minigame_rules from public, anon, authenticated;

insert into private.minigame_rules
  (game, name, max_points_per_second, points_allowance, coins_per_point, experience_per_point)
values
  -- Memoria: +10 a +30 por pareja y bonus de tiempo al terminar cada ronda (~400 puntos = 26 monedas).
  ('memory', 'Memoria', 30, 150, 0.0667, 0.04),
  -- Atrapa la comida: 1–5 puntos por alimento (~100 puntos = 20 monedas).
  ('catch', 'Atrapa la comida', 6, 40, 0.2, 0.12),
  -- Saltos: 10 puntos por segundo corriendo y +25 por estrella (~600 puntos = 20 monedas).
  ('jump', 'Saltos', 16, 80, 0.034, 0.02)
on conflict (game) do nothing;

-- -------------------------------------------------------------------------------------
-- Sesiones y récords
-- -------------------------------------------------------------------------------------
create table if not exists public.minigame_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null references private.minigame_rules (game),
  status text not null default 'active',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer,
  coins_awarded integer not null default 0,
  experience_awarded integer not null default 0,

  constraint minigame_sessions_status check (status in ('active', 'finished', 'abandoned', 'expired', 'rejected')),
  constraint minigame_sessions_score check (score is null or score between 0 and 10000000),
  constraint minigame_sessions_rewards check (coins_awarded >= 0 and experience_awarded >= 0)
);
create index if not exists minigame_sessions_user_started_idx on public.minigame_sessions (user_id, started_at desc);
create index if not exists minigame_sessions_game_idx on public.minigame_sessions (game);

alter table public.minigame_sessions enable row level security;
drop policy if exists "minigame_sessions_select_own" on public.minigame_sessions;
create policy "minigame_sessions_select_own" on public.minigame_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.minigame_sessions from public, anon, authenticated;
grant select on table public.minigame_sessions to authenticated;

create table if not exists public.minigame_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null references private.minigame_rules (game),
  best_score integer not null default 0,
  plays integer not null default 0,
  best_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, game),
  constraint minigame_records_values check (best_score >= 0 and plays >= 0)
);
create index if not exists minigame_records_game_idx on public.minigame_records (game);

alter table public.minigame_records enable row level security;
drop policy if exists "minigame_records_select_own" on public.minigame_records;
create policy "minigame_records_select_own" on public.minigame_records
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.minigame_records from public, anon, authenticated;
grant select on table public.minigame_records to authenticated;

-- -------------------------------------------------------------------------------------
-- Respuesta común: se añaden récords, reglas visibles de los juegos y lo ganado hoy
-- -------------------------------------------------------------------------------------
create or replace function private.pet_payload(
  p public.pets,
  s private.game_settings,
  p_now timestamptz,
  p_extra jsonb default '{}'::jsonb
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'pet', jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'weight', round(p.weight, 3),
      'hunger', p.hunger,
      'hygiene', p.hygiene,
      'happiness', p.happiness,
      'energy', p.energy,
      'level', p.level,
      'experience', p.experience,
      'coins', p.coins,
      'created_at', p.created_at,
      'updated_at', p.updated_at,
      'last_interaction_at', p.last_interaction_at,
      'sleeping_since_ms', case
        when p.sleeping_since is null then null
        else floor(extract(epoch from p.sleeping_since) * 1000)::bigint
      end,
      'revision', p.revision
    ),
    'server_now_ms', floor(extract(epoch from p_now) * 1000)::bigint,
    'next_level_experience', private.experience_to_next(p.level, s),
    'max_level', s.max_level,
    'level_up_coins_next', s.level_up_coins_base + s.level_up_coins_per_level * (p.level + 1),
    'decay_per_hour', jsonb_build_object(
      'hunger', s.hunger_decay_per_hour,
      'hygiene', s.hygiene_decay_per_hour,
      'happiness', s.happiness_decay_per_hour,
      'energy', s.energy_decay_per_hour
    ),
    'weight_rules', jsonb_build_object(
      'min', s.weight_min,
      'max', s.weight_max,
      'ideal', s.weight_ideal,
      'loss_per_hour', s.weight_loss_per_hour
    ),
    'sleep_rules', jsonb_build_object(
      'energy_per_hour', s.sleep_energy_per_hour,
      'decay_factor', s.sleep_decay_factor,
      'max_energy_to_sleep', s.sleep_max_energy
    ),
    'feed_full_threshold', s.feed_full_threshold,
    'pet_reward', jsonb_build_object(
      'amount', s.pet_happiness_reward,
      'cooldown_seconds', s.pet_cooldown_seconds,
      'available_at_ms', case
        when p.last_petted_at is null then null
        else floor(extract(epoch from p.last_petted_at + make_interval(secs => s.pet_cooldown_seconds)) * 1000)::bigint
      end
    ),
    'inventory', coalesce(
      (
        select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'quantity', i.quantity) order by i.item_id)
        from public.inventory_items i
        where i.user_id = p.user_id and i.quantity > 0
      ),
      '[]'::jsonb
    ),
    'records', coalesce(
      (
        select jsonb_object_agg(r.game, jsonb_build_object('best', r.best_score, 'plays', r.plays))
        from public.minigame_records r
        where r.user_id = p.user_id
      ),
      '{}'::jsonb
    ),
    'minigames', coalesce(
      (
        select jsonb_object_agg(m.game, jsonb_build_object(
          'name', m.name,
          'energy_cost', m.energy_cost,
          'max_coins', m.max_coins,
          'max_experience', m.max_experience
        ))
        from private.minigame_rules m
        where m.active
      ),
      '{}'::jsonb
    ),
    'minigame_today', (
      select jsonb_build_object(
        'coins', coalesce(sum(g.coins_awarded), 0),
        'experience', coalesce(sum(g.experience_awarded), 0),
        'coin_cap', s.minigame_daily_coin_cap,
        'experience_cap', s.minigame_daily_experience_cap
      )
      from public.minigame_sessions g
      where g.user_id = p.user_id and g.status = 'finished' and g.finished_at > p_now - interval '24 hours'
    )
  ) || coalesce(p_extra, '{}'::jsonb);
$$;

revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;

-- -------------------------------------------------------------------------------------
-- RPC
-- -------------------------------------------------------------------------------------

-- Empezar una partida. Motivos de rechazo: unknown_game, sleeping, too_tired.
create or replace function public.start_minigame(p_game text, p_request_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_now timestamptz := now();
  v_settings private.game_settings;
  v_rules private.minigame_rules;
  v_pet public.pets;
  v_previous jsonb;
  v_reason text;
  v_energy_before numeric;
  v_session public.minigame_sessions;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'start-minigame');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  select * into v_rules from private.minigame_rules where game = p_game and active;
  if not found then
    v_reason := 'unknown_game';
  elsif v_pet.sleeping_since is not null then
    v_reason := 'sleeping';
  elsif v_pet.energy < v_rules.energy_cost then
    v_reason := 'too_tired';
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'start-minigame', 'ok', false, 'reason', v_reason, 'game', p_game)));
  end if;

  -- Una sola partida activa por jugador.
  update public.minigame_sessions
  set status = 'abandoned', finished_at = v_now
  where user_id = v_uid and status = 'active';

  v_energy_before := v_pet.energy;
  v_pet.energy := greatest(0, v_pet.energy - v_rules.energy_cost);
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  insert into public.minigame_sessions (user_id, game, started_at)
  values (v_uid, v_rules.game, v_now)
  returning * into v_session;

  v_result := jsonb_build_object(
    'action', 'start-minigame', 'ok', true,
    'session_id', v_session.id,
    'game', v_rules.game,
    'started_at_ms', floor(extract(epoch from v_session.started_at) * 1000)::bigint,
    'expires_at_ms', floor(extract(epoch from v_session.started_at
      + make_interval(secs => v_rules.max_seconds + v_settings.minigame_grace_seconds)) * 1000)::bigint,
    'effects', jsonb_build_object('energy', round(v_pet.energy - v_energy_before, 3))
  );
  perform private.remember_request(v_uid, p_request_id, 'start-minigame', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

-- Terminar una partida con su puntuación. Motivos de rechazo: invalid_session (no es suya, no
-- existe o ya se usó), expired, implausible_score. Las recompensas las calcula el servidor.
create or replace function public.finish_minigame(p_session_id uuid, p_score integer, p_request_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_now timestamptz := now();
  v_settings private.game_settings;
  v_rules private.minigame_rules;
  v_pet public.pets;
  v_before public.pets;
  v_session public.minigame_sessions;
  v_previous jsonb;
  v_elapsed numeric;
  v_rewarded boolean;
  v_coins integer := 0;
  v_experience integer := 0;
  v_raw_coins integer := 0;
  v_raw_experience integer := 0;
  v_coins_today integer;
  v_experience_today integer;
  v_old_best integer;
  v_progress record;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'finish-minigame');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if p_score is null or p_score < 0 or p_score > 10000000 then
    raise exception 'invalid_score' using errcode = '22023';
  end if;

  select * into v_session from public.minigame_sessions
  where id = p_session_id and user_id = v_uid
  for update;
  if not found or v_session.status <> 'active' then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'finish-minigame', 'ok', false, 'reason', 'invalid_session')));
  end if;

  select * into v_rules from private.minigame_rules where game = v_session.game;
  v_elapsed := extract(epoch from (v_now - v_session.started_at));

  if v_elapsed > v_rules.max_seconds + v_settings.minigame_grace_seconds then
    update public.minigame_sessions set status = 'expired', finished_at = v_now where id = v_session.id;
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'finish-minigame', 'ok', false, 'reason', 'expired', 'game', v_session.game)));
  end if;

  if p_score > floor(v_rules.max_points_per_second * v_elapsed) + v_rules.points_allowance then
    update public.minigame_sessions
    set status = 'rejected', finished_at = v_now, score = p_score
    where id = v_session.id;
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'finish-minigame', 'ok', false, 'reason', 'implausible_score', 'game', v_session.game)));
  end if;

  v_before := v_pet;
  v_rewarded := v_elapsed >= v_rules.min_seconds;
  if v_rewarded then
    v_raw_coins := least(v_rules.max_coins, floor(p_score * v_rules.coins_per_point)::integer);
    v_raw_experience := least(
      v_rules.max_experience,
      v_rules.experience_base + floor(p_score * v_rules.experience_per_point)::integer
    );
    select coalesce(sum(coins_awarded), 0), coalesce(sum(experience_awarded), 0)
    into v_coins_today, v_experience_today
    from public.minigame_sessions
    where user_id = v_uid and status = 'finished' and finished_at > v_now - interval '24 hours';
    v_coins := greatest(0, least(v_raw_coins, v_settings.minigame_daily_coin_cap - v_coins_today));
    v_experience := greatest(0, least(v_raw_experience, v_settings.minigame_daily_experience_cap - v_experience_today));

    v_pet.happiness := least(100, v_pet.happiness + v_rules.happiness_reward);
    v_pet.weight := greatest(least(v_pet.weight, v_settings.weight_min), v_pet.weight - v_rules.weight_loss);
  end if;

  select * into v_progress
  from private.level_progress(v_pet.level, v_pet.experience, v_experience, v_settings);
  v_pet.level := v_progress.new_level;
  v_pet.experience := v_progress.new_experience;
  v_pet.coins := v_pet.coins + v_coins + v_progress.coins_awarded;
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  update public.minigame_sessions
  set status = 'finished', finished_at = v_now, score = p_score,
      coins_awarded = v_coins, experience_awarded = v_experience
  where id = v_session.id;

  select best_score into v_old_best from public.minigame_records
  where user_id = v_uid and game = v_session.game;
  insert into public.minigame_records (user_id, game, best_score, plays, best_at, updated_at)
  values (v_uid, v_session.game, p_score, 1, v_now, v_now)
  on conflict (user_id, game) do update
  set plays = public.minigame_records.plays + 1,
      best_score = greatest(public.minigame_records.best_score, excluded.best_score),
      best_at = case
        when excluded.best_score > public.minigame_records.best_score then excluded.best_at
        else public.minigame_records.best_at
      end,
      updated_at = excluded.updated_at;

  v_result := jsonb_build_object(
    'action', 'finish-minigame', 'ok', true,
    'game', v_session.game,
    'score', p_score,
    'rewarded', v_rewarded,
    'new_record', p_score > 0 and p_score > coalesce(v_old_best, 0),
    'best', greatest(p_score, coalesce(v_old_best, 0)),
    'daily_capped', v_coins < v_raw_coins or v_experience < v_raw_experience,
    'effects', jsonb_build_object(
      'coins', v_coins,
      'experience', v_experience,
      'happiness', round(v_pet.happiness - v_before.happiness, 3),
      'weight', round(v_pet.weight - v_before.weight, 3)
    ),
    'level_ups', v_progress.level_ups,
    'level_up_coins', v_progress.coins_awarded
  );
  perform private.remember_request(v_uid, p_request_id, 'finish-minigame', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

revoke all on function public.start_minigame(text, uuid) from public, anon;
revoke all on function public.finish_minigame(uuid, integer, uuid) from public, anon;
grant execute on function public.start_minigame(text, uuid) to authenticated;
grant execute on function public.finish_minigame(uuid, integer, uuid) to authenticated;

notify pgrst, 'reload schema';
