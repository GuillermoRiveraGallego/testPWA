---
description: Reanuda el desarrollo de mysterPou desde PROGRESS.md sin repetir operaciones
---

Reanuda el trabajo de mysterPou donde se quedó.

1. Lee `PROGRESS.md` entero: estado de las fases, reglas, diseño y «Siguiente paso exacto».
2. Antes de hacer nada, comprueba el estado real para no repetir operaciones:
   - `git status --short` y `git log --oneline -5` (cambios locales y commits ya hechos; `git log origin/main..main` para ver si falta el push).
   - `npx.cmd supabase migration list --remote` (destino `wloyjhrurbidsxfvkxjp` y migraciones ya aplicadas: no vuelvas a aplicar las que ya figuran como remotas).
   - Usuarios de prueba que hayan quedado: `npx.cmd supabase db query --remote --read-only "select count(*) from auth.users where email like 'mysterpou-e2e-%@example.com'"`. Si hay, bórralos con un `delete` limitado a ese patrón y comprueba que quedan 0.
3. Si el «Siguiente paso exacto» ya está hecho según lo anterior, marca el paso en `PROGRESS.md` y pasa al siguiente.
4. Continúa de forma autónoma respetando todas las reglas de `PROGRESS.md`, y actualízalo al terminar cada paso.
