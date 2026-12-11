import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { supabaseConfigResult } from './env';

export type TypedSupabaseClient = SupabaseClient<Database>;

/** Clave de localStorage donde supabase-js guarda la sesión. Solo la gestiona supabase-js. */
const AUTH_STORAGE_KEY = 'testpwa-auth';

let client: TypedSupabaseClient | null = null;

/**
 * Cliente de Supabase (único para toda la app), creado la primera vez que se pide.
 *
 * Se crea de forma perezosa (lo pide la autenticación al arrancar) y la escena sigue funcionando
 * aunque falte la configuración.
 *
 * @throws Error si Supabase no está configurado o la clave no es pública.
 */
export function getSupabase(): TypedSupabaseClient {
  if (client) return client;
  if (!supabaseConfigResult.ok) throw new Error(supabaseConfigResult.message);

  const { url, publishableKey } = supabaseConfigResult.config;
  client = createClient<Database>(url, publishableKey, {
    auth: {
      // supabase-js guarda la sesión en localStorage (clave AUTH_STORAGE_KEY) y la renueva sola:
      // el jugador se identifica una vez y entra directamente en las siguientes aperturas.
      persistSession: true,
      autoRefreshToken: true,
      // Acceso con correo y contraseña: no llega ninguna sesión por la URL (sin OAuth ni enlaces).
      detectSessionInUrl: false,
      storageKey: AUTH_STORAGE_KEY,
    },
  });
  return client;
}
