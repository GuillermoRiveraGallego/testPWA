import { isSnapshotNewer, petRewardRemainingMs, projectNeeds, projectVitals } from './petMath.ts';
import type { PetVitals } from './petMath.ts';
import { normalizePetName, validatePetName } from './petName.ts';
import {
  deserializePetCache,
  parsePetPayload,
  petCacheKey,
  serializePetCache,
  snapshotFromServer,
} from './petPayload.ts';
import type { ActionResult, Clock, NeedValues, ParsedPetPayload, PetSnapshot } from './petTypes.ts';

/** Acciones del juego. Todas las decide y aplica el servidor. */
export type GameAction =
  | { type: 'buy'; itemId: string; quantity: number }
  | { type: 'feed'; itemId: string }
  | { type: 'wash' }
  | { type: 'sleep' }
  | { type: 'wake' }
  | { type: 'start-minigame'; game: string }
  | { type: 'finish-minigame'; sessionId: string; score: number }
  | { type: 'equip'; itemId: string }
  | { type: 'unequip'; slot: string }
  | { type: 'collect-poop'; poop: number };

/** Llamadas al servidor (RPC de Supabase). Devuelven la respuesta JSON sin validar. */
export interface PetApi {
  /** Mascota del jugador o null si aún no tiene. */
  getMyPet(): Promise<unknown>;
  createMyPet(name: string): Promise<unknown>;
  petMyPet(): Promise<unknown>;
  /**
   * Acción con un id de petición: si la respuesta se pierde y se reintenta con el mismo id, el
   * servidor devuelve el resultado original sin aplicarla dos veces.
   */
  act(action: GameAction, requestId: string): Promise<unknown>;
}

export type PetApiErrorKind = 'offline' | 'invalid-name' | 'no-pet' | 'unauthorized' | 'server';

export class PetApiError extends Error {
  readonly kind: PetApiErrorKind;
  constructor(kind: PetApiErrorKind, message: string) {
    super(message);
    this.name = 'PetApiError';
    this.kind = kind;
  }
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PetStoreDeps {
  userId: string;
  api: PetApi;
  storage: KeyValueStorage;
  clock: Clock;
  /** Id único para cada acción (en el navegador, `crypto.randomUUID`). */
  newRequestId: () => string;
  /** Espera antes de reintentar una acción cuya respuesta se ha perdido. */
  delay?: (ms: number) => Promise<void>;
  /** El servidor ha concedido una recompensa por acariciar (felicidad). */
  onReward?: (amount: number) => void;
  /** El servidor ha respondido a una acción (aplicada o no). */
  onResult?: (result: ActionResult, payload: ParsedPetPayload) => void;
}

export type PetStatus =
  /** Comprobando en el servidor si el jugador tiene mascota (sin copia local). */
  | 'loading'
  /** Primera vez: el jugador aún no tiene mascota y debe elegir nombre. */
  | 'needs-name'
  /** Hay mascota (del servidor o de la copia local). */
  | 'ready'
  /** Sin copia local y sin poder consultar el servidor. */
  | 'unavailable';

export interface PetStoreState {
  status: PetStatus;
  snapshot: PetSnapshot | null;
  /** Mensaje para el jugador si algo ha fallado. */
  error: string | null;
  creating: boolean;
  syncing: boolean;
  /** Acciones en curso (por tipo). */
  pending: readonly GameAction['type'][];
}

export type CreatePetResult = { ok: true } | { ok: false; error: string };

/** Motivos de fallo del lado del cliente (además de los del servidor: `full`, `sleeping`…). */
export type ClientFailure = 'offline' | 'busy' | 'no-pet' | 'unauthorized' | 'error';

export type ActionOutcome =
  | { ok: true; result: ActionResult }
  | { ok: false; reason: ClientFailure | string; result?: ActionResult };

const OFFLINE_MESSAGE = 'Sin conexión. Conéctate a internet para continuar.';
/** Si la red falla a mitad de una acción, se reintenta una vez con el mismo id tras esta pausa. */
const RETRY_DELAY_MS = 1200;

export function petErrorMessage(error: unknown): string {
  if (error instanceof PetApiError) {
    switch (error.kind) {
      case 'offline':
        return OFFLINE_MESSAGE;
      case 'invalid-name':
        return 'Ese nombre no es válido. Usa entre 1 y 20 caracteres.';
      case 'unauthorized':
        return 'Tu sesión no es válida. Vuelve a entrar.';
      default:
        return 'No se ha podido conectar con el servidor. Inténtalo de nuevo.';
    }
  }
  return 'No se ha podido conectar con el servidor. Inténtalo de nuevo.';
}

const defaultDelay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Estado de la mascota en el cliente (sin React).
 *
 * - El servidor manda: cada respuesta sustituye al estado anterior si es más reciente (revisión y
 *   hora del servidor), así las respuestas desordenadas o de otros dispositivos no lo estropean.
 * - Copia local por jugador para ver el último estado sin conexión. Nunca se envía al servidor.
 *   Sin conexión, las acciones que necesitan al servidor se rechazan con `offline`.
 * - Peticiones mínimas: al arrancar, al recuperar la conexión, al volver a primer plano si los
 *   datos tienen más de un minuto, cada pocos minutos en primer plano y al hacer algo. Entre
 *   medias, las necesidades se calculan en el cliente con las reglas del servidor.
 */
export class PetStore {
  private readonly deps: PetStoreDeps;
  private state: PetStoreState;
  private raw: unknown = null;
  private readonly listeners = new Set<() => void>();
  private remoteAvailable = false;
  private refreshing: Promise<void> | null = null;
  private pettingInFlight = false;
  private lastSyncedAtMs: number | null = null;

