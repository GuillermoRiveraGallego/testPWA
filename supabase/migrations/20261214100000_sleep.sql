-- =====================================================================================
-- mysterPou · Fase 7 — Dormir y recuperar energía
-- =====================================================================================
--
-- * `pets.sleeping_since`: hora del servidor a la que se durmió (null = despierta). Sigue
--   durmiendo aunque se cierre la app.
-- * Deterioro por tramos (`private.decayed_pet`):
--     - Dormida: la energía SUBE `sleep_energy_per_hour` y el resto de necesidades baja más despacio
--       (× `sleep_decay_factor`).
--     - En cuanto la energía llega a 100 se despierta sola y, desde ese momento, sigue como despierta.
--   Sigue siendo lineal por tramos con límites, así que aplicarlo por partes da lo mismo que de una
--   vez: el instante en que se llena la energía no cambia por consolidar antes.
-- * Mientras duerme no come, no se baña y las caricias no dan recompensa (lo comprueba el servidor).
--
-- Velocidad de la energía (revisada): despierta baja 3,5 puntos por hora (de 100 a 0 en ~28,5 h) y
-- dormida sube 12,5 por hora (de 0 a 100 en 8 h). Un día normal (16 h despierta, 8 h dormida) queda
-- equilibrado; jugar a los minijuegos gasta energía extra.
--
-- Migración idempotente y no destructiva (solo añade una columna que admite null).
-- =====================================================================================

alter table private.game_settings
  add column if not exists sleep_energy_per_hour numeric(6, 3) not null default 12.5,
  add column if not exists sleep_decay_factor numeric(4, 3) not null default 0.5,
  -- Con esta energía o más no tiene sueño.
  add column if not exists sleep_max_energy numeric(6, 3) not null default 90;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'game_settings_phase7_ranges' and conrelid = 'private.game_settings'::regclass
  ) then
    alter table private.game_settings add constraint game_settings_phase7_ranges check (
      sleep_energy_per_hour between 0 and 100
      and sleep_decay_factor between 0 and 1
      and sleep_max_energy between 0 and 100
    );
  end if;
end;
$$;

alter table public.pets add column if not exists sleeping_since timestamptz;

-- -------------------------------------------------------------------------------------
-- Deterioro con sueño
-- -------------------------------------------------------------------------------------
create or replace function private.decayed_pet(p public.pets, s private.game_settings, p_now timestamptz)
returns public.pets
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_hours numeric := greatest(0, extract(epoch from (p_now - p.last_stats_update_at)) / 3600.0);
  v_asleep numeric := 0;
  v_awake numeric;
  v_to_full numeric;
begin
  -- El metabolismo no cambia al dormir.
  p.weight := greatest(least(p.weight, s.weight_min), p.weight - s.weight_loss_per_hour * v_hours);

  if p.sleeping_since is not null then
    v_to_full := case
      when s.sleep_energy_per_hour > 0 then greatest(0, 100 - p.energy) / s.sleep_energy_per_hour
    end;
    v_asleep := case when v_to_full is null then v_hours else least(v_hours, v_to_full) end;
    p.hunger := greatest(0, least(100, p.hunger - s.hunger_decay_per_hour * s.sleep_decay_factor * v_asleep));
    p.hygiene := greatest(0, least(100, p.hygiene - s.hygiene_decay_per_hour * s.sleep_decay_factor * v_asleep));
    p.happiness := greatest(0, least(100, p.happiness - s.happiness_decay_per_hour * s.sleep_decay_factor * v_asleep));
    p.energy := greatest(0, least(100, p.energy + s.sleep_energy_per_hour * v_asleep));
    if v_hours > v_asleep then
      -- Se ha despertado sola con la energía llena.
      p.sleeping_since := null;
    end if;
  end if;

  v_awake := v_hours - v_asleep;
  if v_awake > 0 then
    p.hunger := greatest(0, least(100, p.hunger - s.hunger_decay_per_hour * v_awake));
    p.hygiene := greatest(0, least(100, p.hygiene - s.hygiene_decay_per_hour * v_awake));
    p.happiness := greatest(0, least(100, p.happiness - s.happiness_decay_per_hour * v_awake));
    p.energy := greatest(0, least(100, p.energy - s.energy_decay_per_hour * v_awake));
  end if;

  p.last_stats_update_at := greatest(p.last_stats_update_at, p_now);
  return p;
