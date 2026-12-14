-- =====================================================================================
-- mysterPou · Fase 5 — Alimentación, inventario, peso y experiencia
-- =====================================================================================
--
-- * Catálogo de artículos (`public.catalog_items`): de momento, alimentos. Las demás categorías
--   (accesorios, decoración y estilos de habitación) ya caben en la tabla.
-- * Inventario por jugador (`public.inventory_items`), solo lectura para su dueño.
-- * Peso: sube con la comida y baja despacio con el tiempo (metabolismo, lineal y con límites).
-- * Experiencia: la comida da experiencia; al subir de nivel se ganan monedas.
-- * Idempotencia: las compras y las comidas llevan un `request_id` (uuid) generado por el cliente.
--   Si una respuesta se pierde y el cliente reintenta, el servidor devuelve el resultado original
--   en lugar de volver a cobrar o a consumir (`private.action_requests`).
-- * Concurrencia: todas las acciones bloquean la fila de la mascota (`for update`), así las
--   acciones simultáneas de un mismo jugador se aplican de una en una y el inventario nunca queda
--   negativo (además lo impide una restricción).
--
-- Migración idempotente y no destructiva.
-- =====================================================================================

-- -------------------------------------------------------------------------------------
-- Equilibrio del juego (columnas nuevas en la configuración central)
-- -------------------------------------------------------------------------------------
alter table private.game_settings
  -- Peso (kg): límites, peso de referencia y metabolismo.
  add column if not exists weight_min numeric(6, 3) not null default 3,
  add column if not exists weight_max numeric(6, 3) not null default 12,
  add column if not exists weight_ideal numeric(6, 3) not null default 5,
  add column if not exists weight_loss_per_hour numeric(7, 4) not null default 0.008,
  -- No come si el hambre está por encima de este valor (está llena).
  add column if not exists feed_full_threshold numeric(6, 3) not null default 95,
  -- Experiencia para pasar del nivel N al N+1 = experience_base + experience_per_level × N.
  add column if not exists experience_base integer not null default 60,
  -- Monedas al subir al nivel N = level_up_coins_base + level_up_coins_per_level × N.
  add column if not exists level_up_coins_base integer not null default 40,
  add column if not exists level_up_coins_per_level integer not null default 10,
  add column if not exists max_level integer not null default 99,
  -- Inventario: máximo por alimento y por compra.
  add column if not exists max_stack integer not null default 99,
  add column if not exists max_purchase_quantity integer not null default 10,
  -- Comida con la que empieza una mascota nueva ({id: cantidad}).
  add column if not exists starter_items jsonb not null default '{"apple": 3, "fish": 1, "cookie": 2}'::jsonb,
  -- Cuánto tiempo se recuerdan las peticiones ya procesadas (reintentos).
  add column if not exists request_retention_hours integer not null default 72;

-- Curva de experiencia: el nivel 1 sigue necesitando 100 puntos (60 + 40 × 1) y luego crece
-- más despacio que antes (nivel × 100). Solo se ajusta si sigue el valor de la fase 4.
alter table private.game_settings alter column experience_per_level set default 40;
update private.game_settings set experience_per_level = 40 where experience_per_level = 100;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'game_settings_phase5_ranges' and conrelid = 'private.game_settings'::regclass
  ) then
    alter table private.game_settings add constraint game_settings_phase5_ranges check (
      weight_min > 0 and weight_min <= weight_ideal and weight_ideal <= weight_max and weight_max <= 100
      and weight_loss_per_hour between 0 and 10
      and feed_full_threshold between 0 and 100
      and experience_base >= 0 and experience_per_level > 0
      and level_up_coins_base >= 0 and level_up_coins_per_level >= 0
      and max_level between 2 and 999
      and max_stack between 1 and 999
      and max_purchase_quantity between 1 and 99
      and request_retention_hours between 1 and 720
      and jsonb_typeof(starter_items) = 'object'
    );
  end if;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Peso con más precisión: el metabolismo resta milésimas cada pocos minutos y con 2 decimales
-- se perdería al redondear. Ampliar la precisión no pierde datos.
-- -------------------------------------------------------------------------------------
do $$
begin
  if (
    select numeric_scale from information_schema.columns
    where table_schema = 'public' and table_name = 'pets' and column_name = 'weight'
  ) < 5 then
    alter table public.pets alter column weight type numeric(9, 5);
  end if;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Catálogo
