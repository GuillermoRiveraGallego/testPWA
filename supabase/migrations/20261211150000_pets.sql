-- =====================================================================================
-- mysterPou · Fase 4 — Mascotas y necesidades
-- =====================================================================================
--
-- Una mascota por jugador, con necesidades que bajan con el tiempo (también con la app
-- cerrada). El servidor es la única fuente de verdad:
--
-- * El cliente NO puede escribir en `public.pets`: solo leer su propia fila (RLS). Todos los
--   cambios pasan por funciones RPC (`security definer`) que usan la hora del servidor (`now()`).
-- * Ninguna función recibe estadísticas, monedas, experiencia ni horas desde el cliente.
-- * El deterioro es lineal y se recorta a [0, 100]; por eso aplicarlo por tramos da el mismo
--   resultado que aplicarlo de una vez. Leer (`get_my_pet`) calcula el valor actual sin escribir;
--   las acciones (`pet_my_pet`) lo consolidan bajo un bloqueo de fila (`for update`), así nunca se
--   aplica dos veces aunque haya varias pestañas o dispositivos a la vez.
-- * La mascota no muere: las necesidades se quedan en 0 como mínimo.
--
-- Equilibrio del juego (valores iniciales y velocidades): tabla `private.game_settings`.
--
-- La migración es idempotente: se puede ejecutar más de una vez sin efectos secundarios.
-- =====================================================================================

create schema if not exists private;
revoke all on schema private from public;

-- -------------------------------------------------------------------------------------
-- Configuración del equilibrio del juego (una sola fila). No está expuesta por la API.
-- -------------------------------------------------------------------------------------
create table if not exists private.game_settings (
  id boolean primary key default true check (id),

  -- Valores de una mascota nueva.
  initial_hunger numeric(6, 3) not null default 100 check (initial_hunger between 0 and 100),
  initial_hygiene numeric(6, 3) not null default 100 check (initial_hygiene between 0 and 100),
  initial_happiness numeric(6, 3) not null default 100 check (initial_happiness between 0 and 100),
  initial_energy numeric(6, 3) not null default 100 check (initial_energy between 0 and 100),
  initial_level integer not null default 1 check (initial_level >= 1),
  initial_experience integer not null default 0 check (initial_experience >= 0),
  initial_coins integer not null default 100 check (initial_coins >= 0),
  initial_weight numeric(5, 2) not null default 5 check (initial_weight > 0 and initial_weight <= 100),

  -- Puntos (sobre 100) que pierde cada necesidad por hora.
  hunger_decay_per_hour numeric(6, 3) not null default 4 check (hunger_decay_per_hour between 0 and 100),
  hygiene_decay_per_hour numeric(6, 3) not null default 3 check (hygiene_decay_per_hour between 0 and 100),
  happiness_decay_per_hour numeric(6, 3) not null default 2.5 check (happiness_decay_per_hour between 0 and 100),
  energy_decay_per_hour numeric(6, 3) not null default 3.5 check (energy_decay_per_hour between 0 and 100),

  -- Caricias: felicidad que se recupera y tiempo mínimo entre recompensas.
  pet_happiness_reward numeric(6, 3) not null default 5 check (pet_happiness_reward between 0 and 100),
  pet_cooldown_seconds integer not null default 600 check (pet_cooldown_seconds between 0 and 86400),

  -- Experiencia necesaria para subir de nivel = nivel × este valor.
  experience_per_level integer not null default 100 check (experience_per_level > 0),

  updated_at timestamptz not null default now()
);

insert into private.game_settings (id) values (true) on conflict (id) do nothing;
alter table private.game_settings enable row level security;
revoke all on table private.game_settings from public;

-- -------------------------------------------------------------------------------------
-- Mascotas
-- -------------------------------------------------------------------------------------
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  weight numeric(5, 2) not null,
  hunger numeric(6, 3) not null,
  hygiene numeric(6, 3) not null,
  happiness numeric(6, 3) not null,
  energy numeric(6, 3) not null,
  level integer not null,
  experience integer not null,
  coins integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_interaction_at timestamptz not null default now(),
  -- Momento al que corresponden los valores guardados de las necesidades.
  last_stats_update_at timestamptz not null default now(),
  -- Última caricia recompensada (para el tiempo de espera).
  last_petted_at timestamptz,
  -- Aumenta en cada cambio: el cliente descarta respuestas antiguas que lleguen tarde.
  revision bigint not null default 0,

  constraint pets_one_per_user unique (user_id),
  constraint pets_name_length check (char_length(name) between 1 and 20),
  constraint pets_name_trimmed check (name = btrim(name)),
  constraint pets_name_printable check (name !~ '[[:cntrl:]]'),
  constraint pets_weight_range check (weight > 0 and weight <= 100),
  constraint pets_hunger_range check (hunger between 0 and 100),
  constraint pets_hygiene_range check (hygiene between 0 and 100),
  constraint pets_happiness_range check (happiness between 0 and 100),
  constraint pets_energy_range check (energy between 0 and 100),
  constraint pets_level_min check (level >= 1),
  constraint pets_experience_min check (experience >= 0),
  constraint pets_coins_min check (coins >= 0),
  constraint pets_revision_min check (revision >= 0)
);

alter table public.pets enable row level security;

-- Cada jugador solo puede LEER su propia mascota. Nadie puede insertar, modificar ni borrar
-- filas directamente: solo las funciones de abajo.
drop policy if exists "pets_select_own" on public.pets;
create policy "pets_select_own" on public.pets
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.pets from public, anon, authenticated;
grant select on table public.pets to authenticated;

