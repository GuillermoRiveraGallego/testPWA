/**
 * Dobles de prueba para la lógica de la mascota: reloj, almacenamiento y un servidor falso que
 * replica la semántica de las funciones SQL (`supabase/migrations/`), incluido el bloqueo de fila
 * que serializa las acciones simultáneas y la idempotencia por id de petición.
 */
import { PetApiError, type GameAction, type KeyValueStorage, type PetApi } from '../PetStore.ts';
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
  experienceBase: 60,
  experiencePerLevel: 40,
  levelUpCoinsBase: 40,
  levelUpCoinsPerLevel: 10,
  maxLevel: 99,
  weight: { min: 3, max: 12, ideal: 5, lossPerHour: 0.008 },
  feedFullThreshold: 95,
  maxStack: 99,
  wash: { cleanThreshold: 99, minGain: 10, experience: 4, happiness: 3 },
  sleep: { energyPerHour: 12.5, decayFactor: 0.5, maxEnergy: 90 },
  minigames: {
    memory: {
      name: 'Memoria',
      energyCost: 6,
      happiness: 6,
      weightLoss: 0.04,
      minSeconds: 8,
      maxSeconds: 900,
      maxPointsPerSecond: 30,
      allowance: 150,
      coinsPerPoint: 0.0667,
      maxCoins: 40,
      experienceBase: 2,
      experiencePerPoint: 0.04,
      maxExperience: 25,
    },
  } as Record<string, MinigameRule>,
  dailyCoinCap: 400,
  dailyExperienceCap: 300,
  graceSeconds: 120,
  starterItems: { apple: 3, fish: 1, cookie: 2 } as Record<string, number>,
};

export const FOODS: Record<
  string,
  {
    price: number;
    minLevel: number;
    hunger: number;
    happiness: number;
    energy: number;
    weight: number;
    experience: number;
  }
> = {
  apple: {
    price: 6,
    minLevel: 1,
    hunger: 12,
    happiness: 2,
    energy: 0,
    weight: 0.02,
    experience: 2,
  },
  cookie: {
    price: 4,
    minLevel: 1,
    hunger: 6,
    happiness: 5,
    energy: 1,
    weight: 0.08,
    experience: 1,
  },
  fish: {
    price: 14,
    minLevel: 1,
    hunger: 30,
    happiness: 6,
    energy: 2,
    weight: 0.06,
    experience: 4,
  },
  burger: {
    price: 20,
    minLevel: 2,
    hunger: 45,
    happiness: 8,
    energy: 0,
    weight: 0.35,
    experience: 3,
  },
  cake: {
    price: 30,
    minLevel: 5,
    hunger: 25,
    happiness: 18,
    energy: 0,
    weight: 0.45,
    experience: 6,
  },
};

/** Artículos que no son comida (se compran de uno en uno y se equipan en una ranura). */
export const WEARABLES: Record<string, { price: number; minLevel: number; slot: string }> = {
  bow_pink: { price: 50, minLevel: 1, slot: 'head' },
  hat_top: { price: 120, minLevel: 2, slot: 'head' },
  crown_gold: { price: 300, minLevel: 5, slot: 'head' },
  style_kitchen_mint: { price: 150, minLevel: 2, slot: 'style:kitchen' },
};

interface MinigameRule {
  name: string;
  energyCost: number;
  happiness: number;
  weightLoss: number;
  minSeconds: number;
  maxSeconds: number;
  maxPointsPerSecond: number;
  allowance: number;
  coinsPerPoint: number;
  maxCoins: number;
  experienceBase: number;
  experiencePerPoint: number;
  maxExperience: number;
}

interface Session {
  id: string;
  userId: string;
  game: string;
  status: 'active' | 'finished' | 'abandoned' | 'expired' | 'rejected';
  startedAtMs: number;
  finishedAtMs: number | null;
  coins: number;
  experience: number;
}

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
  sleepingSinceMs: number | null;
  revision: number;
}

const NEEDS = ['hunger', 'hygiene', 'happiness', 'energy'] as const;
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const experienceToNext = (level: number) =>
  SETTINGS.experienceBase + SETTINGS.experiencePerLevel * level;

