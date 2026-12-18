-- =====================================================================================
-- mysterPou · Verificación del equilibrio más fácil (2026-12-18). Transacción con ROLLBACK.
--   npx supabase db query --remote --yes --file supabase/tests/balance_verify.sql
-- (Las reglas completas del sueño y de los minijuegos están en sleep_verify.sql y
-- minigames_verify.sql, ya con estos valores.)
-- =====================================================================================

begin;

do $$
declare
  s private.game_settings;
begin
  select * into s from private.game_settings where id;
  assert s.energy_decay_per_hour = 2.5, 'Despierta: la energía baja 2,5 por hora';
  assert s.sleep_energy_per_hour = 30, 'Dormida: la energía sube 30 por hora';
  assert s.minigame_daily_coin_cap = 500, 'Tope diario de monedas de los minijuegos: 500';
  assert (select count(*) from private.minigame_rules where max_coins = 50) = 3,
    'Tope por partida: 50 monedas en los tres juegos';
  assert (select coins_per_point from private.minigame_rules where game = 'memory') = 0.0834, 'Memoria';
  assert (select coins_per_point from private.minigame_rules where game = 'catch') = 0.25, 'Atrapa la comida';
  assert (select coins_per_point from private.minigame_rules where game = 'jump') = 0.0425, 'Saltos';
end;
$$;

rollback;

select 'Equilibrio: todas las comprobaciones han pasado (y no se ha guardado nada).' as resultado;
