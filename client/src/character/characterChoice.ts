import { useSyncExternalStore } from 'react';
import {
  getCharacterVariant,
  type CharacterVariant,
  type CharacterVariantId,
} from './characterAssets';

/**
 * Figura elegida por el jugador (gatito, barbudo…). Es una preferencia visual: se guarda en este
 * dispositivo y no se envía al servidor.
 */

const STORAGE_KEY = 'mysterpou:character';

const listeners = new Set<() => void>();
let current: CharacterVariant = getCharacterVariant(read());

function read(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export const characterChoice = {
  get: (): CharacterVariant => current,

  set(id: CharacterVariantId) {
    const next = getCharacterVariant(id);
    if (next.id === current.id) return;
    current = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next.id);
    } catch {
      // Sin almacenamiento (modo privado…): la elección dura hasta cerrar la app.
    }
    listeners.forEach((listener) => listener());
  },

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Figura elegida; el componente se vuelve a dibujar al cambiarla. */
export function useCharacterVariant(): CharacterVariant {
  return useSyncExternalStore(characterChoice.subscribe, characterChoice.get);
}
