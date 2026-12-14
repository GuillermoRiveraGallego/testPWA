-- =====================================================================================
-- mysterPou · Verificación de la fase 9 (tienda y personalización). Transacción con ROLLBACK.
--   npx supabase db query --remote --yes --file supabase/tests/shop_verify.sql
-- =====================================================================================

begin;

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-0000000000c9', 'verificacion-i@mysterpou.test'),
  ('00000000-0000-4000-8000-0000000000d9', 'verificacion-j@mysterpou.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
  c jsonb := public.get_catalog();
begin
  assert (select count(*) from jsonb_array_elements(c -> 'items') i where i ->> 'category' = 'accessory') >= 12, 'Accesorios';
  assert (select count(*) from jsonb_array_elements(c -> 'items') i where i ->> 'category' = 'decoration') >= 8, 'Decoración';
  assert (select count(*) from jsonb_array_elements(c -> 'items') i where i ->> 'category' = 'room_style') >= 8, 'Estilos';
  assert (select count(*) from jsonb_array_elements(c -> 'items') i where (i ->> 'min_level')::int > 1 and i ->> 'category' <> 'food') >= 10, 'Algunos se desbloquean por nivel';

  r := public.create_my_pet('Presumida');
  assert r -> 'equipment' = '{}'::jsonb, 'Sin nada puesto al empezar';

  r := public.equip_item('bow_pink', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_owned_item', 'No se puede poner lo que no se tiene';
  r := public.equip_item('apple', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_equippable', 'La comida no se equipa';

  r := public.buy_item('bow_pink', 1, gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean and (r -> 'pet' ->> 'coins')::int = 50, 'Compra el lazo (50)';
  begin
    perform public.buy_item('bow_pink', 2, gen_random_uuid());
    assert false, 'Los accesorios se compran de uno en uno';
  exception when invalid_parameter_value then null;
  end;
  r := public.buy_item('bow_pink', 1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'already_owned', 'No se compra dos veces';
  r := public.buy_item('crown_gold', 1, gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'level_locked', 'La corona necesita nivel 5';

  r := public.equip_item('bow_pink', '70000000-0000-4000-8000-000000000001');
  assert r -> 'equipment' ->> 'head' = 'bow_pink', 'Se pone el lazo en la cabeza';
  r := public.equip_item('bow_pink', '70000000-0000-4000-8000-000000000001');
  assert (r ->> 'replayed')::boolean, 'Reintento idempotente';

  r := public.unequip_slot('head', gen_random_uuid());
  assert (r -> 'result' ->> 'ok')::boolean and r -> 'equipment' = '{}'::jsonb, 'Se lo quita';
  r := public.unequip_slot('head', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_equipped', 'Nada que quitar';
end;
$$;

-- Con más nivel y monedas: estilo y decoración de habitación, y cambiar de accesorio.
reset role;
update public.pets set level = 5, coins = 2000 where user_id = '00000000-0000-4000-8000-0000000000c9';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c9","role":"authenticated"}', true);

do $$
declare
  r jsonb;
begin
  perform public.buy_item('crown_gold', 1, gen_random_uuid());
  perform public.buy_item('hat_top', 1, gen_random_uuid());
  perform public.buy_item('style_kitchen_mint', 1, gen_random_uuid());
  perform public.buy_item('deco_plant', 1, gen_random_uuid());
  perform public.equip_item('crown_gold', gen_random_uuid());
  r := public.equip_item('hat_top', gen_random_uuid());
  assert r -> 'equipment' ->> 'head' = 'hat_top', 'Cambiar de sombrero sustituye al anterior';
  assert r -> 'result' ->> 'replaced' = 'crown_gold', 'Indica lo que se ha quitado';
  perform public.equip_item('style_kitchen_mint', gen_random_uuid());
  r := public.equip_item('deco_plant', gen_random_uuid());
  assert r -> 'equipment' ->> 'style:kitchen' = 'style_kitchen_mint', 'Estilo de la cocina guardado';
  assert r -> 'equipment' ->> 'decor:kitchen' = 'deco_plant', 'Decoración de la cocina guardada';
  assert (r -> 'pet' ->> 'coins')::int = 2000 - 300 - 120 - 150 - 80, 'Cobra cada compra una vez';

  begin
    insert into public.equipped_items (user_id, slot, item_id)
    values ('00000000-0000-4000-8000-0000000000c9', 'head', 'crown_gold');
    assert false, 'No se puede equipar directamente';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Aislamiento.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d9","role":"authenticated"}', true);
do $$
declare
  r jsonb;
begin
  assert (select count(*) from public.equipped_items) = 0, 'No ve lo equipado por otros';
  r := public.create_my_pet('Otra');
  r := public.equip_item('hat_top', gen_random_uuid());
  assert r -> 'result' ->> 'reason' = 'not_owned_item', 'No puede ponerse lo que compró otro';
end;
$$;

reset role;
rollback;

select 'Fase 9: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