/** Servidor falso con su propio reloj (el del «servidor»), independiente del de los dispositivos. */
export class FakePetServer {
  nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);
  readonly pets = new Map<string, Row>();
  readonly inventories = new Map<string, Map<string, number>>();
  readonly requests = new Map<string, { action: string; result: Record<string, unknown> }>();
  readonly sessions = new Map<string, Session>();
  readonly records = new Map<string, { best: number; plays: number }>();
  readonly equipment = new Map<string, Map<string, string>>();
  readonly calls = { get: 0, create: 0, pet: 0, act: 0 };
  /** Simula que la respuesta de la próxima acción se pierde DESPUÉS de aplicarse en el servidor. */
  loseNextResponse = false;
  private locks = new Map<string, Promise<void>>();
  private nextId = 1;

  advance(ms: number) {
    this.nowMs += ms;
  }

  inventoryOf(userId: string) {
    let inventory = this.inventories.get(userId);
    if (!inventory) {
      inventory = new Map();
      this.inventories.set(userId, inventory);
    }
    return inventory;
  }

  private decayed(row: Row, now: number): Row {
    const hours = Math.max(0, now - row.lastStatsUpdateAtMs) / 3_600_000;
    const next = { ...row };
    let asleep = 0;
    if (row.sleepingSinceMs !== null) {
      const toFull = Math.max(0, 100 - row.energy) / SETTINGS.sleep.energyPerHour;
      asleep = Math.min(hours, toFull);
      for (const id of ['hunger', 'hygiene', 'happiness'] as const) {
        next[id] = clamp(
          next[id] - SETTINGS.decayPerHour[id] * SETTINGS.sleep.decayFactor * asleep,
        );
      }
      next.energy = clamp(next.energy + SETTINGS.sleep.energyPerHour * asleep);
      if (hours > asleep) next.sleepingSinceMs = null;
    }
    const awake = hours - asleep;
    for (const id of NEEDS) {
      next[id] = round3(clamp(next[id] - SETTINGS.decayPerHour[id] * awake));
    }
    next.weight = Math.max(
      Math.min(row.weight, SETTINGS.weight.min),
      row.weight - SETTINGS.weight.lossPerHour * hours,
    );
    next.lastStatsUpdateAtMs = Math.max(row.lastStatsUpdateAtMs, now);
    return next;
  }

  private payload(userId: string, row: Row, now: number, extra: Record<string, unknown> = {}) {
    const iso = (ms: number) => new Date(ms).toISOString();
    const inventory = [...this.inventoryOf(userId).entries()]
      .filter(([, quantity]) => quantity > 0)
      .map(([item_id, quantity]) => ({ item_id, quantity }));
    return JSON.parse(
      JSON.stringify({
        pet: {
          id: row.id,
          name: row.name,
          weight: round3(row.weight),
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
          sleeping_since_ms: row.sleepingSinceMs,
          revision: row.revision,
        },
        server_now_ms: now,
        next_level_experience: experienceToNext(row.level),
        max_level: SETTINGS.maxLevel,
        level_up_coins_next:
          SETTINGS.levelUpCoinsBase + SETTINGS.levelUpCoinsPerLevel * (row.level + 1),
        decay_per_hour: SETTINGS.decayPerHour,
        weight_rules: {
          min: SETTINGS.weight.min,
          max: SETTINGS.weight.max,
          ideal: SETTINGS.weight.ideal,
          loss_per_hour: SETTINGS.weight.lossPerHour,
        },
        feed_full_threshold: SETTINGS.feedFullThreshold,
        sleep_rules: {
          energy_per_hour: SETTINGS.sleep.energyPerHour,
          decay_factor: SETTINGS.sleep.decayFactor,
          max_energy_to_sleep: SETTINGS.sleep.maxEnergy,
        },
        pet_reward: {
          amount: SETTINGS.petReward,
          cooldown_seconds: SETTINGS.petCooldownSeconds,
          available_at_ms:
            row.lastPettedAtMs === null
              ? null
              : row.lastPettedAtMs + SETTINGS.petCooldownSeconds * 1000,
        },
        inventory,
        equipment: Object.fromEntries(this.equipment.get(userId) ?? []),
        records: Object.fromEntries(
          [...this.records.entries()]
            .filter(([key]) => key.startsWith(`${userId}:`))
            .map(([key, value]) => [key.slice(userId.length + 1), value]),
        ),
        minigames: Object.fromEntries(
          Object.entries(SETTINGS.minigames).map(([game, rule]) => [
            game,
            {
              name: rule.name,
              energy_cost: rule.energyCost,
              max_coins: rule.maxCoins,
              max_experience: rule.maxExperience,
            },
          ]),
        ),
        minigame_today: {
          ...this.today(userId, now),
          coin_cap: SETTINGS.dailyCoinCap,
          experience_cap: SETTINGS.dailyExperienceCap,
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

  private today(userId: string, now: number) {
    let coins = 0;
    let experience = 0;
    for (const session of this.sessions.values()) {
      if (session.userId !== userId || session.status !== 'finished') continue;
      if ((session.finishedAtMs ?? 0) <= now - 24 * 3_600_000) continue;
      coins += session.coins;
      experience += session.experience;
    }
    return { coins, experience };
  }

  private levelProgress(row: Row, gain: number) {
    let levelUps = 0;
    let coins = 0;
    row.experience += Math.max(0, gain);
    while (row.level < SETTINGS.maxLevel && row.experience >= experienceToNext(row.level)) {
      row.experience -= experienceToNext(row.level);
      row.level += 1;
      levelUps += 1;
      coins += SETTINGS.levelUpCoinsBase + SETTINGS.levelUpCoinsPerLevel * row.level;
    }
    row.coins += coins;
    return { levelUps, coins };
  }

  /** Aplica una acción (dentro del bloqueo). Devuelve el resultado; null si no aplica. */
  private apply(
    userId: string,
    row: Row,
    action: GameAction,
    now: number,
  ): Record<string, unknown> {
    const inventory = this.inventoryOf(userId);
    const touch = () => {
      row.lastInteractionAtMs = now;
      row.updatedAtMs = now;
      row.revision += 1;
    };
    switch (action.type) {
      case 'buy': {
        const food = FOODS[action.itemId];
        const reject = (reason: string) => ({
          action: 'buy',
          ok: false,
          reason,
          item_id: action.itemId,
        });
        const wearable = WEARABLES[action.itemId];
        if (wearable) {
          if (action.quantity !== 1) throw new PetApiError('server', 'invalid_quantity');
          if (row.level < wearable.minLevel) return reject('level_locked');
          if ((inventory.get(action.itemId) ?? 0) > 0) return reject('already_owned');
          if (row.coins < wearable.price) return reject('not_enough_coins');
          row.coins -= wearable.price;
          inventory.set(action.itemId, 1);
          touch();
          return {
            action: 'buy',
            ok: true,
            item_id: action.itemId,
            quantity: 1,
            coins_spent: wearable.price,
          };
        }
        if (!food) return reject('unknown_item');
        const owned = inventory.get(action.itemId) ?? 0;
        const total = food.price * action.quantity;
        if (row.level < food.minLevel) return reject('level_locked');
        if (owned + action.quantity > SETTINGS.maxStack) return reject('stack_full');
        if (row.coins < total) return reject('not_enough_coins');
        row.coins -= total;
        inventory.set(action.itemId, owned + action.quantity);
        touch();
        return {
          action: 'buy',
          ok: true,
          item_id: action.itemId,
          quantity: action.quantity,
          coins_spent: total,
        };
      }
      case 'feed': {
        const food = FOODS[action.itemId];
        const reject = (reason: string) => ({
          action: 'feed',
          ok: false,
          reason,
          item_id: action.itemId,
        });
        if (!food) return reject('unknown_item');
        if (row.sleepingSinceMs !== null) return reject('sleeping');
        if ((inventory.get(action.itemId) ?? 0) < 1) return reject('not_owned');
        if (row.hunger >= SETTINGS.feedFullThreshold) return reject('full');
        const before = { ...row };
        row.hunger = clamp(row.hunger + food.hunger);
        row.happiness = clamp(row.happiness + food.happiness);
        row.energy = clamp(row.energy + food.energy);
        row.weight = clamp(row.weight + food.weight, SETTINGS.weight.min, SETTINGS.weight.max);
        const progress = this.levelProgress(row, food.experience);
        inventory.set(action.itemId, (inventory.get(action.itemId) ?? 0) - 1);
        touch();
        return {
          action: 'feed',
          ok: true,
          item_id: action.itemId,
          effects: {
            hunger: round3(row.hunger - before.hunger),
            happiness: round3(row.happiness - before.happiness),
            energy: round3(row.energy - before.energy),
            weight: round3(row.weight - before.weight),
            experience: food.experience,
          },
          level_ups: progress.levelUps,
          level_up_coins: progress.coins,
        };
      }
      case 'wash': {
        if (row.sleepingSinceMs !== null) return { action: 'wash', ok: false, reason: 'sleeping' };
        if (row.hygiene >= SETTINGS.wash.cleanThreshold) {
          return { action: 'wash', ok: false, reason: 'already_clean' };
        }
        const gain = 100 - row.hygiene;
        const rewarded = gain >= SETTINGS.wash.minGain;
        const happinessBefore = row.happiness;
        row.hygiene = 100;
        if (rewarded) row.happiness = clamp(row.happiness + SETTINGS.wash.happiness);
        const progress = this.levelProgress(row, rewarded ? SETTINGS.wash.experience : 0);
        touch();
        return {
          action: 'wash',
          ok: true,
          rewarded,
          effects: {
            hygiene: round3(gain),
            happiness: round3(row.happiness - happinessBefore),
            experience: rewarded ? SETTINGS.wash.experience : 0,
          },
          level_ups: progress.levelUps,
          level_up_coins: progress.coins,
        };
      }
      case 'sleep': {
        if (row.sleepingSinceMs !== null)
          return { action: 'sleep', ok: false, reason: 'already_sleeping' };
        if (row.energy >= SETTINGS.sleep.maxEnergy)
          return { action: 'sleep', ok: false, reason: 'not_tired' };
        row.sleepingSinceMs = now;
        touch();
        return { action: 'sleep', ok: true };
      }
      case 'wake': {
        if (row.sleepingSinceMs === null)
          return { action: 'wake', ok: false, reason: 'not_sleeping' };
        const minutes = Math.floor((now - row.sleepingSinceMs) / 60_000);
        row.sleepingSinceMs = null;
        touch();
        return { action: 'wake', ok: true, slept_minutes: minutes };
      }
      case 'start-minigame': {
        const rule = SETTINGS.minigames[action.game];
        const reject = (reason: string) => ({ action: action.type, ok: false, reason });
        if (!rule) return reject('unknown_game');
        if (row.sleepingSinceMs !== null) return reject('sleeping');
        if (row.energy < rule.energyCost) return reject('too_tired');
        for (const session of this.sessions.values()) {
          if (session.userId === userId && session.status === 'active')
            session.status = 'abandoned';
        }
        row.energy = clamp(row.energy - rule.energyCost);
        touch();
        const id = `session-${this.nextId++}`;
        this.sessions.set(id, {
          id,
          userId,
          game: action.game,
          status: 'active',
          startedAtMs: now,
          finishedAtMs: null,
          coins: 0,
          experience: 0,
        });
        return {
          action: action.type,
          ok: true,
          session_id: id,
          game: action.game,
          effects: { energy: -rule.energyCost },
        };
      }
      case 'finish-minigame': {
        const reject = (reason: string) => ({ action: action.type, ok: false, reason });
        const session = this.sessions.get(action.sessionId);
        if (!session || session.userId !== userId || session.status !== 'active') {
          return reject('invalid_session');
        }
        const rule = SETTINGS.minigames[session.game];
        const elapsed = (now - session.startedAtMs) / 1000;
        if (elapsed > rule.maxSeconds + SETTINGS.graceSeconds) {
          session.status = 'expired';
          return reject('expired');
        }
        if (action.score > Math.floor(rule.maxPointsPerSecond * elapsed) + rule.allowance) {
          session.status = 'rejected';
          return reject('implausible_score');
        }
        const rewarded = elapsed >= rule.minSeconds;
        let coins = 0;
        let experience = 0;
        let rawCoins = 0;
        let rawExperience = 0;
        const before = { ...row };
        if (rewarded) {
          rawCoins = Math.min(rule.maxCoins, Math.floor(action.score * rule.coinsPerPoint));
          rawExperience = Math.min(
            rule.maxExperience,
            rule.experienceBase + Math.floor(action.score * rule.experiencePerPoint),
          );
          const today = this.today(userId, now);
          coins = Math.max(0, Math.min(rawCoins, SETTINGS.dailyCoinCap - today.coins));
          experience = Math.max(
            0,
            Math.min(rawExperience, SETTINGS.dailyExperienceCap - today.experience),
          );
          row.happiness = clamp(row.happiness + rule.happiness);
          row.weight = Math.max(
            Math.min(row.weight, SETTINGS.weight.min),
            row.weight - rule.weightLoss,
          );
        }
        const progress = this.levelProgress(row, experience);
        row.coins += coins;
        touch();
        Object.assign(session, { status: 'finished', finishedAtMs: now, coins, experience });
        const key = `${userId}:${session.game}`;
        const old = this.records.get(key);
        this.records.set(key, {
          best: Math.max(old?.best ?? 0, action.score),
          plays: (old?.plays ?? 0) + 1,
        });
        return {
          action: action.type,
          ok: true,
          game: session.game,
          score: action.score,
          rewarded,
          new_record: action.score > 0 && action.score > (old?.best ?? 0),
          best: Math.max(old?.best ?? 0, action.score),
          daily_capped: coins < rawCoins || experience < rawExperience,
          effects: {
            coins,
            experience,
            happiness: round3(row.happiness - before.happiness),
            weight: round3(row.weight - before.weight),
          },
          level_ups: progress.levelUps,
          level_up_coins: progress.coins,
        };
      }
      case 'equip': {
        const wearable = WEARABLES[action.itemId];
        const reject = (reason: string) => ({
          action: 'equip',
          ok: false,
          reason,
          item_id: action.itemId,
        });
        if (FOODS[action.itemId]) return reject('not_equippable');
        if (!wearable) return reject('unknown_item');
        if ((inventory.get(action.itemId) ?? 0) < 1) return reject('not_owned_item');
        const slots = this.equipment.get(userId) ?? new Map<string, string>();
        const replaced = slots.get(wearable.slot) ?? null;
        if (replaced === action.itemId) return reject('already_equipped');
        slots.set(wearable.slot, action.itemId);
        this.equipment.set(userId, slots);
        touch();
        return { action: 'equip', ok: true, item_id: action.itemId, slot: wearable.slot, replaced };
      }
      case 'unequip': {
        const slots = this.equipment.get(userId);
        const removed = slots?.get(action.slot);
        if (!slots || !removed)
          return { action: 'unequip', ok: false, reason: 'not_equipped', slot: action.slot };
        slots.delete(action.slot);
        touch();
        return { action: 'unequip', ok: true, slot: action.slot, item_id: removed };
      }
      default:
        return { action: 'unknown', ok: false, reason: 'unsupported' };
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
          return row ? this.payload(userId, this.decayed(row, now), now) : null;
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
                sleepingSinceMs: null,
                revision: 0,
              };
              this.pets.set(userId, row);
              for (const [item, quantity] of Object.entries(SETTINGS.starterItems)) {
                this.inventoryOf(userId).set(item, quantity);
              }
            }
            return this.payload(userId, this.decayed(row, now), now, { created });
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
              row.sleepingSinceMs === null &&
              (row.lastPettedAtMs === null ||
                now >= row.lastPettedAtMs + SETTINGS.petCooldownSeconds * 1000);
            if (!ready) return this.payload(userId, row, now, { rewarded: false, reward: 0 });
            row.happiness = Math.min(100, row.happiness + SETTINGS.petReward);
            row.lastPettedAtMs = now;
            row.lastInteractionAtMs = now;
            row.updatedAtMs = now;
            row.revision += 1;
            this.pets.set(userId, row);
            return this.payload(userId, row, now, { rewarded: true, reward: SETTINGS.petReward });
          }),
        ),
      act: (action, requestId) =>
        request(async () => {
          const response = await this.withLock(userId, () => {
            this.calls.act++;
            const now = this.nowMs;
            const stored = this.pets.get(userId);
            if (!stored) throw new PetApiError('no-pet', 'pet_not_found');
            const row = this.decayed(stored, now);
            const key = `${userId}:${requestId}`;
            const previous = this.requests.get(key);
            if (previous) {
              if (previous.action !== action.type)
                throw new PetApiError('server', 'request_id_reused');
              return this.payload(userId, row, now, { result: previous.result, replayed: true });
            }
            const result = this.apply(userId, row, action, now);
            if (result.ok) {
              this.pets.set(userId, row);
              this.requests.set(key, { action: action.type, result });
            }
            return this.payload(userId, row, now, { result });
          });
          if (this.loseNextResponse) {
            this.loseNextResponse = false;
            throw new PetApiError('offline', 'Failed to fetch');
          }
          return response;
        }),
    };
  }
}
