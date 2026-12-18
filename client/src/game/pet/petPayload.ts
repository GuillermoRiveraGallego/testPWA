import {
  NEED_IDS,
  type ActionResult,
  type Clock,
  type MinigameInfo,
  type MinigameRecord,
  type MinigameToday,
  type NeedValues,
  type ParsedPetPayload,
  type PetRules,
  type PetSnapshot,
  type PoopState,
} from './petTypes.ts';

/** La respuesta del servidor (o la copia local) no tiene el formato esperado. */
export class PetPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PetPayloadError';
  }
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function object(value: unknown, path: string): JsonObject {
  if (!isObject(value)) throw new PetPayloadError(`${path}: se esperaba un objeto`);
  return value;
}

function number(value: unknown, path: string): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) {
    throw new PetPayloadError(`${path}: se esperaba un número`);
  }
  return parsed;
}

/** Número opcional (campos añadidos en fases posteriores): si falta o no es válido, el valor dado. */
function numberOr(value: unknown, fallback: number): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new PetPayloadError(`${path}: se esperaba un texto`);
  return value;
}

function needValues(value: unknown, path: string): NeedValues {
  const source = object(value, path);
  const result = {} as NeedValues;
  for (const id of NEED_IDS) result[id] = number(source[id], `${path}.${id}`);
  return result;
}

const optionalBoolean = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

/** Reglas por defecto de los campos que una respuesta antigua (copia local) puede no traer. */
const DEFAULT_WEIGHT = { min: 3, max: 12, ideal: 5, lossPerHour: 0 };
const DEFAULT_SLEEP = { energyPerHour: 0, decayFactor: 1, maxEnergyToSleep: 90 };

function parseRules(root: JsonObject, reward: JsonObject, level: number): PetRules {
  const weight = isObject(root.weight_rules) ? root.weight_rules : {};
  const sleep = isObject(root.sleep_rules) ? root.sleep_rules : {};
  return {
    decayPerHour: needValues(root.decay_per_hour, 'decay_per_hour'),
    petReward: {
      amount: number(reward.amount, 'pet_reward.amount'),
      cooldownSeconds: number(reward.cooldown_seconds, 'pet_reward.cooldown_seconds'),
    },
    nextLevelExperience: number(root.next_level_experience, 'next_level_experience'),
    maxLevel: numberOr(root.max_level, Math.max(99, level)),
    levelUpCoinsNext: numberOr(root.level_up_coins_next, 0),
    weight: {
      min: numberOr(weight.min, DEFAULT_WEIGHT.min),
      max: numberOr(weight.max, DEFAULT_WEIGHT.max),
      ideal: numberOr(weight.ideal, DEFAULT_WEIGHT.ideal),
      lossPerHour: numberOr(weight.loss_per_hour, DEFAULT_WEIGHT.lossPerHour),
    },
    feedFullThreshold: numberOr(root.feed_full_threshold, 95),
    sleep: {
      energyPerHour: numberOr(sleep.energy_per_hour, DEFAULT_SLEEP.energyPerHour),
      decayFactor: numberOr(sleep.decay_factor, DEFAULT_SLEEP.decayFactor),
      maxEnergyToSleep: numberOr(sleep.max_energy_to_sleep, DEFAULT_SLEEP.maxEnergyToSleep),
    },
  };
}

function parseInventory(value: unknown): Record<string, number> {
  const inventory: Record<string, number> = {};
  if (!Array.isArray(value)) return inventory;
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.item_id !== 'string') continue;
    const quantity = numberOr(entry.quantity, 0);
    if (quantity > 0) inventory[entry.item_id] = quantity;
  }
  return inventory;
}

function parseEquipment(value: unknown): Record<string, string> {
  const equipment: Record<string, string> = {};
  if (!isObject(value)) return equipment;
  for (const [slot, itemId] of Object.entries(value)) {
    if (typeof itemId === 'string') equipment[slot] = itemId;
  }
  return equipment;
}

function parseRecords(value: unknown): Record<string, MinigameRecord> {
  const records: Record<string, MinigameRecord> = {};
  if (!isObject(value)) return records;
  for (const [game, record] of Object.entries(value)) {
    if (!isObject(record)) continue;
    records[game] = { best: numberOr(record.best, 0), plays: numberOr(record.plays, 0) };
  }
  return records;
}

function parseMinigames(value: unknown): Record<string, MinigameInfo> {
  const games: Record<string, MinigameInfo> = {};
  if (!isObject(value)) return games;
  for (const [game, info] of Object.entries(value)) {
    if (!isObject(info)) continue;
    games[game] = {
      name: typeof info.name === 'string' ? info.name : game,
      energyCost: numberOr(info.energy_cost, 0),
      maxCoins: numberOr(info.max_coins, 0),
      maxExperience: numberOr(info.max_experience, 0),
    };
  }
  return games;
}

function parseToday(value: unknown): MinigameToday {
  const today = isObject(value) ? value : {};
  return {
    coins: numberOr(today.coins, 0),
    experience: numberOr(today.experience, 0),
    coinCap: numberOr(today.coin_cap, 0),
    experienceCap: numberOr(today.experience_cap, 0),
  };
}

/** Umbrales por defecto si la respuesta (copia local antigua) no trae las cacas. */
const DEFAULT_POOP_THRESHOLDS = [55, 35, 15];

