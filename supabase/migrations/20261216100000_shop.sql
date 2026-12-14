-- =====================================================================================
-- mysterPou · Fase 9 — Tienda y personalización
-- =====================================================================================
--
-- * Catálogo ampliado: accesorios (ranuras `head`, `face`, `neck`), decoración (una por
--   habitación: `decor:<habitación>`) y estilos de habitación (`style:<habitación>`), algunos
--   desbloqueados por nivel. Se compran con `buy_item` (una unidad; no se repiten).
-- * `public.equipped_items`: lo que lleva puesto la mascota y cómo están decoradas las
--   habitaciones (una pieza por ranura). Solo lectura para su dueño.
-- * `equip_item` / `unequip_slot`: solo se puede equipar lo que se tiene; la ranura la decide el
--   catálogo, no el cliente.
--
-- Migración idempotente y no destructiva.
-- =====================================================================================

insert into public.catalog_items (id, category, name, price, min_level, sort_order, slot)
values
  -- Accesorios: cabeza
  ('bow_pink',        'accessory', 'Lazo rosa',           50, 1, 10, 'head'),
  ('hat_party',       'accessory', 'Gorro de fiesta',     60, 1, 20, 'head'),
  ('hat_beanie',      'accessory', 'Gorro de lana',       90, 3, 30, 'head'),
  ('hat_top',         'accessory', 'Sombrero de copa',   120, 2, 40, 'head'),
  ('flower_crown',    'accessory', 'Corona de flores',   150, 4, 50, 'head'),
  ('crown_gold',      'accessory', 'Corona dorada',      300, 5, 60, 'head'),
  -- Accesorios: cara
  ('glasses_round',   'accessory', 'Gafas redondas',      70, 1, 110, 'face'),
  ('glasses_sun',     'accessory', 'Gafas de sol',       110, 2, 120, 'face'),
  ('glasses_heart',   'accessory', 'Gafas de corazón',   140, 3, 130, 'face'),
  -- Accesorios: cuello
  ('bowtie_red',      'accessory', 'Pajarita',            60, 1, 210, 'neck'),
  ('necklace_bell',   'accessory', 'Collar con cascabel', 80, 2, 220, 'neck'),
  ('scarf_blue',      'accessory', 'Bufanda',            100, 2, 230, 'neck'),
  -- Decoración (una por habitación)
  ('deco_plant',      'decoration', 'Planta de albahaca', 80, 1, 310, 'decor:kitchen'),
  ('deco_clock',      'decoration', 'Reloj gatuno',      130, 3, 320, 'decor:kitchen'),
  ('deco_ducks',      'decoration', 'Patitos de goma',    70, 1, 330, 'decor:bathroom'),
  ('deco_towels',     'decoration', 'Toallas suaves',    100, 2, 340, 'decor:bathroom'),
  ('deco_ball',       'decoration', 'Pelota gigante',     90, 1, 350, 'decor:games'),
  ('deco_arcade',     'decoration', 'Máquina recreativa',250, 4, 360, 'decor:games'),
  ('deco_teddy',      'decoration', 'Osito de peluche',   90, 1, 370, 'decor:bedroom'),
  ('deco_moonlamp',   'decoration', 'Lámpara luna',      120, 2, 380, 'decor:bedroom'),
  -- Estilos de habitación
  ('style_kitchen_mint',   'room_style', 'Cocina menta',          150, 2, 410, 'style:kitchen'),
  ('style_kitchen_lemon',  'room_style', 'Cocina limón',          200, 4, 420, 'style:kitchen'),
  ('style_bath_pink',      'room_style', 'Baño rosa',             150, 2, 430, 'style:bathroom'),
  ('style_bath_ocean',     'room_style', 'Baño océano',           200, 4, 440, 'style:bathroom'),
  ('style_games_candy',    'room_style', 'Sala caramelo',         150, 2, 450, 'style:games'),
  ('style_games_space',    'room_style', 'Sala espacial',         220, 3, 460, 'style:games'),
  ('style_bedroom_sunset', 'room_style', 'Dormitorio atardecer',  150, 2, 470, 'style:bedroom'),
  ('style_bedroom_forest', 'room_style', 'Dormitorio bosque',     200, 4, 480, 'style:bedroom')
