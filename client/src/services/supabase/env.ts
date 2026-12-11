import { validateSupabaseConfig } from './keys';

/**
 * Configuración de Supabase leída de las variables de entorno de Vite (.env.local).
 * Vite las incrusta en el bundle al compilar: deben estar presentes al ejecutar `pnpm run deploy`.
 */
export const supabaseConfigResult = validateSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const isSupabaseConfigured = supabaseConfigResult.ok;