  constructor(deps: PetStoreDeps) {
    this.deps = deps;
    const cached = this.readCache();
    this.state = {
      status: cached ? 'ready' : 'loading',
      snapshot: cached,
      error: null,
      creating: false,
      syncing: false,
      pending: [],
    };
  }

  getState = (): PetStoreState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Necesidades actuales estimadas (o null si aún no hay mascota). */
  needs(): NeedValues | null {
    return this.state.snapshot ? projectNeeds(this.state.snapshot, this.deps.clock) : null;
  }

  /** Necesidades, peso y sueño actuales estimados (o null si aún no hay mascota). */
  vitals(): PetVitals | null {
    return this.state.snapshot ? projectVitals(this.state.snapshot, this.deps.clock) : null;
  }

  /** ¿Se pueden hacer ahora acciones que necesitan al servidor? */
  isOnline(): boolean {
    return this.remoteAvailable;
  }

  /** Conexión y sesión validada disponibles (lo indica la autenticación). */
  setRemoteAvailable(available: boolean) {
    const reconnected = available && !this.remoteAvailable;
    this.remoteAvailable = available;
    if (reconnected) {
      void this.refresh();
    } else if (!available && this.state.status === 'loading') {
      this.setState({ status: 'unavailable', error: OFFLINE_MESSAGE });
    }
  }

  /** Vuelve a pedir el estado si el último tiene más de `maxAgeMs`. */
  refreshIfStale(maxAgeMs: number): Promise<void> {
    const last = this.lastSyncedAtMs;
    if (last !== null && this.deps.clock.monotonicNow() - last < maxAgeMs) return Promise.resolve();
    return this.refresh();
  }

  /** Pide al servidor el estado actual. Varias llamadas simultáneas comparten la misma petición. */
  refresh(): Promise<void> {
    if (!this.remoteAvailable) {
      if (this.state.status === 'loading' || this.state.status === 'unavailable') {
        this.setState({ status: 'unavailable', error: OFFLINE_MESSAGE });
      }
      return Promise.resolve();
    }
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh() {
    if (this.state.status === 'unavailable') this.setState({ status: 'loading', error: null });
    this.setState({ syncing: true });
    try {
      const raw = await this.deps.api.getMyPet();
      this.lastSyncedAtMs = this.deps.clock.monotonicNow();
      if (raw === null || raw === undefined) {
        // El servidor dice que no hay mascota: primera entrada (o se borró).
        this.raw = null;
        this.clearCache();
        this.setState({ status: 'needs-name', snapshot: null, error: null });
        return;
      }
      this.accept(raw);
    } catch (error) {
      // Sin datos que mostrar: pantalla de reintento. Con copia local: se sigue jugando con ella.
      if (!this.state.snapshot)
        this.setState({ status: 'unavailable', error: petErrorMessage(error) });
    } finally {
      this.setState({ syncing: false });
    }
  }

  /** Crea la mascota (primera entrada). Si ya existía, el servidor devuelve la existente. */
  async create(name: string): Promise<CreatePetResult> {
    const invalid = validatePetName(name);
    if (invalid) return { ok: false, error: invalid };
    if (!this.remoteAvailable) return { ok: false, error: OFFLINE_MESSAGE };
    if (this.state.creating) return { ok: false, error: 'Ya se está creando tu mascota…' };

    this.setState({ creating: true, error: null });
    try {
      const raw = await this.deps.api.createMyPet(normalizePetName(name));
      this.lastSyncedAtMs = this.deps.clock.monotonicNow();
      this.accept(raw);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: petErrorMessage(error) };
    } finally {
      this.setState({ creating: false });
    }
  }

