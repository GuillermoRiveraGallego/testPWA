import { isSnapshotNewer, petRewardRemainingMs, projectNeeds } from './petMath.ts';
import { normalizePetName, validatePetName } from './petName.ts';
import {
  deserializePetCache,
  parsePetPayload,
  petCacheKey,
  serializePetCache,
  snapshotFromServer,
} from './petPayload.ts';
import type { Clock, NeedValues, PetSnapshot } from './petTypes.ts';

/** Llamadas al servidor (RPC de Supabase). Devuelven la respuesta JSON sin validar. */
export interface PetApi {
  /** Mascota del jugador o null si aún no tiene. */
  getMyPet(): Promise<unknown>;
  createMyPet(name: string): Promise<unknown>;
  petMyPet(): Promise<unknown>;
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
  /** El servidor ha concedido una recompensa (p. ej. +5 de felicidad por acariciar). */
  onReward?: (amount: number) => void;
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
}

export type CreatePetResult = { ok: true } | { ok: false; error: string };

const OFFLINE_MESSAGE = 'Sin conexión. Conéctate a internet para continuar.';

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

/**
 * Estado de la mascota en el cliente (sin React).
 *
 * - El servidor manda: cada respuesta sustituye al estado anterior si es más reciente (revisión y
 *   hora del servidor), así las respuestas desordenadas o de otros dispositivos no lo estropean.
 * - Copia local por jugador para jugar sin conexión. Nunca se envía al servidor.
 * - Peticiones mínimas: al arrancar, al recuperar la conexión, al volver a primer plano si los
 *   datos tienen más de un minuto y cada pocos minutos en primer plano. Entre medias, las
 *   necesidades se calculan en el cliente con las velocidades del servidor.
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

  // -------------------------------------------------------------------------------------------

  /** Aplica una respuesta del servidor si es más reciente que la actual. */
  private accept(raw: unknown) {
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