function parsePoops(value: unknown): PoopState {
  const poops = isObject(value) ? value : {};
  const list = (items: unknown) =>
    Array.isArray(items)
      ? items.map((item) => numberOr(item, NaN)).filter((item) => Number.isFinite(item))
      : null;
  const thresholds = list(poops.thresholds);
  return {
    thresholds: thresholds?.length ? thresholds : DEFAULT_POOP_THRESHOLDS,
    coins: numberOr(poops.coins, 0),
    collected: (list(poops.collected) ?? []).filter(Number.isInteger),
  };
}

function parseResult(value: unknown): ActionResult | undefined {
  if (!isObject(value) || typeof value.action !== 'string') return undefined;
  const effects: Record<string, number> = {};
  if (isObject(value.effects)) {
    for (const [key, amount] of Object.entries(value.effects)) {
      const parsed = numberOr(amount, Number.NaN);
      if (Number.isFinite(parsed)) effects[key] = parsed;
    }
  }
  return {
    action: value.action,
    ok: value.ok === true,
    reason: typeof value.reason === 'string' ? value.reason : null,
    itemId: typeof value.item_id === 'string' ? value.item_id : null,
    effects,
    levelUps: numberOr(value.level_ups, 0),
    levelUpCoins: numberOr(value.level_up_coins, 0),
    data: value,
  };
}

/** Valida y convierte la respuesta JSON de las RPC de la mascota. */
export function parsePetPayload(raw: unknown): ParsedPetPayload {
  const root = object(raw, 'respuesta');
  const pet = object(root.pet, 'pet');
  const reward = object(root.pet_reward, 'pet_reward');
  const availableAt = reward.available_at_ms;
  const sleepingSince = pet.sleeping_since_ms;
  const level = number(pet.level, 'pet.level');

  return {
    pet: {
      id: string(pet.id, 'pet.id'),
      name: string(pet.name, 'pet.name'),
      weight: number(pet.weight, 'pet.weight'),
      level,
      experience: number(pet.experience, 'pet.experience'),
      coins: number(pet.coins, 'pet.coins'),
      needs: needValues(pet, 'pet'),
      revision: number(pet.revision, 'pet.revision'),
      createdAt: string(pet.created_at, 'pet.created_at'),
      updatedAt: string(pet.updated_at, 'pet.updated_at'),
      lastInteractionAt: string(pet.last_interaction_at, 'pet.last_interaction_at'),
      sleepingSinceMs:
        sleepingSince === null || sleepingSince === undefined
          ? null
          : number(sleepingSince, 'pet.sleeping_since_ms'),
    },
    serverNowMs: number(root.server_now_ms, 'server_now_ms'),
    rules: parseRules(root, reward, level),
    petRewardAvailableAtMs:
      availableAt === null || availableAt === undefined
        ? null
        : number(availableAt, 'pet_reward.available_at_ms'),
    inventory: parseInventory(root.inventory),
    equipment: parseEquipment(root.equipment),
    records: parseRecords(root.records),
    minigames: parseMinigames(root.minigames),
    minigameToday: parseToday(root.minigame_today),
    poops: parsePoops(root.poops),
    created: optionalBoolean(root.created),
    rewarded: optionalBoolean(root.rewarded),
    reward: root.reward === undefined ? undefined : number(root.reward, 'reward'),
    result: parseResult(root.result),
    replayed: optionalBoolean(root.replayed),
  };
}

/** Estado recibido ahora mismo del servidor. */
export function snapshotFromServer(parsed: ParsedPetPayload, clock: Clock): PetSnapshot {
  return {
    ...parsed,
    receivedAtMonotonicMs: clock.monotonicNow(),
    receivedAtWallMs: clock.wallNow(),
  };
}

// ---------------------------------------------------------------------------------------------
// Copia local (una por jugador). Solo sirve para mostrar la mascota sin conexión: nunca se envía
// al servidor, que siempre la sustituye en cuanto responde.
// ---------------------------------------------------------------------------------------------

const CACHE_VERSION = 1;

export const petCacheKey = (userId: string) => `mysterpou:pet:v${CACHE_VERSION}:${userId}`;

interface PetCacheEntry {
  version: number;
  userId: string;
  payload: unknown;
  receivedAtWallMs: number;
}

export function serializePetCache(
  userId: string,
  payload: unknown,
  receivedAtWallMs: number,
): string {
  // El resultado de la última acción no se guarda: al restaurar no debe volver a celebrarse.
  const stored = isObject(payload)
    ? { ...payload, result: undefined, replayed: undefined }
    : payload;
  const entry: PetCacheEntry = {
    version: CACHE_VERSION,
    userId,
    payload: stored,
    receivedAtWallMs,
  };
  return JSON.stringify(entry);
}

/** Devuelve la copia local si es válida y pertenece a este jugador; si no, null. */
export function deserializePetCache(json: string | null, userId: string): PetSnapshot | null {
  if (!json) return null;
  try {
    const entry = JSON.parse(json) as Partial<PetCacheEntry>;
    if (entry.version !== CACHE_VERSION || entry.userId !== userId) return null;
    const receivedAtWallMs = number(entry.receivedAtWallMs, 'receivedAtWallMs');
    return { ...parsePetPayload(entry.payload), receivedAtMonotonicMs: null, receivedAtWallMs };
  } catch {
    return null;
  }
}
