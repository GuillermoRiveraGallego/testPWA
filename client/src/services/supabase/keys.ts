/**
 * Validación de la configuración de Supabase. Módulo puro (sin `import.meta.env` ni DOM): lo usan
 * la app y el script `pnpm supabase:check` (Node).
 */

export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

export type SupabaseConfigResult =
  | { ok: true; config: SupabaseConfig }
  | {
      ok: false;
      reason: 'missing' | 'invalid-url' | 'forbidden-key' | 'invalid-key';
      message: string;
    };

/** Decodifica el payload de un JWT sin verificarlo (solo para detectar el rol de las claves antiguas). */
function jwtRole(key: string): string | null {
  const payload = key.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const role: unknown = JSON.parse(json).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

/**
 * Comprueba que la URL es la de un proyecto y que la clave es PÚBLICA.
 *
 * El repositorio y el bundle son públicos: cualquier clave que llegue al frontend es visible.
 * Por eso se rechazan explícitamente las claves secretas (`sb_secret_…`) y la antigua
 * `service_role`, que se saltan RLS.
 */
export function validateSupabaseConfig(
  url: string | undefined,
  key: string | undefined,
): SupabaseConfigResult {
  const trimmedUrl = url?.trim() ?? '';
  const trimmedKey = key?.trim() ?? '';

  if (!trimmedUrl || !trimmedKey) {
    return {
      ok: false,
      reason: 'missing',
      message:
        'Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_PUBLISHABLE_KEY (copia .env.example a .env.local).',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return { ok: false, reason: 'invalid-url', message: `VITE_SUPABASE_URL no es una URL válida.` };
  }
  if (
    parsed.protocol !== 'https:' &&
    parsed.hostname !== 'localhost' &&
    parsed.hostname !== '127.0.0.1'
  ) {
    return { ok: false, reason: 'invalid-url', message: 'VITE_SUPABASE_URL debe usar https.' };
  }

  if (trimmedKey.startsWith('sb_secret_') || jwtRole(trimmedKey) === 'service_role') {
    return {
      ok: false,
      reason: 'forbidden-key',
      message:
        'La clave configurada es SECRETA. En el frontend solo se puede usar la Publishable key (sb_publishable_…).',
    };
  }
  if (!trimmedKey.startsWith('sb_publishable_') && jwtRole(trimmedKey) !== 'anon') {
    return {
      ok: false,
      reason: 'invalid-key',
      message: 'VITE_SUPABASE_PUBLISHABLE_KEY debe ser la Publishable key (sb_publishable_…).',
    };
  }

  return {
    ok: true,
    config: { url: parsed.origin, publishableKey: trimmedKey },
  };
}
