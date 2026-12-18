# mysterPou · Progreso del desarrollo autónomo (fases 5–9)

> Este archivo es la fuente de verdad para continuar el trabajo si la sesión se interrumpe.
> Se actualiza al terminar cada paso. Para reanudar: ver «Cómo reanudar» al final.

## Estado

| Fase                                 | Estado                                                               |
| ------------------------------------ | -------------------------------------------------------------------- |
| 4 · Persistencia y necesidades       | ✅ Publicada (commit `9d5c142`, migración `20261211150000` aplicada) |
| 5 · Alimentación, inventario y peso  | ✅ Publicada                                                         |
| 6 · Higiene y baño                   | ✅ Publicada                                                         |
| 7 · Dormir y energía                 | ✅ Publicada                                                         |
| 8 · Minijuegos, monedas y progresión | ✅ Publicada                                                         |
| 9 · Tienda y personalización         | ✅ Publicada                                                         |
| Publicación final                    | ✅ Publicada (commit «feat: fases 5 a 9» en `main`)                  |

**Siguiente paso exacto:** nada pendiente de las fases 5–9. Tras el push: comprobar que GitHub Pages sirve el bundle nuevo y repetir una prueba E2E contra https://guillermoriveragallego.github.io/testPWA/ (borrando después los usuarios de prueba).

## Reglas (no cambian)

- Solo el proyecto Supabase `wloyjhrurbidsxfvkxjp`. Antes de cada operación remota: `npx.cmd supabase migration list --remote` (comprueba destino e historial), luego `db push --remote --dry-run`, luego `db push --remote --yes`, y verificación con `supabase/tests/*.sql` (transacción con ROLLBACK).
- Migraciones idempotentes y no destructivas (`if not exists`, `create or replace`, `on conflict do nothing`). Sin resets ni borrados masivos.
- RLS en todas las tablas; todas las escrituras por RPC `security definer` con `search_path = ''` y `now()` del servidor. El cliente nunca envía monedas, experiencia, estadísticas ni horas.
- Usuarios de prueba: solo `mysterpou-e2e-*@example.com`; se borran al terminar cada verificación (`delete from auth.users where email like 'mysterpou-e2e-%@example.com'`, cascada) y se comprueba que quedan 0.
- No tocar el GLB, otros repos ni la configuración global. Sin GitHub Actions. Sin commit/push hasta la publicación final.
- Tras cada fase: `pnpm check` (tsc, ESLint, Prettier, tests), migración verificada, E2E en móvil, regresión.

## Diseño (decidido)

### Servidor

- `private.game_settings`: se amplía con columnas nuevas (equilibrio centralizado).
- Fase 5: `public.catalog_items` (catálogo: food/accessory/decoration/room_style, precio, nivel mínimo, ranura, efectos de comida), `public.inventory_items` (user_id, item_id, quantity ≥ 0), `private.action_requests` (idempotencia por `request_id` uuid del cliente), peso con metabolismo lineal y límites, curva de experiencia `base + por_nivel × nivel` con recompensa en monedas al subir de nivel. RPC: `get_catalog`, `buy_item(p_item_id, p_quantity, p_request_id)`, `feed_pet(p_item_id, p_request_id)`.
- Fase 6: `wash_pet(p_request_id)` (higiene a 100, XP solo si la ganancia es suficiente).
- Fase 7: `pets.sleeping_since`; deterioro por tramos (dormida: energía +12,5/h, el resto a la mitad; se despierta sola con la energía llena). Energía despierta −3,5/h (0 en ~28,5 h). RPC `sleep_pet` (solo con energía < 90), `wake_pet`. Comer, bañarse y las recompensas por caricias bloqueadas mientras duerme.
- Fase 8: `public.minigame_sessions` (un solo uso, caducan), `public.minigame_records`; RPC `start_minigame(p_game)` (gasta energía) y `finish_minigame(p_session_id, p_score)` (valida duración y ritmo máximo de puntos, topes por partida y diarios, calcula monedas/XP/felicidad/peso en el servidor).
- Fase 9: `public.equipped_items` (user_id, slot, item_id); RPC `equip_item`, `unequip_slot`; catálogo de accesorios, decoración y estilos de habitación.
- Todas las RPC devuelven el estado completo (mascota + inventario + equipamiento + récords) con `revision` para ordenar respuestas.

