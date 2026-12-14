-- =====================================================================================
-- mysterPou · Verificación de la fase 5 (alimentación, inventario, peso y experiencia)
-- =====================================================================================
-- Se ejecuta DESPUÉS de la migración, dentro de una transacción con ROLLBACK: no deja datos.
--   npx supabase db query --remote --yes --file supabase/tests/food_inventory_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-0000000000c1', 'verificacion-c@mysterpou.test'),
  ('00000000-0000-4000-8000-0000000000c2', 'verificacion-d@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);

-- Catálogo, comida de bienvenida y comer estando llena.
do $$
declare
  r jsonb;
  c jsonb := public.get_catalog();
begin
  assert jsonb_array_length(c -> 'items') >= 12, 'El catálogo debería tener al menos 12 alimentos';
  assert (select count(*) from jsonb_array_elements(c -> 'items') i
          where i ->> 'category' = 'food' and (i -> 'food' ->> 'hunger')::numeric > 0
            and (i ->> 'price')::int > 0) >= 12, 'Cada alimento tiene precio y valor nutricional';

  r := public.create_my_pet('Glotona');
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":3},{"item_id":"fish","quantity":1},{"item_id":"cookie","quantity":2}]',
    'Una mascota nueva empieza con comida de bienvenida';
  assert (r ->> 'next_level_experience')::int = 100, 'El nivel 1 necesita 100 de experiencia';

  r := public.feed_pet('apple', '10000000-0000-4000-8000-000000000001');
  assert r -> 'result' ->> 'reason' = 'full', 'Con el hambre al 100 % no come';
  assert (r -> 'pet' ->> 'revision')::int = 0, 'Un rechazo no cambia nada';
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":3}]', 'Un rechazo no consume comida';
end;
$$;

reset role;
update public.pets set hunger = 50 where user_id = '00000000-0000-4000-8000-0000000000c1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);

-- Comer, reintentos idempotentes y motivos de rechazo.
do $$
declare
  r jsonb;
begin
  r := public.feed_pet('apple', '10000000-0000-4000-8000-000000000002');
  assert (r -> 'result' ->> 'ok')::boolean, 'Debería comer la manzana';
  assert (r -> 'pet' ->> 'hunger')::numeric = 62, 'La manzana suma 12 de hambre';
  assert (r -> 'pet' ->> 'weight')::numeric = 5.02, 'La manzana suma 0,02 kg';
  assert (r -> 'pet' ->> 'experience')::int = 2, 'La manzana da 2 de experiencia';
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":2}]', 'Se consume una manzana';
  assert (r -> 'pet' ->> 'revision')::int = 1, 'Comer sube la revisión';

  r := public.feed_pet('apple', '10000000-0000-4000-8000-000000000002');
  assert (r ->> 'replayed')::boolean, 'Repetir la misma petición devuelve el resultado original';
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":2}]', 'Un reintento no consume otra vez';
  assert (r -> 'pet' ->> 'revision')::int = 1, 'Un reintento no escribe';

  begin
    perform public.buy_item('apple', 1, '10000000-0000-4000-8000-000000000002');
    assert false, 'Un id de petición no vale para otra acción';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.feed_pet('apple', null);
    assert false, 'Las acciones exigen id de petición';
  exception when invalid_parameter_value then null;
  end;

  r := public.feed_pet('banana', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_owned', 'No puede comer lo que no tiene';
  r := public.feed_pet('no_existe', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'unknown_item', 'Alimento desconocido';
end;
$$;

-- Compras.
do $$
declare
  r jsonb;
begin
  r := public.buy_item('apple', 2, '20000000-0000-4000-8000-000000000001');
  assert (r -> 'result' ->> 'ok')::boolean, 'Debería comprar 2 manzanas';
  assert (r -> 'pet' ->> 'coins')::int = 88, '2 manzanas cuestan 12 monedas';
  assert r -> 'inventory' @> '[{"item_id":"apple","quantity":4}]', 'Se suman al inventario';
  r := public.buy_item('apple', 2, '20000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean and (r -> 'pet' ->> 'coins')::int = 88, 'Un reintento no cobra dos veces';

  r := public.buy_item('cake', 1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'level_locked', 'La tarta necesita nivel 5';
  begin
    perform public.buy_item('apple', 0, gen_random_uuid());
    assert false, 'Cantidad 0 no válida';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.buy_item('apple', 11, gen_random_uuid());
    assert false, 'Cantidad por encima del máximo por compra';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

reset role;
update public.pets set coins = 3, experience = 98, hunger = 10
where user_id = '00000000-0000-4000-8000-0000000000c1';
update public.inventory_items set quantity = 98
where user_id = '00000000-0000-4000-8000-0000000000c1' and item_id = 'cookie';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  r := public.buy_item('fish', 1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_enough_coins', 'Sin monedas suficientes no compra';
  r := public.buy_item('cookie', 2, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'stack_full', 'No supera el máximo por alimento';

  -- Subir de nivel: 98 + 4 (pescado) = 102 ≥ 100 → nivel 2 con 2 de experiencia y 60 monedas.
  r := public.feed_pet('fish', gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean, 'Debería comer el pescado';
  assert (r -> 'pet' ->> 'level')::int = 2 and (r -> 'pet' ->> 'experience')::int = 2, 'Sube al nivel 2';
  assert (r -> 'result' ->> 'level_ups')::int = 1 and (r -> 'result' ->> 'level_up_coins')::int = 60, 'Recompensa de nivel';
  assert (r -> 'pet' ->> 'coins')::int = 63, 'Las monedas de nivel se suman';
  assert (r ->> 'next_level_experience')::int = 140, 'El nivel 2 necesita 140';
  assert not (r -> 'inventory' @> '[{"item_id":"fish"}]'), 'Sin pescado en el inventario';
end;
$$;

-- Peso: límites y metabolismo.
reset role;
update public.pets set weight = 11.9, hunger = 10 where user_id = '00000000-0000-4000-8000-0000000000c1';
insert into public.inventory_items (user_id, item_id, quantity)
values ('00000000-0000-4000-8000-0000000000c1', 'burger', 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$
begin
  assert (public.feed_pet('burger', gen_random_uuid()) -> 'pet' ->> 'weight')::numeric = 12, 'El peso no pasa del máximo';
end;
$$;
reset role;
update public.pets set weight = 5, last_stats_update_at = now() - interval '100 hours'
where user_id = '00000000-0000-4000-8000-0000000000c1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$
declare
  r jsonb := public.get_my_pet();
begin
  assert (r -> 'pet' ->> 'weight')::numeric = 5 - 100 * (r -> 'weight_rules' ->> 'loss_per_hour')::numeric, 'Metabolismo: baja con el tiempo';
end;
$$;
reset role;
update public.pets set weight = 3.1, last_stats_update_at = now() - interval '500 hours'
where user_id = '00000000-0000-4000-8000-0000000000c1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$
begin
  assert (public.get_my_pet() -> 'pet' ->> 'weight')::numeric = 3, 'El peso no baja del mínimo';
end;
$$;

-- Escrituras directas y datos privados.
do $$
begin
  begin
    update public.inventory_items set quantity = 99;
    assert false, 'No se puede modificar el inventario directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.inventory_items (user_id, item_id, quantity)
    values ('00000000-0000-4000-8000-0000000000c1', 'cake', 5);
    assert false, 'No se puede añadir al inventario directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.catalog_items set price = 0;
    assert false, 'No se puede cambiar el catálogo';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from private.action_requests;
    assert false, 'Las peticiones procesadas son privadas';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Aislamiento: el otro jugador no ve el inventario ajeno ni puede comer sin mascota.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$
begin
  assert (select count(*) from public.inventory_items) = 0, 'D no ve el inventario de C';
  begin
    perform public.feed_pet('apple', gen_random_uuid());
    assert false, 'Sin mascota no se puede comer';
  exception when no_data_found then null;
  end;
  perform public.create_my_pet('Bigotes');
  assert (select count(*) from public.inventory_items) = 3, 'D solo ve su comida de bienvenida';
end;
$$;

reset role;
set local role anon;
do $$
begin
  begin
    perform public.get_catalog();
    assert false, 'Sin sesión no hay catálogo';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

do $$
begin
  begin
    update public.inventory_items set quantity = -1 where user_id = '00000000-0000-4000-8000-0000000000c1';
    assert false, 'El inventario nunca puede ser negativo';
  exception when check_violation then null;
  end;
end;
$$;

rollback;

select 'Fase 5: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