-- -------------------------------------------------------------------------------------
create table if not exists public.catalog_items (
  id text primary key,
  category text not null,
  name text not null,
  price integer not null,
  min_level integer not null default 1,
  sort_order integer not null default 0,
  -- Accesorios: ranura del personaje (head, face, neck). Decoración y estilos: `decor:<habitación>`
  -- o `style:<habitación>`. Los alimentos no tienen ranura.
  slot text,
  -- Efectos de los alimentos (solo categoría food).
  food_hunger numeric(6, 3),
  food_happiness numeric(6, 3),
  food_energy numeric(6, 3),
  food_weight numeric(6, 3),
  food_experience integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint catalog_items_id_format check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  constraint catalog_items_category check (category in ('food', 'accessory', 'decoration', 'room_style')),
  constraint catalog_items_name check (char_length(name) between 1 and 40),
  constraint catalog_items_price check (price between 0 and 100000),
  constraint catalog_items_min_level check (min_level between 1 and 999),
  constraint catalog_items_slot_format check (slot is null or slot ~ '^[a-z]+(:[a-z]+)?$'),
  constraint catalog_items_kind check (
    (
      category = 'food' and slot is null
      and food_hunger is not null and food_hunger between 0 and 100
      and food_happiness is not null and food_happiness between -100 and 100
      and food_energy is not null and food_energy between -100 and 100
      and food_weight is not null and food_weight between -5 and 5
      and food_experience is not null and food_experience between 0 and 1000
    )
    or (
      category <> 'food' and slot is not null
      and food_hunger is null and food_happiness is null and food_energy is null
      and food_weight is null and food_experience is null
    )
  )
);

alter table public.catalog_items enable row level security;
drop policy if exists "catalog_items_select_active" on public.catalog_items;
create policy "catalog_items_select_active" on public.catalog_items
  for select to authenticated
  using (active);
revoke all on table public.catalog_items from public, anon, authenticated;
grant select on table public.catalog_items to authenticated;

-- Alimentos iniciales. Hambre, felicidad y energía en puntos (sobre 100); peso en kg.
insert into public.catalog_items
  (id, category, name, price, min_level, sort_order,
   food_hunger, food_happiness, food_energy, food_weight, food_experience)
values
  ('apple',      'food', 'Manzana',        6,  1, 10, 12,  2, 0, 0.02, 2),
  ('banana',     'food', 'Plátano',        7,  1, 20, 14,  2, 4, 0.03, 2),
  ('carrot',     'food', 'Zanahoria',      5,  1, 30, 10,  0, 2, 0.01, 3),
  ('milk',       'food', 'Leche',          5,  1, 40,  8,  3, 2, 0.03, 1),
  ('cookie',     'food', 'Galleta',        4,  1, 50,  6,  5, 1, 0.08, 1),
  ('fish',       'food', 'Pescado',       14,  1, 60, 30,  6, 2, 0.06, 4),
  ('broccoli',   'food', 'Brócoli',        6,  2, 70, 12, -2, 3, 0.00, 4),
  ('strawberry', 'food', 'Fresas',         9,  2, 80, 10,  5, 2, 0.02, 3),
  ('fries',      'food', 'Patatas fritas',12,  2, 90, 20,  6, 0, 0.20, 2),
  ('burger',     'food', 'Hamburguesa',   20,  2, 100, 45, 8, 0, 0.35, 3),
  ('ice_cream',  'food', 'Helado',        10,  3, 110,  8, 12, 0, 0.15, 2),
  ('chicken',    'food', 'Pollo',         16,  3, 120, 35,  4, 4, 0.09, 4),
  ('pizza',      'food', 'Pizza',         22,  3, 130, 45, 10, 0, 0.40, 3),
  ('sushi',      'food', 'Sushi',         18,  4, 140, 30,  8, 3, 0.05, 5),
  ('cake',       'food', 'Tarta',         30,  5, 150, 25, 18, 0, 0.45, 6)
on conflict (id) do nothing;

