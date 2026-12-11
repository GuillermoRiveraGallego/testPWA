-- =====================================================================================
-- mysterPou · Verificación de la migración de mascotas
-- =====================================================================================
--
-- Se puede ejecutar en el SQL Editor de Supabase DESPUÉS de la migración. Todo ocurre dentro de
-- una transacción que termina con ROLLBACK: crea dos jugadores temporales, comprueba las reglas y
-- lo deshace todo (no deja usuarios ni mascotas). Si algo falla, se detiene con un error que
-- indica qué comprobación no se cumple.
-- =====================================================================================

begin;

-- Dos jugadores temporales.
insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-00000000000a', 'verificacion-a@mysterpou.test'),
  ('00000000-0000-4000-8000-00000000000b', 'verificacion-b@mysterpou.test');

-- ---------------------------------------------------------------------------------------------
-- Jugador A: primera entrada, creación e idempotencia
-- ---------------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  assert public.get_my_pet() is null, 'Un jugador nuevo no debería tener mascota';

  begin
    perform public.create_my_pet('   ');
    assert false, 'Un nombre vacío debería rechazarse';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.create_my_pet(repeat('x', 21));
    assert false, 'Un nombre de más de 20 caracteres debería rechazarse';
  exception when invalid_parameter_value then null;
  end;

  r := public.create_my_pet('  Michi   Pelusa ');
  assert (r ->> 'created')::boolean, 'La primera creación debería indicar created = true';
  assert r -> 'pet' ->> 'name' = 'Michi Pelusa', 'El nombre debería guardarse normalizado';
  assert (r -> 'pet' ->> 'hunger')::numeric = 100, 'Hambre inicial = 100';
  assert (r -> 'pet' ->> 'hygiene')::numeric = 100, 'Higiene inicial = 100';
  assert (r -> 'pet' ->> 'happiness')::numeric = 100, 'Felicidad inicial = 100';
  assert (r -> 'pet' ->> 'energy')::numeric = 100, 'Energía inicial = 100';
  assert (r -> 'pet' ->> 'level')::int = 1, 'Nivel inicial = 1';
  assert (r -> 'pet' ->> 'experience')::int = 0, 'Experiencia inicial = 0';
  assert (r -> 'pet' ->> 'coins')::int = 100, 'Monedas iniciales = 100';
  assert (r -> 'pet' ->> 'weight')::numeric = 5, 'Peso inicial = 5 kg';

  r := public.create_my_pet('Otro nombre');
  assert not (r ->> 'created')::boolean, 'Crear otra vez no debería crear una segunda mascota';
  assert r -> 'pet' ->> 'name' = 'Michi Pelusa', 'Crear otra vez debería devolver la mascota existente';
  assert (select count(*) from public.pets) = 1, 'El jugador A debería ver exactamente su mascota';
end;
$$;

-- Escrituras directas: prohibidas incluso sobre la propia mascota.
do $$
begin
  begin
    update public.pets set coins = 999999;
    assert false, 'Un jugador no debería poder modificar su mascota directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.pets (user_id, name, weight, hunger, hygiene, happiness, energy, level, experience, coins)
    values ('00000000-0000-4000-8000-00000000000a', 'Trampa', 5, 100, 100, 100, 100, 99, 0, 999999);
    assert false, 'Un jugador no debería poder insertar mascotas directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.pets;
    assert false, 'Un jugador no debería poder borrar mascotas directamente';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Jugador B: aislamiento
-- ---------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  assert (select count(*) from public.pets) = 0, 'B no debería ver la mascota de A';
  assert public.get_my_pet() is null, 'B no debería recibir la mascota de A';
  begin
    perform public.pet_my_pet();
    assert false, 'B no tiene mascota: acariciar debería fallar';
  exception when no_data_found then null;
  end;
  r := public.create_my_pet('Bigotes');
  assert (r ->> 'created')::boolean and r -> 'pet' ->> 'name' = 'Bigotes', 'B debería crear su propia mascota';
  assert (select count(*) from public.pets) = 1, 'B debería ver solo su mascota';
end;
$$;

-- Un visitante sin sesión no puede llamar a las funciones.
reset role;
set local role anon;
do $$
begin
  begin
    perform public.get_my_pet();
    assert false, 'Un usuario anónimo no debería poder leer mascotas';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- ---------------------------------------------------------------------------------------------
