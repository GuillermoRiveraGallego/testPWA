import type { Session } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '../services/supabase';
import { isConnectivityError, isInvalidSessionError } from './authErrors';
import type { AuthNotice } from './authNotices';

type BootResult =
  /** Sesión recuperada de este dispositivo (renovada si hacía falta). */
  | { kind: 'session'; session: Session }
  /** Hay sesión guardada pero no se ha podido renovar por falta de conexión: el jugador sigue dentro. */
  | { kind: 'offline-session' }
  | { kind: 'no-session'; notice: AuthNotice | null };

async function boot(): Promise<BootResult> {
  if (!isSupabaseConfigured) return { kind: 'no-session', notice: 'not-configured' };

  const supabase = getSupabase();
  // Recupera la sesión guardada en localStorage y la renueva si el token ha caducado.
  await supabase.auth.initialize();

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (session) return { kind: 'session', session };
  // Token caducado y sin conexión: supabase-js conserva la sesión, no se cierra.
  if (error && isConnectivityError(error)) return { kind: 'offline-session' };
  return {
    kind: 'no-session',
    notice: error && isInvalidSessionError(error) ? 'session-expired' : null,
  };
}

let bootPromise: Promise<BootResult> | null = null;

/** Comprobación de sesión al arrancar. Una sola vez por carga (también con StrictMode). */
export function bootAuth(): Promise<BootResult> {
  bootPromise ??= boot().catch((error: unknown) => {
    console.error('Error al recuperar la sesión.', error);
    return { kind: 'no-session', notice: null } as const;
  });
  return bootPromise;
}