-- -------------------------------------------------------------------------------------
-- Inventario
-- -------------------------------------------------------------------------------------
create table if not exists public.inventory_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.catalog_items (id) on update cascade,
  quantity integer not null default 0,
  acquired_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id),
  constraint inventory_items_quantity check (quantity between 0 and 999)
);
create index if not exists inventory_items_item_id_idx on public.inventory_items (item_id);

alter table public.inventory_items enable row level security;
drop policy if exists "inventory_items_select_own" on public.inventory_items;
create policy "inventory_items_select_own" on public.inventory_items
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.inventory_items from public, anon, authenticated;
grant select on table public.inventory_items to authenticated;

-- -------------------------------------------------------------------------------------
-- Peticiones ya procesadas (idempotencia de los reintentos). Privada.
-- -------------------------------------------------------------------------------------
create table if not exists private.action_requests (
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null,
  action text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create index if not exists action_requests_user_created_idx on private.action_requests (user_id, created_at);
alter table private.action_requests enable row level security;
revoke all on table private.action_requests from public, anon, authenticated;

-- Comida inicial también para las mascotas que ya existían (una sola vez).
insert into public.inventory_items (user_id, item_id, quantity)
select p.user_id, starter.key, starter.value::integer
from public.pets p
cross join private.game_settings s
cross join lateral jsonb_each_text(s.starter_items) as starter
join public.catalog_items c on c.id = starter.key
where s.id
on conflict (user_id, item_id) do nothing;

-- -------------------------------------------------------------------------------------
-- Funciones internas
-- -------------------------------------------------------------------------------------

-- Necesidades y peso de la mascota en el instante `p_now`. Lineal y con límites: aplicarlo por
-- tramos da lo mismo que aplicarlo de una vez. Nunca sube ningún valor.
create or replace function private.decayed_pet(p public.pets, s private.game_settings, p_now timestamptz)
returns public.pets
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_hours numeric := greatest(0, extract(epoch from (p_now - p.last_stats_update_at)) / 3600.0);
begin
  p.hunger := greatest(0, least(100, p.hunger - s.hunger_decay_per_hour * v_hours));
  p.hygiene := greatest(0, least(100, p.hygiene - s.hygiene_decay_per_hour * v_hours));
  p.happiness := greatest(0, least(100, p.happiness - s.happiness_decay_per_hour * v_hours));
  p.energy := greatest(0, least(100, p.energy - s.energy_decay_per_hour * v_hours));
  p.weight := greatest(least(p.weight, s.weight_min), p.weight - s.weight_loss_per_hour * v_hours);
  p.last_stats_update_at := greatest(p.last_stats_update_at, p_now);
  return p;
end;
$$;

-- Experiencia necesaria para pasar del nivel `p_level` al siguiente.
create or replace function private.experience_to_next(p_level integer, s private.game_settings)
returns integer
language sql
immutable
set search_path = ''
as $$
  select s.experience_base + s.experience_per_level * p_level;
$$;

-- Suma experiencia y sube de nivel las veces que haga falta. Monedas por cada nivel ganado.
create or replace function private.level_progress(
  p_level integer,
  p_experience integer,
  p_gain integer,
  s private.game_settings,
  out new_level integer,
  out new_experience integer,
  out level_ups integer,
  out coins_awarded integer
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_need integer;
begin
  new_level := p_level;
  new_experience := p_experience + greatest(0, coalesce(p_gain, 0));
  level_ups := 0;
  coins_awarded := 0;
  loop
    exit when new_level >= s.max_level;
    v_need := private.experience_to_next(new_level, s);
    exit when new_experience < v_need;
    new_experience := new_experience - v_need;
    new_level := new_level + 1;
    level_ups := level_ups + 1;
    coins_awarded := coins_awarded + s.level_up_coins_base + s.level_up_coins_per_level * new_level;
  end loop;
  -- En el nivel máximo la barra se queda llena.
  if new_level >= s.max_level then
    new_experience := least(new_experience, private.experience_to_next(new_level, s));
  end if;
end;
$$;

-- Guarda todos los valores modificables de la mascota (una sola sentencia para todas las acciones).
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
      last_stats_update_at = p.last_stats_update_at,
      last_petted_at = p.last_petted_at,
      last_interaction_at = p.last_interaction_at,
      updated_at = p.updated_at,
      revision = p.revision
  where id = p.id;
$$;

-- Jugador identificado o error.
create or replace function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return v_uid;
end;
$$;

-- Mascota del jugador bloqueada hasta el final de la transacción (acciones de una en una).
create or replace function private.lock_pet(p_uid uuid)
returns public.pets
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_pet public.pets;
begin
  select * into v_pet from public.pets where user_id = p_uid for update;
  if not found then
    raise exception 'pet_not_found' using errcode = 'P0002';
  end if;
  return v_pet;
end;
$$;

-- Resultado de una petición ya procesada (reintento) o null. Un mismo id no vale para otra acción.
create or replace function private.find_request(p_uid uuid, p_request_id uuid, p_action text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_row private.action_requests;
begin
  if p_request_id is null then
    raise exception 'invalid_request_id' using errcode = '22023';
  end if;
  select * into v_row from private.action_requests
  where user_id = p_uid and request_id = p_request_id;
  if not found then
    return null;
  end if;
  if v_row.action <> p_action then
    raise exception 'request_id_reused' using errcode = '22023';
  end if;
  return v_row.result;
end;
$$;

-- Recuerda una petición aplicada y olvida las antiguas de ese jugador.
create or replace function private.remember_request(
  p_uid uuid,
  p_request_id uuid,
  p_action text,
  p_result jsonb,
  p_now timestamptz,
  s private.game_settings
)
returns void
language sql
volatile
set search_path = ''
as $$
  delete from private.action_requests
  where user_id = p_uid and created_at < p_now - make_interval(hours => s.request_retention_hours);
  insert into private.action_requests (user_id, request_id, action, result, created_at)
  values (p_uid, p_request_id, p_action, p_result, p_now);
$$;

-- Respuesta común de las RPC: mascota, inventario, hora del servidor y reglas para el cliente.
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

revoke all on function private.decayed_pet(public.pets, private.game_settings, timestamptz) from public;
revoke all on function private.experience_to_next(integer, private.game_settings) from public;
revoke all on function private.level_progress(integer, integer, integer, private.game_settings) from public;
revoke all on function private.save_pet(public.pets) from public;
revoke all on function private.require_uid() from public;
revoke all on function private.lock_pet(uuid) from public;
revoke all on function private.find_request(uuid, uuid, text) from public;
revoke all on function private.remember_request(uuid, uuid, text, jsonb, timestamptz, private.game_settings) from public;
revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;

-- -------------------------------------------------------------------------------------
-- RPC públicas
-- -------------------------------------------------------------------------------------

-- Crea la mascota (idempotente) con los valores iniciales y la comida de bienvenida.
create or replace function public.create_my_pet(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_now timestamptz := now();
  v_name text;
  v_pet public.pets;
  v_settings private.game_settings;
  v_created boolean := false;
begin
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) not between 1 and 20 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid_pet_name' using errcode = '22023',
      hint = 'El nombre debe tener entre 1 y 20 caracteres.';
  end if;

  select * into v_settings from private.game_settings where id;

  insert into public.pets as p (
    user_id, name, weight, hunger, hygiene, happiness, energy, level, experience, coins,
    created_at, updated_at, last_interaction_at, last_stats_update_at
  )
  values (
    v_uid, v_name, v_settings.initial_weight, v_settings.initial_hunger,
    v_settings.initial_hygiene, v_settings.initial_happiness, v_settings.initial_energy,
    v_settings.initial_level, v_settings.initial_experience, v_settings.initial_coins,
    v_now, v_now, v_now, v_now
  )
  on conflict (user_id) do nothing
  returning * into v_pet;

  if found then
    v_created := true;
    insert into public.inventory_items (user_id, item_id, quantity, acquired_at, updated_at)
    select v_uid, starter.key, least(starter.value::integer, v_settings.max_stack), v_now, v_now
    from jsonb_each_text(v_settings.starter_items) as starter
    join public.catalog_items c on c.id = starter.key and c.category = 'food'
    where starter.value::integer > 0
    on conflict (user_id, item_id) do nothing;
  else
    select * into v_pet from public.pets where user_id = v_uid;
  end if;

  return private.pet_payload(
    private.decayed_pet(v_pet, v_settings, v_now), v_settings, v_now,
    jsonb_build_object('created', v_created)
  );
end;
$$;

-- Caricia (igual que en la fase 4, ahora guardando también el peso).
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

  if v_pet.last_petted_at is null
     or v_now >= v_pet.last_petted_at + make_interval(secs => v_settings.pet_cooldown_seconds) then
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

-- Catálogo de artículos activos.
create or replace function public.get_catalog()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'items', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'category', c.category,
          'name', c.name,
          'price', c.price,
          'min_level', c.min_level,
          'sort_order', c.sort_order,
          'slot', c.slot,
          'food', case when c.category = 'food' then jsonb_build_object(
            'hunger', c.food_hunger,
            'happiness', c.food_happiness,
            'energy', c.food_energy,
            'weight', c.food_weight,
            'experience', c.food_experience
          ) end
        )
        order by c.category, c.sort_order, c.id
      ),
      '[]'::jsonb
    ),
    'version', coalesce(floor(extract(epoch from max(c.updated_at)) * 1000)::bigint, 0)
  )
  from public.catalog_items c
  where c.active;
