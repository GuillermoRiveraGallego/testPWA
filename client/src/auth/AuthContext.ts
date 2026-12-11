import { createContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { AuthNotice } from './authNotices';

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in';

/** Resultado de una acción de acceso: `error` es un mensaje listo para mostrar al jugador. */
export type AuthActionResult = { ok: true } | { ok: false; error: string };

export interface Credentials {
  email: string;
  password: string;
}

export interface AuthContextValue {
  /** `loading` mientras se recupera la sesión al arrancar: no se muestra ni el acceso ni el juego. */
  status: AuthStatus;
  /**
   * Sesión actual. Puede ser `null` con `status === 'signed-in'` si hay una sesión guardada en el
   * dispositivo que no se ha podido renovar por falta de conexión: el jugador sigue dentro.
   */
  session: Session | null;
  /** Usuario de Supabase Auth. `user.id` es el identificador único del jugador. */
  user: User | null;
  /** El servidor ha confirmado la sesión durante esta ejecución de la app. */
  verified: boolean;
  /** Hay red según el navegador. */
  online: boolean;
  /**
   * Se pueden hacer operaciones remotas autenticadas: sesión validada por el servidor y conexión.
   * Toda futura llamada a Supabase que requiera identidad debe usar `requireRemoteSession()`.
   */
  remoteAvailable: boolean;
  /** Aviso para la pantalla de acceso (p. ej. sesión caducada). */
  notice: AuthNotice | null;
  signIn: (credentials: Credentials) => Promise<AuthActionResult>;
  signUp: (credentials: Credentials) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  /** Devuelve la sesión si se pueden hacer operaciones remotas; si no, lanza `RemoteUnavailableError`. */
  requireRemoteSession: () => Session;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/** Operación remota rechazada: sin conexión o sesión todavía no validada por el servidor. */
export class RemoteUnavailableError extends Error {
  constructor() {
    super('Operación no disponible: sin conexión o sesión pendiente de validar.');
    this.name = 'RemoteUnavailableError';
  }
}
