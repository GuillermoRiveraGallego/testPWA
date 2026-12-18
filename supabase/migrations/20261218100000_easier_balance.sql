-- =====================================================================================
-- mysterPou · Equilibrio más fácil (2026-12-18)
-- =====================================================================================
--
-- * Energía: despierta baja 2,5 puntos por hora (antes 3,5: de 100 a 0 en 40 h en vez de 28,5 h)
--   y dormida sube 30 por hora (antes 12,5: de 0 a 100 en 3 h 20 min en vez de 8 h).
-- * Minijuegos: un 25 % más de monedas por punto, tope por partida de 50 (antes 40) y tope diario
--   de 500 (antes 400). La experiencia no cambia.
--
-- Las necesidades se guardan consolidadas con su hora: el ritmo nuevo se aplica desde la última
-- consolidación de cada mascota (un poco más de energía para quien lleve tiempo sin entrar).
--
-- Migración idempotente y no destructiva: solo actualiza valores de equilibrio.
-- =====================================================================================

update private.game_settings
set energy_decay_per_hour = 2.5,
    sleep_energy_per_hour = 30,
    minigame_daily_coin_cap = 500
where id;

update private.minigame_rules as r
set coins_per_point = v.coins_per_point, max_coins = v.max_coins
from (
  values
    -- Memoria: ~400 puntos = 33 monedas (antes 26).
    ('memory', 0.0834::numeric, 50),
    -- Atrapa la comida: ~100 puntos = 25 monedas (antes 20).
    ('catch', 0.25::numeric, 50),
    -- Saltos: ~600 puntos = 25 monedas (antes 20).
    ('jump', 0.0425::numeric, 50)
) as v (game, coins_per_point, max_coins)
where r.game = v.game;
