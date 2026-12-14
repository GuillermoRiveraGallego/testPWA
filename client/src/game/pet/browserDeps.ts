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

/** Id único de cada acción (el servidor lo usa para no aplicar dos veces un reintento). */
export function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Navegadores sin randomUUID: UUID v4 con getRandomValues.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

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
