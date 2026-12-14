import type { KeyValueStorage } from '../pet/PetStore.ts';

/**
 * Catálogo de artículos (alimentos, accesorios, decoración y estilos de habitación).
 *
 * Lo define el servidor (precio, nivel mínimo, efectos); el cliente solo pone el dibujo de cada
 * artículo. Se pide una vez por sesión y se guarda una copia local para verlo sin conexión.
 */

export type ItemCategory = 'food' | 'accessory' | 'decoration' | 'room_style';

export interface FoodEffects {
  hunger: number;
  happiness: number;
  energy: number;
  /** kg */
  weight: number;
  experience: number;
}

export interface CatalogItem {
  id: string;
  category: ItemCategory;
  name: string;
  price: number;
  minLevel: number;
  sortOrder: number;
  /** Ranura (accesorios) o `decor:<habitación>` / `style:<habitación>`. */
  slot: string | null;
  food: FoodEffects | null;
}

export interface CatalogApi {
  getCatalog(): Promise<unknown>;
}

const CATEGORIES: readonly ItemCategory[] = ['food', 'accessory', 'decoration', 'room_style'];

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, fallback = 0) => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
};

/** Valida la respuesta de `get_catalog`. Ignora los artículos con formato desconocido. */
export function parseCatalog(raw: unknown): { items: CatalogItem[]; version: number } {
  if (!isObject(raw) || !Array.isArray(raw.items)) throw new Error('Catálogo no válido');
  const items: CatalogItem[] = [];
  for (const entry of raw.items) {
    if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string') {
      continue;
    }
    const category = entry.category as ItemCategory;
    if (!CATEGORIES.includes(category)) continue;
    const food = isObject(entry.food) ? entry.food : null;
    items.push({
      id: entry.id,
      category,
      name: entry.name,
      price: num(entry.price),
      minLevel: num(entry.min_level, 1),
      sortOrder: num(entry.sort_order),
      slot: typeof entry.slot === 'string' ? entry.slot : null,
      food: food
        ? {
            hunger: num(food.hunger),
            happiness: num(food.happiness),
            energy: num(food.energy),
            weight: num(food.weight),
            experience: num(food.experience),
          }
        : null,
    });
  }
  items.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return { items, version: num(raw.version) };
}

export interface CatalogState {
  items: readonly CatalogItem[];
  byId: ReadonlyMap<string, CatalogItem>;
  loaded: boolean;
}

export const CATALOG_CACHE_KEY = 'mysterpou:catalog:v1';

const toState = (items: CatalogItem[], loaded: boolean): CatalogState => ({
  items,
  byId: new Map(items.map((item) => [item.id, item])),
  loaded,
});

export class CatalogStore {
  private state: CatalogState;
  private readonly listeners = new Set<() => void>();
  private loading: Promise<void> | null = null;
  private fetched = false;
  private readonly api: CatalogApi;
  private readonly storage: KeyValueStorage;

  constructor(api: CatalogApi, storage: KeyValueStorage) {
    this.api = api;
    this.storage = storage;
    this.state = toState(this.readCache(), false);
  }

  getState = (): CatalogState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Pide el catálogo si aún no se ha pedido en esta sesión (o si `force`). */
  load(force = false): Promise<void> {
    if (this.fetched && !force) return Promise.resolve();
    this.loading ??= this.fetch().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async fetch() {
    try {
      const raw = await this.api.getCatalog();
      const { items } = parseCatalog(raw);
      this.fetched = true;
      this.state = toState(items, true);
      try {
        this.storage.setItem(CATALOG_CACHE_KEY, JSON.stringify(raw));
      } catch {
        // Sin copia local.
      }
      for (const listener of this.listeners) listener();
    } catch {
      // Se reintentará con la próxima conexión; mientras, se usa la copia local.
    }
  }

  private readCache(): CatalogItem[] {
    try {
      const json = this.storage.getItem(CATALOG_CACHE_KEY);
      return json ? parseCatalog(JSON.parse(json)).items : [];
    } catch {
      return [];
    }
  }
}