-- Restricciones de la tabla (aunque se escribiera con privilegios de administrador)
-- ---------------------------------------------------------------------------------------------
do $$
begin
  begin
    update public.pets set hunger = 101 where user_id = '00000000-0000-4000-8000-00000000000a';
    assert false, 'Una necesidad > 100 debería rechazarse';
  exception when check_violation then null;
  end;
  begin
    update public.pets set energy = -1 where user_id = '00000000-0000-4000-8000-00000000000a';
    assert false, 'Una necesidad < 0 debería rechazarse';
  exception when check_violation then null;
  end;
  begin
    update public.pets set coins = -5 where user_id = '00000000-0000-4000-8000-00000000000a';
    assert false, 'Las monedas negativas deberían rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into public.pets (user_id, name, weight, hunger, hygiene, happiness, energy, level, experience, coins)
    values ('00000000-0000-4000-8000-00000000000a', 'Duplicada', 5, 100, 100, 100, 100, 1, 0, 100);
    assert false, 'Una segunda mascota para el mismo jugador debería rechazarse';
  exception when unique_violation then null;
  end;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Deterioro: simulamos que han pasado 10 h (y 60 h para B) moviendo hacia atrás la última
-- actualización guardada. (now() es fijo dentro de una transacción.)
-- ---------------------------------------------------------------------------------------------
update public.pets
set last_stats_update_at = now() - interval '10 hours', created_at = now() - interval '10 hours'
where user_id = '00000000-0000-4000-8000-00000000000a';
update public.pets
set last_stats_update_at = now() - interval '60 hours', created_at = now() - interval '60 hours'
where user_id = '00000000-0000-4000-8000-00000000000b';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare
  r jsonb;
  before_hunger numeric;
begin
  r := public.get_my_pet();
  -- Deterioro = 10 h × velocidad configurada (por defecto 4, 3, 2,5 y 3,5 puntos por hora).
  assert (r -> 'pet' ->> 'hunger')::numeric = 100 - 10 * (r -> 'decay_per_hour' ->> 'hunger')::numeric, 'Hambre tras 10 h';
  assert (r -> 'pet' ->> 'hygiene')::numeric = 100 - 10 * (r -> 'decay_per_hour' ->> 'hygiene')::numeric, 'Higiene tras 10 h';
  assert (r -> 'pet' ->> 'happiness')::numeric = 100 - 10 * (r -> 'decay_per_hour' ->> 'happiness')::numeric, 'Felicidad tras 10 h';
  assert (r -> 'pet' ->> 'energy')::numeric = 100 - 10 * (r -> 'decay_per_hour' ->> 'energy')::numeric, 'Energía tras 10 h';

  -- Leer no consolida (no escribe): dos lecturas seguidas dan lo mismo y no se aplica dos veces.
  before_hunger := (r -> 'pet' ->> 'hunger')::numeric;
  r := public.get_my_pet();
  assert (r -> 'pet' ->> 'hunger')::numeric = before_hunger, 'Leer dos veces no debería deteriorar dos veces';

  -- Caricia: consolida el deterioro y suma felicidad (recortada a 100).
  r := public.pet_my_pet();
  assert (r ->> 'rewarded')::boolean, 'La primera caricia debería recompensar';
  assert (r -> 'pet' ->> 'happiness')::numeric = least(100, 100 - 10 * 2.5 + 5), 'Felicidad tras la caricia';
  assert (r -> 'pet' ->> 'hunger')::numeric = before_hunger, 'La caricia consolida el deterioro sin aplicarlo dos veces';
  assert (r -> 'pet' ->> 'revision')::bigint = 1, 'La caricia debería subir la revisión';

  -- Segunda caricia dentro del tiempo de espera: sin recompensa y sin cambios.
  r := public.pet_my_pet();
  assert not (r ->> 'rewarded')::boolean, 'Dentro del tiempo de espera no debería haber recompensa';
  assert (r -> 'pet' ->> 'revision')::bigint = 1, 'Sin recompensa no debería escribirse nada';
  assert (r -> 'pet_reward' ->> 'available_at_ms') is not null, 'Debería indicar cuándo vuelve a haber recompensa';
end;
$$;

-- Ha pasado el tiempo de espera: vuelve a recompensar.
reset role;
update public.pets set last_petted_at = now() - interval '11 minutes'
where user_id = '00000000-0000-4000-8000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $$
begin
  assert (public.pet_my_pet() ->> 'rewarded')::boolean, 'Tras el tiempo de espera debería volver a recompensar';
end;
$$;

-- B lleva 60 h sin cuidados: todo recortado a 0 como mínimo (la mascota no muere).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.get_my_pet();
begin
  assert (r -> 'pet' ->> 'hunger')::numeric = 0, 'El hambre no debería bajar de 0';
  assert (r -> 'pet' ->> 'hygiene')::numeric = 0, 'La higiene no debería bajar de 0';
  assert (r -> 'pet' ->> 'energy')::numeric = 0, 'La energía no debería bajar de 0';
  assert (r -> 'pet' ->> 'happiness')::numeric = 0, 'La felicidad no debería bajar de 0';
  assert (r -> 'pet' ->> 'name') = 'Bigotes', 'La mascota sigue ahí aunque esté a 0';
end;
$$;

reset role;
rollback;

select 'Todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
