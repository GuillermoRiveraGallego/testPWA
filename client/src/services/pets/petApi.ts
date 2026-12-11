import { PetApiError, type PetApi } from '../../game/pet/PetStore';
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
  if (code === '22023') return new PetApiError('invalid-name', message);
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

/** RPC de mascotas en Supabase (ver `supabase/migrations/…_pets.sql`). */
export const supabasePetApi: PetApi = {
  getMyPet: () => call(() => getSupabase().rpc('get_my_pet')),
  createMyPet: (name) => call(() => getSupabase().rpc('create_my_pet', { p_name: name })),
  petMyPet: () => call(() => getSupabase().rpc('pet_my_pet')),
};
