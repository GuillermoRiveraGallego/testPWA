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
  /** Peso (kg) exacto en el instante `PetSnapshot.serverNowMs`. */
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
  /** Hora del servidor (ms) a la que se durmió, o null si está despierta. */
  sleepingSinceMs: number | null;
}

/** Peso (kg): límites, referencia y metabolismo. */
export interface WeightRules {
  min: number;
  max: number;
  ideal: number;
  lossPerHour: number;
}

/** Sueño: energía que recupera por hora y cuánto se frena el resto del deterioro. */
export interface SleepRules {
  energyPerHour: number;
  /** Multiplicador del deterioro de las demás necesidades mientras duerme (0–1). */
  decayFactor: number;
  /** Con menos energía que esto puede irse a dormir (si no, «no tengo sueño»). */
  maxEnergyToSleep: number;
}

/** Reglas del servidor (vienen de `private.game_settings`). */
export interface PetRules {
  decayPerHour: NeedValues;
  petReward: { amount: number; cooldownSeconds: number };
  nextLevelExperience: number;
  maxLevel: number;
  /** Monedas que dará el siguiente nivel. */
  levelUpCoinsNext: number;
  weight: WeightRules;
  /** Con el hambre por encima de este valor no come. */
  feedFullThreshold: number;
  sleep: SleepRules;
}

/** Artículos del jugador: id → cantidad (> 0). */
export type Inventory = Readonly<Record<string, number>>;
/** Artículos equipados: ranura → id. */
export type Equipment = Readonly<Record<string, string>>;

export interface MinigameRecord {
  best: number;
  plays: number;
}

/** Reglas visibles de un minijuego (las recompensas las calcula el servidor). */
export interface MinigameInfo {
  name: string;
  energyCost: number;
  maxCoins: number;
  maxExperience: number;
}

/** Lo ganado jugando en las últimas 24 h y los topes diarios. */
export interface MinigameToday {
  coins: number;
  experience: number;
  coinCap: number;
  experienceCap: number;
}

/**
 * Cacas en el suelo (ver `poops.ts`): umbrales de higiene de cada una, monedas por recogerla y
 * las ya recogidas (índices). Lo decide el servidor.
 */
export interface PoopState {
  thresholds: readonly number[];
  coins: number;
  collected: readonly number[];
}

/** Resultado de una acción (comprar, comer, lavar…), decidido por el servidor. */
export interface ActionResult {
  action: string;
  ok: boolean;
  /** Motivo si no se ha aplicado (`full`, `not_enough_coins`, `sleeping`…). */
  reason: string | null;
  itemId: string | null;
  /** Cambios aplicados: necesidades, peso, experiencia, monedas… */
  effects: Readonly<Record<string, number>>;
  levelUps: number;
  levelUpCoins: number;
  /** Campos propios de cada acción (p. ej. la sesión de un minijuego). */
  data: Readonly<Record<string, unknown>>;
}

/** Respuesta de una RPC ya validada. */
export interface ParsedPetPayload {
  pet: PetRecord;
  /** Hora del servidor (ms) a la que corresponden las necesidades. */
  serverNowMs: number;
  rules: PetRules;
  /** Cuándo vuelve a haber recompensa por acariciar (hora del servidor), o null si ya la hay. */
  petRewardAvailableAtMs: number | null;
  inventory: Inventory;
  equipment: Equipment;
  records: Readonly<Record<string, MinigameRecord>>;
  minigames: Readonly<Record<string, MinigameInfo>>;
  minigameToday: MinigameToday;
  poops: PoopState;
  created?: boolean;
  rewarded?: boolean;
  reward?: number;
  result?: ActionResult;
  /** La petición ya se había procesado (reintento): el resultado es el original. */
  replayed?: boolean;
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
