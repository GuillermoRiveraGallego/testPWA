import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth';
import { petEvents } from '../../character/petEvents';
import { supabasePetApi } from '../../services/pets/petApi';
import { browserClock, browserStorage } from './browserDeps';
import { PetContext } from './PetContext';
import { PetStore } from './PetStore';

/** Al volver a primer plano, se sincroniza si los datos tienen más de un minuto. */
const REFRESH_ON_VISIBLE_AFTER_MS = 60_000;
/** Con la app abierta, se sincroniza cada 5 minutos (cambios desde otros dispositivos). */
const PERIODIC_REFRESH_MS = 5 * 60_000;

/**
 * Estado de la mascota del jugador. Debe montarse con `key={userId}`: cada jugador tiene su propia
 * instancia y su propia copia local.
 */
export function PetProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { remoteAvailable } = useAuth();
  const [store] = useState(
    () =>
      new PetStore({
        userId,
        api: supabasePetApi,
        storage: browserStorage,
        clock: browserClock,
        onReward: (amount) => petEvents.emit({ type: 'reward', need: 'happiness', amount }),
      }),
  );

  // Sincroniza al arrancar y cada vez que vuelve la conexión (con sesión validada).
  useEffect(() => store.setRemoteAvailable(remoteAvailable), [store, remoteAvailable]);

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

  return <PetContext.Provider value={store}>{children}</PetContext.Provider>;
}
