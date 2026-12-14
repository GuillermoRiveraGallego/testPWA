-- =====================================================================================
-- mysterPou · Endurecimiento tras la revisión de seguridad (fases 5–9)
-- =====================================================================================
--
-- * Precisión: las necesidades y el peso se guardan con 8 decimales. Con 3 (necesidades) o 5
--   (peso), una serie de escrituras muy seguidas redondeaba el deterioro a 0 y podía «congelar»
--   las necesidades (o acelerar la recuperación de energía al dormir). Ampliar la precisión no
--   pierde datos.
-- * Registro de peticiones acotado: como mucho las 200 más recientes por jugador (además de la
--   caducidad de 72 h). Repetir acciones gratuitas no puede llenar la base de datos.
-- * `equip_item` con lo que ya está puesto no escribe nada (`already_equipped`).
-- * Dormirse abandona la partida en curso: no se puede cobrar un minijuego dormida.
-- * Nombres: los espacios, tabuladores o saltos de línea de los extremos se quitan antes de
--   validar (antes acababan en un error de restricción en lugar de `invalid_pet_name`).
-- * `wake_pet` nunca informa de minutos negativos.
-- * Índice para la suma diaria de premios de minijuegos y `revoke` explícito del esquema privado.
--
-- Migración idempotente y no destructiva. Las migraciones se aplican EN ORDEN con la CLI; no se
-- debe volver a ejecutar a mano un archivo antiguo suelto (reinstalaría versiones anteriores de
-- las funciones).
-- =====================================================================================

revoke all on schema private from anon, authenticated;

-- -------------------------------------------------------------------------------------
-- Precisión de necesidades y peso
-- -------------------------------------------------------------------------------------
do $$
begin
  if (
    select numeric_scale from information_schema.columns
    where table_schema = 'public' and table_name = 'pets' and column_name = 'hunger'
  ) < 8 then
    alter table public.pets
      alter column hunger type numeric(11, 8),
      alter column hygiene type numeric(11, 8),
      alter column happiness type numeric(11, 8),
      alter column energy type numeric(11, 8);
  end if;
  if (
    select numeric_scale from information_schema.columns
    where table_schema = 'public' and table_name = 'pets' and column_name = 'weight'
  ) < 8 then
    alter table public.pets alter column weight type numeric(11, 8);
  end if;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Suma diaria de premios: índice para no recorrer todo el historial
-- -------------------------------------------------------------------------------------
create index if not exists minigame_sessions_user_finished_idx
  on public.minigame_sessions (user_id, finished_at)
  where status = 'finished';

-- -------------------------------------------------------------------------------------
-- Registro de peticiones acotado por jugador
-- -------------------------------------------------------------------------------------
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
  -- Como mucho las 200 más recientes de cada jugador.
  delete from private.action_requests
  where user_id = p_uid
    and request_id in (
      select request_id from private.action_requests
      where user_id = p_uid
      order by created_at desc, request_id
      offset 200
    );
$$;
revoke all on function private.remember_request(uuid, uuid, text, jsonb, timestamptz, private.game_settings) from public;

-- -------------------------------------------------------------------------------------
-- Crear mascota: normalizar el nombre antes de validarlo
-- -------------------------------------------------------------------------------------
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
  -- Cualquier secuencia de espacios (también tabuladores o saltos de línea) cuenta como un espacio
  -- y se quitan los de los extremos.
  v_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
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

-- -------------------------------------------------------------------------------------
-- Equipar lo que ya está puesto: no escribe nada
-- -------------------------------------------------------------------------------------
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
  else
    select item_id into v_replaced from public.equipped_items
    where user_id = v_uid and slot = v_item.slot;
    if v_replaced = v_item.id then
      v_reason := 'already_equipped';
    end if;
  end if;
  if v_reason is not null then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'equip', 'ok', false, 'reason', v_reason, 'item_id', p_item_id)));
  end if;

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

-- -------------------------------------------------------------------------------------
-- Dormir abandona la partida en curso; despertar nunca da minutos negativos
-- -------------------------------------------------------------------------------------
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

  -- Dormida no se juega: la partida que hubiera en curso se abandona (sin premio).
  update public.minigame_sessions
  set status = 'abandoned', finished_at = v_now
  where user_id = v_uid and status = 'active';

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

  v_minutes := greatest(0, floor(extract(epoch from (v_now - v_pet.sleeping_since)) / 60));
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

revoke all on function public.create_my_pet(text) from public, anon;
revoke all on function public.equip_item(text, uuid) from public, anon;
revoke all on function public.sleep_pet(uuid) from public, anon;
revoke all on function public.wake_pet(uuid) from public, anon;
grant execute on function public.create_my_pet(text) to authenticated;
grant execute on function public.equip_item(text, uuid) to authenticated;
grant execute on function public.sleep_pet(uuid) to authenticated;
grant execute on function public.wake_pet(uuid) to authenticated;

notify pgrst, 'reload schema';