-- -------------------------------------------------------------------------------------
-- Funciones internas (esquema `private`, no accesibles desde la API)
-- -------------------------------------------------------------------------------------

-- Necesidades de la mascota en el instante `p_now` (deterioro lineal, recortado a [0, 100]).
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
  -- Nunca hacia atrás (p. ej. una transacción que empezó antes que la última escritura).
  p.last_stats_update_at := greatest(p.last_stats_update_at, p_now);
  return p;
end;
$$;

-- Respuesta común de las RPC: mascota + hora del servidor + reglas para proyectar en el cliente.
create or replace function private.pet_payload(
  p public.pets,
  s private.game_settings,
  p_now timestamptz,
  p_extra jsonb default '{}'::jsonb
)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'pet', jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'weight', p.weight,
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
    -- Las necesidades de `pet` corresponden exactamente a este instante (ms desde 1970, UTC).
    'server_now_ms', floor(extract(epoch from p_now) * 1000)::bigint,
    'next_level_experience', p.level * s.experience_per_level,
    'decay_per_hour', jsonb_build_object(
      'hunger', s.hunger_decay_per_hour,
      'hygiene', s.hygiene_decay_per_hour,
      'happiness', s.happiness_decay_per_hour,
      'energy', s.energy_decay_per_hour
    ),
    'pet_reward', jsonb_build_object(
      'amount', s.pet_happiness_reward,
      'cooldown_seconds', s.pet_cooldown_seconds,
      'available_at_ms', case
        when p.last_petted_at is null then null
        else floor(extract(epoch from p.last_petted_at + make_interval(secs => s.pet_cooldown_seconds)) * 1000)::bigint
      end
    )
  ) || coalesce(p_extra, '{}'::jsonb);
$$;

revoke all on function private.decayed_pet(public.pets, private.game_settings, timestamptz) from public;
revoke all on function private.pet_payload(public.pets, private.game_settings, timestamptz, jsonb) from public;

-- -------------------------------------------------------------------------------------
-- RPC públicas (solo jugadores identificados)
-- -------------------------------------------------------------------------------------

-- Mascota del jugador con sus necesidades al momento actual, o `null` si aún no tiene.
-- No escribe nada: solo calcula.
create or replace function public.get_my_pet()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_pet public.pets;
  v_settings private.game_settings;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_pet from public.pets where user_id = v_uid;
  if not found then
    return null;
  end if;

  select * into v_settings from private.game_settings where id;
  return private.pet_payload(private.decayed_pet(v_pet, v_settings, v_now), v_settings, v_now);
end;
$$;

-- Crea la mascota del jugador con los valores iniciales. Idempotente: si ya tiene una (otra
-- pestaña, doble toque, otro dispositivo…), devuelve la existente sin cambiarla.
create or replace function public.create_my_pet(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_name text;
  v_pet public.pets;
  v_settings private.game_settings;
  v_created boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Mismas reglas que el formulario: sin espacios sobrantes, 1–20 caracteres, sin controles.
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
  else
    select * into v_pet from public.pets where user_id = v_uid;
  end if;

  return private.pet_payload(
    private.decayed_pet(v_pet, v_settings, v_now), v_settings, v_now,
    jsonb_build_object('created', v_created)
  );
end;
$$;

-- Caricia: recupera un poco de felicidad si ya ha pasado el tiempo de espera desde la última
-- recompensa. Fuera de ese tiempo no cambia nada (y no escribe).
create or replace function public.pet_my_pet()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_pet public.pets;
  v_settings private.game_settings;
  v_rewarded boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from private.game_settings where id;

  -- Bloqueo de fila: las caricias simultáneas (pestañas, dispositivos) se aplican de una en una.
  select * into v_pet from public.pets where user_id = v_uid for update;
  if not found then
    raise exception 'pet_not_found' using errcode = 'P0002';
  end if;

  v_pet := private.decayed_pet(v_pet, v_settings, v_now);

  if v_pet.last_petted_at is null
     or v_now >= v_pet.last_petted_at + make_interval(secs => v_settings.pet_cooldown_seconds) then
    v_rewarded := true;
    v_pet.happiness := least(100, v_pet.happiness + v_settings.pet_happiness_reward);
    v_pet.last_petted_at := v_now;
    v_pet.last_interaction_at := v_now;
    v_pet.updated_at := v_now;
    v_pet.revision := v_pet.revision + 1;

    update public.pets
    set hunger = v_pet.hunger,
        hygiene = v_pet.hygiene,
        happiness = v_pet.happiness,
        energy = v_pet.energy,
        last_stats_update_at = v_pet.last_stats_update_at,
        last_petted_at = v_pet.last_petted_at,
        last_interaction_at = v_pet.last_interaction_at,
        updated_at = v_pet.updated_at,
        revision = v_pet.revision
    where id = v_pet.id;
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

revoke all on function public.get_my_pet() from public, anon;
revoke all on function public.create_my_pet(text) from public, anon;
revoke all on function public.pet_my_pet() from public, anon;
grant execute on function public.get_my_pet() to authenticated;
grant execute on function public.create_my_pet(text) to authenticated;
grant execute on function public.pet_my_pet() to authenticated;

-- Que la API (PostgREST) vea las funciones nuevas sin esperar.
notify pgrst, 'reload schema';