on conflict (id) do nothing;

create table if not exists public.equipped_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null,
  item_id text not null references public.catalog_items (id) on update cascade,
  equipped_at timestamptz not null default now(),
  primary key (user_id, slot),
  constraint equipped_items_slot_format check (slot ~ '^[a-z]+(:[a-z]+)?$')
);
create index if not exists equipped_items_item_id_idx on public.equipped_items (item_id);

alter table public.equipped_items enable row level security;
drop policy if exists "equipped_items_select_own" on public.equipped_items;
create policy "equipped_items_select_own" on public.equipped_items
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.equipped_items from public, anon, authenticated;
grant select on table public.equipped_items to authenticated;

-- -------------------------------------------------------------------------------------
-- Respuesta común: se añade el equipamiento (ranura → artículo)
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

revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;

-- -------------------------------------------------------------------------------------
-- Equipar y quitar
-- -------------------------------------------------------------------------------------

-- Ponerse un accesorio o colocar una decoración/estilo que ya se tiene. La ranura sale del
-- catálogo. Motivos de rechazo: unknown_item, not_equippable (comida), not_owned_item.
create or replace function public.equip_item(p_item_id text, p_request_id uuid)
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
  v_item public.catalog_items;
  v_previous jsonb;
  v_reason text;
  v_replaced text;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'equip');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  select * into v_item from public.catalog_items where id = p_item_id and active;
  if not found then
    v_reason := 'unknown_item';
  elsif v_item.category = 'food' or v_item.slot is null then
    v_reason := 'not_equippable';
  elsif not exists (
    select 1 from public.inventory_items
    where user_id = v_uid and item_id = v_item.id and quantity > 0
  ) then
    v_reason := 'not_owned_item';
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'equip', 'ok', false, 'reason', v_reason, 'item_id', p_item_id)));
  end if;

  select item_id into v_replaced from public.equipped_items where user_id = v_uid and slot = v_item.slot;
  insert into public.equipped_items (user_id, slot, item_id, equipped_at)
  values (v_uid, v_item.slot, v_item.id, v_now)
  on conflict (user_id, slot) do update
  set item_id = excluded.item_id, equipped_at = excluded.equipped_at;

  v_pet.updated_at := v_now;
  v_pet.last_interaction_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  v_result := jsonb_build_object(
    'action', 'equip', 'ok', true, 'item_id', v_item.id, 'slot', v_item.slot, 'replaced', v_replaced
  );
  perform private.remember_request(v_uid, p_request_id, 'equip', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

-- Quitar lo que hay en una ranura. Motivo de rechazo: not_equipped.
create or replace function public.unequip_slot(p_slot text, p_request_id uuid)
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
  v_removed text;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'unequip');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  delete from public.equipped_items
  where user_id = v_uid and slot = p_slot
  returning item_id into v_removed;
  if v_removed is null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'unequip', 'ok', false, 'reason', 'not_equipped', 'slot', p_slot)));
  end if;

  v_pet.updated_at := v_now;
  v_pet.last_interaction_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  v_result := jsonb_build_object('action', 'unequip', 'ok', true, 'slot', p_slot, 'item_id', v_removed);
  perform private.remember_request(v_uid, p_request_id, 'unequip', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

revoke all on function public.equip_item(text, uuid) from public, anon;
revoke all on function public.unequip_slot(text, uuid) from public, anon;
grant execute on function public.equip_item(text, uuid) to authenticated;
grant execute on function public.unequip_slot(text, uuid) to authenticated;

notify pgrst, 'reload schema';