end;
$$;

create or replace function private.save_pet(p public.pets)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.pets
  set hunger = p.hunger,
      hygiene = p.hygiene,
      happiness = p.happiness,
      energy = p.energy,
      weight = p.weight,
      level = p.level,
      experience = p.experience,
      coins = p.coins,
      sleeping_since = p.sleeping_since,
      last_stats_update_at = p.last_stats_update_at,
      last_petted_at = p.last_petted_at,
      last_interaction_at = p.last_interaction_at,
      updated_at = p.updated_at,
      revision = p.revision
  where id = p.id;
$$;

-- Respuesta común: se añaden el sueño y sus reglas.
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
    )
  ) || coalesce(p_extra, '{}'::jsonb);
$$;

-- -------------------------------------------------------------------------------------
-- Dormir y despertar
-- -------------------------------------------------------------------------------------

-- Apagar la luz. Motivos de rechazo: already_sleeping, not_tired.
create or replace function public.sleep_pet(p_request_id uuid)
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
  v_pet public.pets;
  v_previous jsonb;
  v_reason text;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'sleep');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if v_pet.sleeping_since is not null then
    v_reason := 'already_sleeping';
  elsif v_pet.energy >= v_settings.sleep_max_energy then
    v_reason := 'not_tired';
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'sleep', 'ok', false, 'reason', v_reason)));
  end if;

  v_pet.sleeping_since := v_now;
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  v_result := jsonb_build_object('action', 'sleep', 'ok', true);
  perform private.remember_request(v_uid, p_request_id, 'sleep', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

-- Encender la luz. Motivo de rechazo: not_sleeping (ya estaba despierta, p. ej. se despertó sola).
create or replace function public.wake_pet(p_request_id uuid)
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
  v_pet public.pets;
  v_previous jsonb;
  v_minutes integer;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'wake');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if v_pet.sleeping_since is null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'wake', 'ok', false, 'reason', 'not_sleeping')));
  end if;

  v_minutes := floor(extract(epoch from (v_now - v_pet.sleeping_since)) / 60);
  v_pet.sleeping_since := null;
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  v_result := jsonb_build_object('action', 'wake', 'ok', true, 'slept_minutes', v_minutes);
  perform private.remember_request(v_uid, p_request_id, 'wake', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

-- -------------------------------------------------------------------------------------
-- Acciones incompatibles con dormir (mismas funciones que antes + comprobación de sueño)
-- -------------------------------------------------------------------------------------

create or replace function public.pet_my_pet()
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
  v_pet public.pets;
  v_rewarded boolean := false;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  -- Dormida no hay recompensa por caricias.
  if v_pet.sleeping_since is null and (
    v_pet.last_petted_at is null
    or v_now >= v_pet.last_petted_at + make_interval(secs => v_settings.pet_cooldown_seconds)
  ) then
    v_rewarded := true;
    v_pet.happiness := least(100, v_pet.happiness + v_settings.pet_happiness_reward);
    v_pet.last_petted_at := v_now;
    v_pet.last_interaction_at := v_now;
    v_pet.updated_at := v_now;
    v_pet.revision := v_pet.revision + 1;
    perform private.save_pet(v_pet);
  end if;

  return private.pet_payload(
    v_pet, v_settings, v_now,
    jsonb_build_object(
      'rewarded', v_rewarded,
      'reward', case when v_rewarded then v_settings.pet_happiness_reward else 0 end
    )
  );
end;
$$;

create or replace function public.feed_pet(p_item_id text, p_request_id uuid)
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
  v_pet public.pets;
  v_before public.pets;
  v_item public.catalog_items;
  v_previous jsonb;
  v_owned integer;
  v_reason text;
  v_progress record;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'feed');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  select * into v_item from public.catalog_items where id = p_item_id and active;
  if not found then
    v_reason := 'unknown_item';
  elsif v_item.category <> 'food' then
    v_reason := 'not_food';
  elsif v_pet.sleeping_since is not null then
    v_reason := 'sleeping';
  else
    select quantity into v_owned from public.inventory_items
    where user_id = v_uid and item_id = v_item.id
    for update;
    if coalesce(v_owned, 0) < 1 then
      v_reason := 'not_owned';
    elsif v_pet.hunger >= v_settings.feed_full_threshold then
      v_reason := 'full';
    end if;
  end if;

  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'feed', 'ok', false, 'reason', v_reason, 'item_id', p_item_id)));
  end if;

  v_before := v_pet;
  v_pet.hunger := least(100, v_pet.hunger + v_item.food_hunger);
  v_pet.happiness := greatest(0, least(100, v_pet.happiness + v_item.food_happiness));
  v_pet.energy := greatest(0, least(100, v_pet.energy + v_item.food_energy));
  v_pet.weight := greatest(v_settings.weight_min, least(v_settings.weight_max, v_pet.weight + v_item.food_weight));

  select * into v_progress
  from private.level_progress(v_pet.level, v_pet.experience, v_item.food_experience, v_settings);
  v_pet.level := v_progress.new_level;
  v_pet.experience := v_progress.new_experience;
  v_pet.coins := v_pet.coins + v_progress.coins_awarded;

  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  update public.inventory_items
  set quantity = quantity - 1, updated_at = v_now
  where user_id = v_uid and item_id = v_item.id;

  v_result := jsonb_build_object(
    'action', 'feed', 'ok', true, 'item_id', v_item.id,
    'effects', jsonb_build_object(
      'hunger', round(v_pet.hunger - v_before.hunger, 3),
      'happiness', round(v_pet.happiness - v_before.happiness, 3),
      'energy', round(v_pet.energy - v_before.energy, 3),
      'weight', round(v_pet.weight - v_before.weight, 3),
      'experience', v_item.food_experience
    ),
    'level_ups', v_progress.level_ups,
    'level_up_coins', v_progress.coins_awarded
  );
  perform private.remember_request(v_uid, p_request_id, 'feed', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

create or replace function public.wash_pet(p_request_id uuid)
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
  v_pet public.pets;
  v_previous jsonb;
  v_reason text;
  v_gain numeric;
  v_rewarded boolean;
  v_experience integer := 0;
  v_happiness numeric := 0;
  v_happiness_before numeric;
  v_progress record;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'wash');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if v_pet.sleeping_since is not null then
    v_reason := 'sleeping';
  elsif v_pet.hygiene >= v_settings.wash_clean_threshold then
    v_reason := 'already_clean';
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'wash', 'ok', false, 'reason', v_reason)));
  end if;

  v_gain := 100 - v_pet.hygiene;
  v_rewarded := v_gain >= v_settings.wash_min_gain;
  v_pet.hygiene := 100;
  if v_rewarded then
    v_experience := v_settings.wash_experience;
    v_happiness_before := v_pet.happiness;
    v_pet.happiness := least(100, v_pet.happiness + v_settings.wash_happiness);
    v_happiness := v_pet.happiness - v_happiness_before;
  end if;

  select * into v_progress
  from private.level_progress(v_pet.level, v_pet.experience, v_experience, v_settings);
  v_pet.level := v_progress.new_level;
  v_pet.experience := v_progress.new_experience;
  v_pet.coins := v_pet.coins + v_progress.coins_awarded;

  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  v_result := jsonb_build_object(
    'action', 'wash', 'ok', true, 'rewarded', v_rewarded,
    'effects', jsonb_build_object(
      'hygiene', round(v_gain, 3),
      'happiness', round(v_happiness, 3),
      'experience', v_experience
    ),
    'level_ups', v_progress.level_ups,
    'level_up_coins', v_progress.coins_awarded
  );
  perform private.remember_request(v_uid, p_request_id, 'wash', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

revoke all on function private.decayed_pet(public.pets, private.game_settings, timestamptz) from public;
revoke all on function private.save_pet(public.pets) from public;
revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;
revoke all on function public.sleep_pet(uuid) from public, anon;
revoke all on function public.wake_pet(uuid) from public, anon;
revoke all on function public.pet_my_pet() from public, anon;
revoke all on function public.feed_pet(text, uuid) from public, anon;
revoke all on function public.wash_pet(uuid) from public, anon;
grant execute on function public.sleep_pet(uuid) to authenticated;
grant execute on function public.wake_pet(uuid) to authenticated;
grant execute on function public.pet_my_pet() to authenticated;
grant execute on function public.feed_pet(text, uuid) to authenticated;
grant execute on function public.wash_pet(uuid) to authenticated;

notify pgrst, 'reload schema';
