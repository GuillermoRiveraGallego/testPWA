/**
 * Punto de entrada del servicio de Supabase (backend del juego).
 *
 * Importar siempre desde aquí: `import { getSupabase } from '../services/supabase';`
 */
export { getSupabase, type TypedSupabaseClient } from './client';
export type { Database } from './database.types';
export { isSupabaseConfigured } from './env';
export { checkSupabaseConnection, type SupabaseHealth } from './health';