  /**
   * Caricia: pide la recompensa al servidor si, según el último estado, ya ha pasado el tiempo de
   * espera (el servidor lo vuelve a comprobar). Devuelve la felicidad ganada (0 si ninguna).
   */
  async pet(): Promise<number> {
    const snapshot = this.state.snapshot;
    if (!this.remoteAvailable || !snapshot || this.pettingInFlight) return 0;
    if (petRewardRemainingMs(snapshot, this.deps.clock) > 0) return 0;
    if (this.vitals()?.sleeping) return 0;

    this.pettingInFlight = true;
    try {
      const raw = await this.deps.api.petMyPet();
      this.lastSyncedAtMs = this.deps.clock.monotonicNow();
      const parsed = this.accept(raw);
      const reward = parsed?.rewarded ? (parsed.reward ?? 0) : 0;
      if (reward > 0) this.deps.onReward?.(reward);
      return reward;
    } catch (error) {
      if (error instanceof PetApiError && error.kind === 'no-pet') void this.refresh();
      return 0;
    } finally {
      this.pettingInFlight = false;
    }
  }

  /**
   * Ejecuta una acción en el servidor (comprar, comer, lavar, dormir…). Sin conexión se rechaza
   * enseguida con `offline`. Una acción del mismo tipo en curso devuelve `busy`. Si la red falla a
   * mitad, se reintenta una vez con el mismo id de petición (el servidor no la aplica dos veces).
   */
  async perform(action: GameAction): Promise<ActionOutcome> {
    if (!this.state.snapshot) return { ok: false, reason: 'no-pet' };
    if (!this.remoteAvailable) return { ok: false, reason: 'offline' };
    if (this.state.pending.includes(action.type)) return { ok: false, reason: 'busy' };

    this.setState({ pending: [...this.state.pending, action.type] });
    const requestId = this.deps.newRequestId();
    try {
      let raw: unknown;
      try {
        raw = await this.deps.api.act(action, requestId);
      } catch (error) {
        if (!(error instanceof PetApiError && error.kind === 'offline') || !this.remoteAvailable) {
          throw error;
        }
        await (this.deps.delay ?? defaultDelay)(RETRY_DELAY_MS);
        raw = await this.deps.api.act(action, requestId);
      }
      this.lastSyncedAtMs = this.deps.clock.monotonicNow();
      const parsed = this.accept(raw);
      const result = parsed.result;
      if (!result) return { ok: false, reason: 'error' };
      this.deps.onResult?.(result, parsed);
      return result.ok
        ? { ok: true, result }
        : { ok: false, reason: result.reason ?? 'error', result };
    } catch (error) {
      if (error instanceof PetApiError) {
        if (error.kind === 'no-pet') {
          void this.refresh();
          return { ok: false, reason: 'no-pet' };
        }
        if (error.kind === 'offline' || error.kind === 'unauthorized') {
          return { ok: false, reason: error.kind };
        }
      }
      return { ok: false, reason: 'error' };
    } finally {
      this.setState({ pending: this.state.pending.filter((type) => type !== action.type) });
    }
  }

  // -------------------------------------------------------------------------------------------

  /** Aplica una respuesta del servidor si es más reciente que la actual. */
  private accept(raw: unknown): ParsedPetPayload {
    const parsed = parsePetPayload(raw);
    const snapshot = snapshotFromServer(parsed, this.deps.clock);
    const current = this.state.snapshot;
    // Una copia local nunca gana a una respuesta del servidor.
    const fromCache = current !== null && current.receivedAtMonotonicMs === null;
    if (current && !fromCache && !isSnapshotNewer(snapshot, current)) return parsed;

    this.raw = raw;
    this.writeCache(snapshot.receivedAtWallMs);
    this.setState({ status: 'ready', snapshot, error: null });
    return parsed;
  }

  private setState(patch: Partial<PetStoreState>) {
    const next = { ...this.state, ...patch };
    const changed = (Object.keys(patch) as (keyof PetStoreState)[]).some(
      (key) => next[key] !== this.state[key],
    );
    if (!changed) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  private readCache(): PetSnapshot | null {
    try {
      return deserializePetCache(
        this.deps.storage.getItem(petCacheKey(this.deps.userId)),
        this.deps.userId,
      );
    } catch {
      return null;
    }
  }

  private writeCache(receivedAtWallMs: number) {
    try {
      this.deps.storage.setItem(
        petCacheKey(this.deps.userId),
        serializePetCache(this.deps.userId, this.raw, receivedAtWallMs),
      );
    } catch {
      // Sin almacenamiento (modo privado…): se sigue funcionando sin copia local.
    }
  }

  private clearCache() {
    try {
      this.deps.storage.removeItem(petCacheKey(this.deps.userId));
    } catch {
      // Nada que hacer.
    }
  }
}
