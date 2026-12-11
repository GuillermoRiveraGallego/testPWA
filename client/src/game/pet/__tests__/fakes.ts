/**
 * Dobles de prueba para la lógica de la mascota: reloj, almacenamiento y un servidor falso que
 * replica la semántica de las funciones SQL (`supabase/migrations/…_pets.sql`), incluido el bloqueo
 * de fila que serializa las acciones simultáneas.
 */
import { PetApiError, type KeyValueStorage, type PetApi } from '../PetStore.ts';
import type { Clock } from '../petTypes.ts';

export class FakeClock implements Clock {
  monotonic = 10_000;
  wall = Date.UTC(2026, 11, 11, 12, 0, 0);

  monotonicNow = () => this.monotonic;
  wallNow = () => this.wall;

  /** Pasa el tiempo de verdad (los dos relojes avanzan). */
  advance(ms: number) {
    this.monotonic += ms;
    this.wall += ms;
  }

  /** El jugador cambia la hora del dispositivo (solo cambia el reloj del dispositivo). */
  setWallOffset(ms: number) {
    this.wall += ms;
  }

  /** Nueva sesión de la app (recarga): el reloj monotónico empieza de nuevo. */
  restartSession() {
    this.monotonic = 5_000;
  }
}

export class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

export const SETTINGS = {
  initial: {
    hunger: 100,
    hygiene: 100,
    happiness: 100,
    energy: 100,
    level: 1,
    experience: 0,
    coins: 100,
    weight: 5,
  },
  decayPerHour: { hunger: 4, hygiene: 3, happiness: 2.5, energy: 3.5 },
  petReward: 5,
  petCooldownSeconds: 600,
  experiencePerLevel: 100,
};

interface Row {
  id: string;
  name: string;
  weight: number;
  hunger: number;
  hygiene: number;
  happiness: number;
  energy: number;
  level: number;
  experience: number;
  coins: number;
  createdAtMs: number;
  updatedAtMs: number;
  lastInteractionAtMs: number;
  lastStatsUpdateAtMs: number;
  lastPettedAtMs: number | null;
  revision: number;
}

const NEEDS = ['hunger', 'hygiene', 'happiness', 'energy'] as const;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Servidor falso con su propio reloj (el del «servidor»), independiente del de los dispositivos. */
export class FakePetServer {
  nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);
  readonly pets = new Map<string, Row>();
  readonly calls = { get: 0, create: 0, pet: 0 };
  private locks = new Map<string, Promise<void>>();
  private nextId = 1;

  advance(ms: number) {
    this.nowMs += ms;
  }

  private decayed(row: Row, now: number): Row {
    const hours = Math.max(0, now - row.lastStatsUpdateAtMs) / 3_600_000;
    const next = { ...row };
    for (const id of NEEDS) {
      next[id] = round3(Math.max(0, Math.min(100, row[id] - SETTINGS.decayPerHour[id] * hours)));
    }
    next.lastStatsUpdateAtMs = Math.max(row.lastStatsUpdateAtMs, now);
    return next;
  }

  private payload(row: Row, now: number, extra: Record<string, unknown> = {}) {
    const iso = (ms: number) => new Date(ms).toISOString();
    return JSON.parse(
      JSON.stringify({
        pet: {
          id: row.id,
          name: row.name,
          weight: row.weight,
          hunger: row.hunger,
          hygiene: row.hygiene,
          happiness: row.happiness,
          energy: row.energy,
          level: row.level,
          experience: row.experience,
          coins: row.coins,
          created_at: iso(row.createdAtMs),
          updated_at: iso(row.updatedAtMs),
          last_interaction_at: iso(row.lastInteractionAtMs),
          revision: row.revision,
        },
        server_now_ms: now,
        next_level_experience: row.level * SETTINGS.experiencePerLevel,
        decay_per_hour: SETTINGS.decayPerHour,
        pet_reward: {
          amount: SETTINGS.petReward,
          cooldown_seconds: SETTINGS.petCooldownSeconds,
          available_at_ms:
            row.lastPettedAtMs === null
              ? null
              : row.lastPettedAtMs + SETTINGS.petCooldownSeconds * 1000,
        },
        ...extra,
      }),
    );
  }

  /** Equivalente a `select … for update`: las acciones de un mismo jugador se aplican de una en una. */
  private async withLock<T>(userId: string, action: () => T): Promise<T> {
    const previous = this.locks.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => (release = resolve));
    this.locks.set(
      userId,
      previous.then(() => current),
    );
    await previous;
    try {
      return action();
    } finally {
      release();
    }
  }

  /**
   * API para un dispositivo del jugador. `network.online = false` simula no tener conexión y
   * `network.delayMs` simula latencia (para respuestas que llegan desordenadas).
   */
  apiFor(
    userId: string,
    network: { online: boolean; delayMs: number } = { online: true, delayMs: 0 },
  ): PetApi {
    // El servidor procesa la petición al recibirla; la latencia retrasa solo la respuesta (así una
    // respuesta puede llegar después de otra más reciente, como en la realidad).
    const request = async <T>(handler: () => T | Promise<T>): Promise<T> => {
      if (!network.online) throw new PetApiError('offline', 'Failed to fetch');
      const delayMs = network.delayMs;
      const result = await handler();
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      return result;
    };

    return {
      getMyPet: () =>
        request(() => {
          this.calls.get++;
          const now = this.nowMs;
          const row = this.pets.get(userId);
          return row ? this.payload(this.decayed(row, now), now) : null;
        }),
      createMyPet: (name) =>
        request(() =>
          this.withLock(userId, () => {
            this.calls.create++;
            const now = this.nowMs;
            const clean = name.trim().replace(/\s+/g, ' ');
            if ([...clean].length < 1 || [...clean].length > 20) {
              throw new PetApiError('invalid-name', 'invalid_pet_name');
            }
            let row = this.pets.get(userId);
            const created = !row;
            if (!row) {
              row = {
                id: `pet-${this.nextId++}`,
                name: clean,
                ...SETTINGS.initial,
                createdAtMs: now,
                updatedAtMs: now,
                lastInteractionAtMs: now,
                lastStatsUpdateAtMs: now,
                lastPettedAtMs: null,
                revision: 0,
              };
              this.pets.set(userId, row);
            }
            return this.payload(this.decayed(row, now), now, { created });
          }),
        ),
      petMyPet: () =>
        request(() =>
          this.withLock(userId, () => {
            this.calls.pet++;
            const now = this.nowMs;
            const stored = this.pets.get(userId);
            if (!stored) throw new PetApiError('no-pet', 'pet_not_found');
            const row = this.decayed(stored, now);
            const ready =
              row.lastPettedAtMs === null ||
              now >= row.lastPettedAtMs + SETTINGS.petCooldownSeconds * 1000;
            if (!ready) return this.payload(row, now, { rewarded: false, reward: 0 });
            row.happiness = Math.min(100, row.happiness + SETTINGS.petReward);
            row.lastPettedAtMs = now;
            row.lastInteractionAtMs = now;
            row.updatedAtMs = now;
            row.revision += 1;
            this.pets.set(userId, row);
            return this.payload(row, now, { rewarded: true, reward: SETTINGS.petReward });
          }),
        ),
    };
  }
}
