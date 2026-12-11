import {
  NEED_IDS,
  type Clock,
  type NeedValues,
  type ParsedPetPayload,
  type PetSnapshot,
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

/** Valida y convierte la respuesta JSON de las RPC de mascotas (`get_my_pet`, `create_my_pet`…). */
export function parsePetPayload(raw: unknown): ParsedPetPayload {
  const root = object(raw, 'respuesta');
  const pet = object(root.pet, 'pet');
  const reward = object(root.pet_reward, 'pet_reward');
  const availableAt = reward.available_at_ms;

  return {
    pet: {
      id: string(pet.id, 'pet.id'),
      name: string(pet.name, 'pet.name'),
      weight: number(pet.weight, 'pet.weight'),
      level: number(pet.level, 'pet.level'),
      experience: number(pet.experience, 'pet.experience'),
      coins: number(pet.coins, 'pet.coins'),
      needs: needValues(pet, 'pet'),
      revision: number(pet.revision, 'pet.revision'),
      createdAt: string(pet.created_at, 'pet.created_at'),
      updatedAt: string(pet.updated_at, 'pet.updated_at'),
      lastInteractionAt: string(pet.last_interaction_at, 'pet.last_interaction_at'),
    },
    serverNowMs: number(root.server_now_ms, 'server_now_ms'),
    rules: {
      decayPerHour: needValues(root.decay_per_hour, 'decay_per_hour'),
      petReward: {
        amount: number(reward.amount, 'pet_reward.amount'),
        cooldownSeconds: number(reward.cooldown_seconds, 'pet_reward.cooldown_seconds'),
      },
      nextLevelExperience: number(root.next_level_experience, 'next_level_experience'),
    },
    petRewardAvailableAtMs:
      availableAt === null || availableAt === undefined
        ? null
        : number(availableAt, 'pet_reward.available_at_ms'),
    created: optionalBoolean(root.created),
    rewarded: optionalBoolean(root.rewarded),
    reward: root.reward === undefined ? undefined : number(root.reward, 'reward'),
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
  const entry: PetCacheEntry = { version: CACHE_VERSION, userId, payload, receivedAtWallMs };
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