### Cliente

- `PetStore` amplía su estado con inventario, equipamiento, récords y sueño; acciones con `request_id`, bloqueadas sin conexión con mensaje claro.
- Catálogo con copia local; visuales por id en el cliente (SVG y geometrías de Three.js).
- Peso: deformación por vértices solo de la malla `Cuerpo` (clonada) y desplazamiento de ojos, orejas, boca y bigotes para que no se deformen.
- Sonidos generados con Web Audio, con botón de silencio.

## Registro

- 2026-12-18 · Recoger cacas da 3 monedas: migración `20261218110000_poop_coins.sql` (ensayada antes en remoto dentro de una transacción con ROLLBACK, luego list → dry-run → push), `collect_poop` idempotente, `pets.poops_collected` con trigger que olvida las recogidas al subir la higiene, `poops` en la respuesta. Verificado en remoto con `poops_verify.sql` y las 8 verificaciones anteriores; E2E real con supabase-js (`mysterpou-e2e-*`, borrado: quedan 0). Cliente: acción `collect-poop`, «+3» de monedas. `pnpm check` OK (71 pruebas).
- 2026-12-18 · Más fácil de jugar: migración `20261218100000_easier_balance.sql` aplicada (list → dry-run → push) y verificada en remoto con `balance_verify.sql` y las 7 verificaciones anteriores (actualizadas `sleep_verify.sql` y `minigames_verify.sql` a los valores nuevos): energía −2,5/h despierta y +30/h dormida; minijuegos +25 % de monedas por punto, 50 por partida y 500 al día. Cliente: cacas en el suelo al ensuciarse (`PoopLayer.tsx`, `poops.ts`), se recogen tocándolas y se van con el baño; comprobado en navegador con una página temporal ya borrada. `pnpm check` OK (69 pruebas).
- 2026-12-18 · Segunda figura: `barbudo.glb` (76 KB, preparado con el contrato de nombres del gatito y verificado: jerarquía, morphs, 9 clips y poses renderizadas) y `barbudo.webp`. Selector «Figura» en el menú de la cuenta (guardado en el dispositivo, `characterChoice.ts`). El peso deforma también pelo y barba y desplaza cejas, pendiente y boca (la boca, al tener varios materiales, es un grupo: antes no se desplazaba ni con el gatito). Sombreros sobre el pelo, collares por fuera de la barba, espuma sobre pelo y barba y suciedad nunca debajo. `pnpm check` OK (66 pruebas), `pnpm build` OK (ambos GLB precacheados), comprobado en navegador con una página temporal ya borrada. Sin commit ni despliegue.
- 2026-12-14 · Regresión final contra Supabase real: fases 4, 5, 6, 7, 8 y 9 y sin conexión, todo OK (corregido: un aviso igual aún visible hacía que tocar un minijuego sin conexión no diera respuesta; ahora el aviso reaparece). `pnpm check` OK (62 pruebas), `pnpm run deploy`, 7 migraciones aplicadas en remoto. Usuarios de prueba: 0.
- 2026-12-14 · Revisión independiente del SQL: sin agujeros de privilegios ni de economía. Correcciones en `20261217100000_hardening.sql` (aplicada y verificada con `hardening_verify.sql` + las 6 verificaciones anteriores): precisión de 8 decimales, registro de peticiones acotado (200/jugador), `already_equipped` sin escritura, dormir abandona la partida, normalización de nombres, `revoke` del esquema privado e índice de premios diarios. Cliente: avisos repetidos que se renuevan (antes un aviso igual visible bloqueaba el nuevo), columna de estado arriba a la derecha (la etiqueta «Sin conexión» quedaba tapada).
- 2026-12-14 · Publicación final (en curso): `supabase db advisors` sin avisos nuevos salvo los esperados (RPC ejecutables por `authenticated`) y dos previos (`rls_auto_enable`, protección de contraseñas filtradas). README actualizado con las fases 5–9. `pnpm check` OK (62 pruebas). Revisión independiente del SQL y regresión E2E completa (`verify/run-all.sh` en el scratchpad) en marcha.
- 2026-12-14 · Fase 9: migración `20261216100000_shop.sql` aplicada y verificada (`shop_verify.sql`). Cliente: tienda por categorías con vista previa, compra que equipa, poner/quitar, accesorios 3D (`character/accessories.ts`), 8 estilos y 8 decoraciones de habitación. Corregido un bucle infinito al recolocar accesorios de cuello (prueba unitaria añadida). 62 pruebas OK. E2E real `phase9-e2e.mjs` OK. Usuarios de prueba borrados (0).
- 2026-12-14 · Fase 8: migración `20261215100000_minigames.sql` aplicada y verificada (`minigames_verify.sql`: sesiones de un solo uso, ritmo máximo, partidas cortas, tope diario, caducidad, aislamiento). Cliente: Memoria, Atrapa la comida y Saltos (motores sin re-render por fotograma), pantalla de partida (inicio → juego → resultado del servidor, otra vez, reintentar guardar), escena 3D pausada al jugar, hoja de nivel. 56 pruebas OK. E2E real `phase8-e2e.mjs` OK (21 comprobaciones). Usuarios de prueba borrados (0).
- 2026-12-14 · Fase 7: migración `20261214100000_sleep.sql` aplicada y verificada (`sleep_verify.sql`); prueba de propiedad (300 casos) de que el sueño por tramos con despertar automático da lo mismo consolidado por partes. Cliente: interruptor de luz, oscurecimiento gradual, clip `Dormir`, «Zzz», aviso fuera del dormitorio, acciones bloqueadas. 51 pruebas OK. E2E real `phase7-e2e.mjs` OK (18 comprobaciones). Usuarios de prueba borrados (0).
- 2026-12-14 · Fase 6: migración `20261213100000_hygiene.sql` aplicada y verificada (`hygiene_verify.sql`). Cliente: `character/bathFx.ts` (espuma con raycasting sobre el cuerpo, manchas de suciedad), baño con jabón y ducha arrastrables o automáticos, olor y mosca si está muy sucia. 46 pruebas OK. E2E real `phase6-e2e.mjs` OK (corregido: temporizadores del jabón automático seguían al salir del baño). Usuarios de prueba borrados (0).
- 2026-12-14 · Fase 5 · cliente: estado ampliado (inventario, peso, resultados), acciones con `request_id` y reintento idempotente, catálogo con copia local, cocina (arrastrar/tocar comida, ojos que la siguen, boca que se abre, clip `Comer`, «¡Estoy llena!»), despensa, peso 3D (`character/bodyShape.ts`), celebración de nivel, sonidos con silencio, avisos. `pnpm check` OK (42 pruebas). E2E real `phase5-e2e.mjs` (scratchpad) OK: 24 comprobaciones; usuarios de prueba borrados (0).
- 2026-12-14 · Fase 5 · servidor: migración `20261212100000_food_inventory.sql` probada en PGlite (dos veces, jugador antiguo compatible) y **aplicada** en remoto (dry-run → push). `pets_verify.sql` y `food_inventory_verify.sql` pasan en remoto sin dejar datos. La mascota real existente recibió la comida de bienvenida (3 filas). Catálogo: 15 alimentos.
- 2026-12-11 · Revisión inicial: repo limpio, Pages sirve `9d5c142`, migración de la fase 4 aplicada. Inspección del GLB: `Gatito` > `Cuerpo` (malla propia), `Oreja_*`, `Ojo_*` (`Iris`, `Pupila`, `Parpado`), `Boca` (morphs), `Bigotes`; clips `Comer`, `Dormir`, `Triste`, `Sorpresa`, `Feliz`, `Respirar`, `Parpadeo`, `Mirar_alrededor`, `Orejas`.

## Cómo reanudar

1. Abre una terminal en la carpeta del proyecto.
2. Cuando vuelva a haber cuota, ejecuta `pwsh scripts/resume-claude.ps1` (o, para esperar hasta una hora concreta, `pwsh scripts/resume-claude.ps1 -At 17:05`). El script espera si se lo pides y abre Claude Code en esta misma conversación con el comando `/continuar`.
3. `/continuar` (`.claude/commands/continuar.md`) hace que Claude lea este archivo, compruebe el estado real (git, migraciones remotas, usuarios de prueba) y siga desde el «Siguiente paso exacto» sin repetir lo ya hecho.

El script no cambia permisos ni configuración: Claude Code se abre con tu configuración habitual.
