import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth';
import { petEvents } from '../../character/petEvents';
import { supabaseCatalogApi, supabasePetApi } from '../../services/pets/petApi';
import { CatalogStore } from '../catalog/CatalogStore';
import { browserClock, browserStorage, newRequestId } from './browserDeps';
import { CatalogContext, PetContext } from './PetContext';
import { PetStore } from './PetStore';
import { NEED_IDS, type ActionResult } from './petTypes';

/** Al volver a primer plano, se sincroniza si los datos tienen más de un minuto. */
const REFRESH_ON_VISIBLE_AFTER_MS = 60_000;
/** Con la app abierta, se sincroniza cada 5 minutos (cambios desde otros dispositivos). */
const PERIODIC_REFRESH_MS = 5 * 60_000;

/** Traduce el resultado de una acción a los avisos visuales (+N en el HUD, subida de nivel). */
function announce(result: ActionResult, level: number) {
  if (!result.ok) return;
  for (const need of NEED_IDS) {
    const amount = result.effects[need] ?? 0;
    if (amount >= 0.5) petEvents.emit({ type: 'reward', need, amount });
  }
  const experience = result.effects.experience ?? 0;
  if (experience > 0) petEvents.emit({ type: 'gain', kind: 'experience', amount: experience });
  const spent = typeof result.data.coins_spent === 'number' ? result.data.coins_spent : 0;
  const coins = (result.effects.coins ?? 0) + result.levelUpCoins - spent;
  if (coins !== 0) petEvents.emit({ type: 'gain', kind: 'coins', amount: coins });
  if (result.levelUps > 0) {
    petEvents.emit({ type: 'level-up', level, coins: result.levelUpCoins });
  }
}

/**
 * Estado de la mascota del jugador y catálogo. Debe montarse con `key={userId}`: cada jugador
 * tiene su propia instancia y su propia copia local.
 */
export function PetProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { remoteAvailable } = useAuth();
  const [catalog] = useState(() => new CatalogStore(supabaseCatalogApi, browserStorage));
  const [store] = useState(
    () =>
      new PetStore({
        userId,
        api: supabasePetApi,
        storage: browserStorage,
        clock: browserClock,
        newRequestId,
        onReward: (amount) => petEvents.emit({ type: 'reward', need: 'happiness', amount }),
        onResult: (result, payload) => {
          announce(result, payload.pet.level);
          // El catálogo ha cambiado en el servidor: se vuelve a pedir.
          if (result.reason === 'unknown_item') void catalog.load(true);
        },
      }),
  );

  // Sincroniza al arrancar y cada vez que vuelve la conexión (con sesión validada).
  useEffect(() => {
    store.setRemoteAvailable(remoteAvailable);
    if (remoteAvailable) void catalog.load();
  }, [store, catalog, remoteAvailable]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible')
        void store.refreshIfStale(REFRESH_ON_VISIBLE_AFTER_MS);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void store.refreshIfStale(PERIODIC_REFRESH_MS);
    }, PERIODIC_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [store]);

  // Acariciar a la mascota (lo detecta la escena 3D) pide la recompensa al servidor.
  useEffect(
    () =>
      petEvents.subscribe((event) => {
        if (event.type === 'petted') void store.pet();
      }),
    [store],
  );

  return (
    <CatalogContext.Provider value={catalog}>
      <PetContext.Provider value={store}>{children}</PetContext.Provider>
    </CatalogContext.Provider>
  );
}
