import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { CatalogState, CatalogStore } from '../catalog/CatalogStore';
import { CatalogContext, PetContext } from './PetContext';
import type { PetVitals } from './petMath';
import type { PetStore, PetStoreState } from './PetStore';
import type { NeedValues } from './petTypes';

/** Cada cuánto se recalculan en pantalla las necesidades (bajan unos pocos puntos por hora). */
const VITALS_REFRESH_MS = 15_000;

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
 * Necesidades, peso y sueño actuales estimados. Se recalculan cada pocos segundos (sin peticiones:
 * con las reglas que envía el servidor) y cada vez que llega un estado nuevo del servidor.
 */
export function usePetVitals(refreshMs = VITALS_REFRESH_MS): PetVitals | null {
  const store = usePetStore();
  const [vitals, setVitals] = useState(() => store.vitals());

  useEffect(() => {
    const update = () => setVitals(store.vitals());
    const unsubscribe = store.subscribe(update);
    const timer = window.setInterval(update, refreshMs);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [store, refreshMs]);

  return vitals;
}

export function usePetNeeds(): NeedValues | null {
  return usePetVitals()?.needs ?? null;
}

export function useCatalogStore(): CatalogStore {
  const store = useContext(CatalogContext);
  if (!store) throw new Error('useCatalogStore debe usarse dentro de <PetProvider>.');
  return store;
}

export function useCatalog(): CatalogState {
  const store = useCatalogStore();
  return useSyncExternalStore(store.subscribe, store.getState);
}
