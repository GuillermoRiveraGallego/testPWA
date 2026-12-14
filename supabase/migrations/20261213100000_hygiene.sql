-- =====================================================================================
-- mysterPou · Fase 6 — Higiene y baño
-- =====================================================================================
--
-- El baño (enjabonar y aclarar) se juega en el cliente; al terminarlo, `wash_pet` deja la
-- higiene al 100 %. La experiencia y la felicidad del baño solo se conceden si la mascota estaba
-- sucia de verdad (ha ganado al menos `wash_min_gain` puntos de higiene): lavar una y otra vez a
-- una mascota limpia no da recompensas. Con la higiene casi al máximo, el servidor responde
-- `already_clean` y no cambia nada.
--
-- Migración idempotente y no destructiva.
-- =====================================================================================

alter table private.game_settings
  -- Por encima de esta higiene ya está limpia (no se lava).
  add column if not exists wash_clean_threshold numeric(6, 3) not null default 99,
  -- Higiene mínima que hay que recuperar para ganar experiencia y felicidad.
  add column if not exists wash_min_gain numeric(6, 3) not null default 10,
  add column if not exists wash_experience integer not null default 4,
  add column if not exists wash_happiness numeric(6, 3) not null default 3;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'game_settings_phase6_ranges' and conrelid = 'private.game_settings'::regclass
  ) then
    alter table private.game_settings add constraint game_settings_phase6_ranges check (
      wash_clean_threshold between 0 and 100
      and wash_min_gain between 0 and 100
      and wash_experience between 0 and 1000
      and wash_happiness between 0 and 100
    );
  end if;
end;
$$;

-- Bañar a la mascota (al terminar de aclarar la espuma).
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

  if v_pet.hygiene >= v_settings.wash_clean_threshold then
    return private.pet_payload(v_pet, v_settings, v_now, jsonb_build_object('result',
      jsonb_build_object('action', 'wash', 'ok', false, 'reason', 'already_clean')));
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

revoke all on function public.wash_pet(uuid) from public, anon;
grant execute on function public.wash_pet(uuid) to authenticated;

notify pgrst, 'reload schema';
