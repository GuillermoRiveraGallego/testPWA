/**
 * Tipos del estado de la mascota en el cliente.
 *
 * Los módulos de `game/pet/` son lógica pura (sin React, DOM ni Supabase) y se prueban con el
 * test runner de Node; por eso importan con extensión `.ts`.
 */

export const NEED_IDS = ['hunger', 'hygiene', 'happiness', 'energy'] as const;
export type NeedId = (typeof NEED_IDS)[number];
/** Valor de cada necesidad, de 0 a 100. */
export type NeedValues = Record<NeedId, number>;

export interface PetRecord {
  id: string;
  name: string;
  weight: number;
  level: number;
  experience: number;
  coins: number;
  /** Necesidades exactas en el instante `PetSnapshot.serverNowMs`. */
  needs: NeedValues;
  revision: number;
  createdAt: string;
  updatedAt: string;
  lastInteractionAt: string;
}

/** Reglas del servidor (vienen de `private.game_settings`). */
export interface PetRules {
  decayPerHour: NeedValues;
  petReward: { amount: number; cooldownSeconds: number };
  nextLevelExperience: number;
}

/** Respuesta de una RPC ya validada. */
export interface ParsedPetPayload {
  pet: PetRecord;
  /** Hora del servidor (ms) a la que corresponden las necesidades. */
  serverNowMs: number;
  rules: PetRules;
  /** Cuándo vuelve a haber recompensa por acariciar (hora del servidor), o null si ya la hay. */
  petRewardAvailableAtMs: number | null;
  created?: boolean;
  rewarded?: boolean;
  reward?: number;
}

/** Último estado conocido de la mascota, con el momento en que se recibió en este dispositivo. */
export interface PetSnapshot extends ParsedPetPayload {
  /** `performance.now()` al recibirlo, o null si se ha restaurado de la copia local. */
  receivedAtMonotonicMs: number | null;
  /** `Date.now()` al recibirlo (solo para la copia local, nunca como referencia de autoridad). */
  receivedAtWallMs: number;
}

/** Fuente de tiempo inyectable (en las pruebas se sustituye por una falsa). */
export interface Clock {
  /** Reloj monotónico de la sesión: no le afecta cambiar la hora del dispositivo. */
  monotonicNow(): number;
  /** Hora del dispositivo (manipulable por el usuario). */
  wallNow(): number;
}

/** Ánimo de la mascota (0–1) derivado de sus necesidades, para las expresiones. */
export interface PetMood {
  sad: number;
  tired: number;
  cheer: number;
}