$$;

-- Compra con monedas. Las reglas de juego que no se cumplen se devuelven en `result.reason`
-- (sin cambiar nada): level_locked, already_owned, stack_full, not_enough_coins, unknown_item.
create or replace function public.buy_item(p_item_id text, p_quantity integer, p_request_id uuid)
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
  v_owned integer;
  v_total integer;
  v_reason text;
  v_result jsonb;
begin
  select * into v_settings from private.game_settings where id;
  v_pet := private.decayed_pet(private.lock_pet(v_uid), v_settings, v_now);

  v_previous := private.find_request(v_uid, p_request_id, 'buy');
  if v_previous is not null then
    return private.pet_payload(v_pet, v_settings, v_now,
      jsonb_build_object('result', v_previous, 'replayed', true));
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > v_settings.max_purchase_quantity then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;

  select * into v_item from public.catalog_items where id = p_item_id and active;
  if not found then
    v_reason := 'unknown_item';
  else
    if v_item.category <> 'food' and p_quantity <> 1 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    select coalesce(sum(quantity), 0) into v_owned
    from public.inventory_items where user_id = v_uid and item_id = v_item.id;
    v_total := v_item.price * p_quantity;

    if v_pet.level < v_item.min_level then
      v_reason := 'level_locked';
    elsif v_item.category <> 'food' and v_owned > 0 then
      v_reason := 'already_owned';
    elsif v_item.category = 'food' and v_owned + p_quantity > v_settings.max_stack then
      v_reason := 'stack_full';
    elsif v_pet.coins < v_total then
      v_reason := 'not_enough_coins';
    end if;
  end if;

  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'buy', 'ok', false, 'reason', v_reason, 'item_id', p_item_id)));
  end if;

  v_pet.coins := v_pet.coins - v_total;
  v_pet.last_interaction_at := v_now;
  v_pet.updated_at := v_now;
  v_pet.revision := v_pet.revision + 1;
  perform private.save_pet(v_pet);

  insert into public.inventory_items (user_id, item_id, quantity, acquired_at, updated_at)
  values (v_uid, v_item.id, p_quantity, v_now, v_now)
  on conflict (user_id, item_id) do update
  set quantity = public.inventory_items.quantity + excluded.quantity,
      updated_at = excluded.updated_at;

  v_result := jsonb_build_object(
    'action', 'buy', 'ok', true, 'item_id', v_item.id,
    'quantity', p_quantity, 'coins_spent', v_total
  );
  perform private.remember_request(v_uid, p_request_id, 'buy', v_result, v_now, v_settings);
  return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result', v_result));
end;
$$;

-- Dar de comer un alimento del inventario. Motivos de rechazo (sin cambiar nada): not_food,
-- not_owned, full, unknown_item.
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

revoke all on function public.create_my_pet(text) from public, anon;
revoke all on function public.pet_my_pet() from public, anon;
revoke all on function public.get_catalog() from public, anon;
revoke all on function public.buy_item(text, integer, uuid) from public, anon;
revoke all on function public.feed_pet(text, uuid) from public, anon;
grant execute on function public.create_my_pet(text) to authenticated;
grant execute on function public.pet_my_pet() to authenticated;
grant execute on function public.get_catalog() to authenticated;
grant execute on function public.buy_item(text, integer, uuid) to authenticated;
grant execute on function public.feed_pet(text, uuid) to authenticated;

notify pgrst, 'reload schema';
