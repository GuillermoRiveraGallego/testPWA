import type { KeyValueStorage } from './PetStore';
import type { Clock } from './petTypes';

/** Reloj del navegador: monotónico para medir tiempo y hora del dispositivo solo como respaldo. */
export const browserClock: Clock = {
  monotonicNow: () => performance.now(),
  wallNow: () => Date.now(),
};

/** localStorage tolerante a fallos (modo privado, cuota llena, almacenamiento bloqueado…). */
export const browserStorage: KeyValueStorage = {
  getItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Sin copia local: el juego sigue funcionando con conexión.
    }
  },
  removeItem(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nada que hacer.
    }
  },
};

const LAST_PLAYER_KEY = 'mysterpou:last-player';

/**
 * Último jugador identificado en este dispositivo. Sin conexión y con el token caducado, la sesión
 * sigue abierta pero sin datos del usuario: este identificador (no es un token) permite abrir su
 * copia local de la mascota.
 */
export const lastPlayer = {
  get: () => browserStorage.getItem(LAST_PLAYER_KEY),
  set: (userId: string) => browserStorage.setItem(LAST_PLAYER_KEY, userId),
};
