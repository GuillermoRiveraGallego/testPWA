-- =====================================================================================
-- mysterPou · Recoger cacas da monedas (2026-12-18)
-- =====================================================================================
--
-- * Las cacas salen cuando la higiene baja de cada umbral de `poop_hygiene_thresholds` (55, 35 y
--   15: hasta 3). Las dibuja el cliente; el servidor decide si existen y las paga.
-- * `public.collect_poop(p_poop, p_request_id)`: recoge la caca `p_poop` (0, 1 o 2) si de verdad
--   está (higiene por debajo de su umbral) y no se había recogido ya; da `poop_coins` monedas (3).
--   Idempotente con `p_request_id`, como el resto de acciones.
-- * `pets.poops_collected`: cacas ya recogidas (bit i = caca i). Un trigger olvida las que ya no
--   tocan cuando sube la higiene (el baño), así pueden volver a salir y a pagarse. Como la higiene
--   solo sube con el baño, cada caca se paga como mucho una vez cada vez que se ensucia.
-- * La respuesta de todas las RPC incluye `poops` (umbrales, monedas y recogidas).
--
-- Migración idempotente y no destructiva (añade columnas con valor por defecto, funciones y un
-- trigger propio).
-- =====================================================================================

alter table private.game_settings
  add column if not exists poop_hygiene_thresholds numeric(6, 3)[] not null default '{55, 35, 15}',
  add column if not exists poop_coins integer not null default 3;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'game_settings_poops_ranges' and conrelid = 'private.game_settings'::regclass
  ) then
    alter table private.game_settings add constraint game_settings_poops_ranges check (
      poop_coins between 0 and 100
      and cardinality(poop_hygiene_thresholds) between 1 and 8
      and 0 <= all (poop_hygiene_thresholds) and 100 >= all (poop_hygiene_thresholds)
    );
  end if;
end;
$$;

alter table public.pets add column if not exists poops_collected integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'pets_poops_collected_range' and conrelid = 'public.pets'::regclass
  ) then
    alter table public.pets add constraint pets_poops_collected_range
      check (poops_collected between 0 and 255);
  end if;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Cacas que tocan con una higiene (bit i = caca i)
-- -------------------------------------------------------------------------------------
create or replace function private.poops_due_mask(p_hygiene numeric, p_thresholds numeric[])
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum(1 << (t.n::integer - 1)), 0)::integer
  from unnest(p_thresholds) with ordinality as t (threshold, n)
  where p_hygiene < t.threshold;
$$;

-- Al guardar la mascota se olvidan las recogidas que ya no tocan (tras el baño).
create or replace function private.forget_collected_poops()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.poops_collected := new.poops_collected & private.poops_due_mask(
    new.hygiene,
    (select s.poop_hygiene_thresholds from private.game_settings s where s.id)
  );
  return new;
end;
$$;

create or replace trigger pets_forget_collected_poops
  before update of hygiene, poops_collected on public.pets
  for each row execute function private.forget_collected_poops();

-- -------------------------------------------------------------------------------------
-- Respuesta común de las RPC: la de la fase 9, más `poops`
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
    'poops', jsonb_build_object(
      'thresholds', to_jsonb(s.poop_hygiene_thresholds),
      'coins', s.poop_coins,
      'collected', coalesce(
        (
          select jsonb_agg(i.n - 1 order by i.n)
          from generate_subscripts(s.poop_hygiene_thresholds, 1) as i (n)
          -- Con la higiene de esta respuesta: tras el baño ya no cuenta ninguna.
          where (p.poops_collected & private.poops_due_mask(p.hygiene, s.poop_hygiene_thresholds)
            & (1 << (i.n - 1))) <> 0
        ),
        '[]'::jsonb
      )
    ),
    'inventory', coalesce(
      (
        select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'quantity', i.quantity) order by i.item_id)
        from public.inventory_items i
        where i.user_id = p.user_id and i.quantity > 0
      ),
      '[]'::jsonb
    ),
    'equipment', coalesce(
      (
        select jsonb_object_agg(e.slot, e.item_id)
        from public.equipped_items e
        where e.user_id = p.user_id
      ),
      '{}'::jsonb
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

-- -------------------------------------------------------------------------------------
-- Recoger una caca
-- -------------------------------------------------------------------------------------
create or replace function public.collect_poop(p_poop integer, p_request_id uuid)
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
  v_bit integer;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'collect-poop');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if p_poop is null or p_poop < 0 or p_poop >= cardinality(v_settings.poop_hygiene_thresholds) then
    v_reason := 'no_poop';
  else
    v_bit := 1 << p_poop;
    if (private.poops_due_mask(v_pet.hygiene, v_settings.poop_hygiene_thresholds) & v_bit) = 0 then
      v_reason := 'no_poop';
    elsif (v_pet.poops_collected & v_bit) <> 0 then
      v_reason := 'already_collected';
    end if;
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'collect-poop', 'ok', false, 'reason', v_reason)));
  end if;

  v_pet.coins := v_pet.coins + v_settings.poop_coins;
  v_pet.poops_collected := v_pet.poops_collected | v_bit;
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);
  update public.pets set poops_collected = v_pet.poops_collected where id = v_pet.id;

  v_result := jsonb_build_object(
    'action', 'collect-poop', 'ok', true, 'poop', p_poop,
    'effects', jsonb_build_object('coins', v_settings.poop_coins)
  );
  perform private.remember_request(v_uid, p_request_id, 'collect-poop', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

revoke all on function private.poops_due_mask(numeric, numeric[]) from public;
revoke all on function private.forget_collected_poops() from public;
revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;
revoke all on function public.collect_poop(integer, uuid) from public, anon;
grant execute on function public.collect_poop(integer, uuid) to authenticated;
