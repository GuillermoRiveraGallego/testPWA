import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { PetContext } from './PetContext';
import type { PetStore, PetStoreState } from './PetStore';
import type { NeedValues } from './petTypes';

/** Cada cuánto se recalculan en pantalla las necesidades (bajan unos pocos puntos por hora). */
const NEEDS_REFRESH_MS = 15_000;

export function usePetStore(): PetStore {
  const store = useContext(PetContext);
  if (!store) throw new Error('usePetStore debe usarse dentro de <PetProvider>.');
  return store;
}

export function usePetState(): PetStoreState {
  const store = usePetStore();
  return useSyncExternalStore(store.subscribe, store.getState);
}

/**
 * Necesidades actuales estimadas. Se recalculan cada pocos segundos (sin peticiones: con las
 * velocidades que envía el servidor) y cada vez que llega un estado nuevo del servidor.
 */
export function usePetNeeds(): NeedValues | null {
  const store = usePetStore();
  const [needs, setNeeds] = useState(() => store.needs());

  useEffect(() => {
    const update = () => setNeeds(store.needs());
    const unsubscribe = store.subscribe(update);
    const timer = window.setInterval(update, NEEDS_REFRESH_MS);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [store]);

  return needs;
}
