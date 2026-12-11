import { supabaseConfigResult } from './env';

export type SupabaseHealth =
  { ok: true; latencyMs: number } | { ok: false; error: string; status?: number };

/**
 * Comprueba que el proyecto de Supabase responde y acepta la clave pública.
 * Consulta el endpoint de salud del servicio de autenticación (no necesita tablas ni sesión).
 */
export async function checkSupabaseConnection(timeoutMs = 8000): Promise<SupabaseHealth> {
  if (!supabaseConfigResult.ok) return { ok: false, error: supabaseConfigResult.message };

  const { url, publishableKey } = supabaseConfigResult.config;
  const started = performance.now();
  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: `Supabase respondió ${response.status}` };
    }
    return { ok: true, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
