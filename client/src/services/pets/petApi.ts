import type { CatalogApi } from '../../game/catalog/CatalogStore';
import { PetApiError, type GameAction, type PetApi } from '../../game/pet/PetStore';
import { getSupabase } from '../supabase';

interface RpcError {
  code?: string;
  message?: string;
}

/** Traduce los errores de PostgREST/Postgres a tipos que entiende la lógica del juego. */
function toPetApiError(error: RpcError): PetApiError {
  const code = error.code ?? '';
  const message = error.message ?? '';
  // supabase-js no lanza al fallar la red: devuelve un error sin código con el mensaje de fetch.
  if (!code && /fetch|network|load failed|timed out|abort/i.test(message)) {
    return new PetApiError('offline', message);
  }
  if (code === '22023' && /pet_name/.test(message)) return new PetApiError('invalid-name', message);
  if (code === 'P0002') return new PetApiError('no-pet', message);
  if (code === '28000' || code === '42501' || code === 'PGRST301' || code === 'PGRST303') {
    return new PetApiError('unauthorized', message);
  }
  return new PetApiError('server', message || 'Error del servidor');
}

async function call<T>(
  request: () => PromiseLike<{ data: T; error: RpcError | null }>,
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new PetApiError('offline', 'Sin conexión');
  }
  let result: { data: T; error: RpcError | null };
  try {
    result = await request();
  } catch (error) {
    throw new PetApiError('offline', error instanceof Error ? error.message : String(error));
  }
  if (result.error) throw toPetApiError(result.error);
  return result.data;
}

/** Cada acción del juego con su RPC (ver `supabase/migrations/`). */
function rpcFor(action: GameAction, requestId: string) {
  const supabase = getSupabase();
  switch (action.type) {
    case 'buy':
      return supabase.rpc('buy_item', {
        p_item_id: action.itemId,
        p_quantity: action.quantity,
        p_request_id: requestId,
      });
    case 'feed':
      return supabase.rpc('feed_pet', { p_item_id: action.itemId, p_request_id: requestId });
    case 'wash':
      return supabase.rpc('wash_pet', { p_request_id: requestId });
    case 'sleep':
      return supabase.rpc('sleep_pet', { p_request_id: requestId });
    case 'wake':
      return supabase.rpc('wake_pet', { p_request_id: requestId });
    case 'start-minigame':
      return supabase.rpc('start_minigame', { p_game: action.game, p_request_id: requestId });
    case 'finish-minigame':
      return supabase.rpc('finish_minigame', {
        p_session_id: action.sessionId,
        p_score: action.score,
        p_request_id: requestId,
      });
    case 'equip':
      return supabase.rpc('equip_item', { p_item_id: action.itemId, p_request_id: requestId });
    case 'unequip':
      return supabase.rpc('unequip_slot', { p_slot: action.slot, p_request_id: requestId });
    case 'collect-poop':
      return supabase.rpc('collect_poop', { p_poop: action.poop, p_request_id: requestId });
  }
}

/** RPC de la mascota en Supabase. */
export const supabasePetApi: PetApi = {
  getMyPet: () => call(() => getSupabase().rpc('get_my_pet')),
  createMyPet: (name) => call(() => getSupabase().rpc('create_my_pet', { p_name: name })),
  petMyPet: () => call(() => getSupabase().rpc('pet_my_pet')),
  act: (action, requestId) => call(() => rpcFor(action, requestId)),
};

export const supabaseCatalogApi: CatalogApi = {
  getCatalog: () => call(() => getSupabase().rpc('get_catalog')),
};
