import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getSupabase } from '../services/supabase';
import { bootAuth } from './authBoot';
import {
  AuthContext,
  RemoteUnavailableError,
  type AuthActionResult,
  type AuthContextValue,
  type AuthStatus,
  type Credentials,
} from './AuthContext';
import { authErrorMessage, isConnectivityError, isInvalidSessionError } from './authErrors';
import type { AuthNotice } from './authNotices';
import { normalizeEmail } from './authValidation';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  verified: boolean;
  notice: AuthNotice | null;
}

const LOADING: AuthState = {
  status: 'loading',
  session: null,
  user: null,
  verified: false,
  notice: null,
};

const signedOut = (notice: AuthNotice | null): AuthState => ({
  status: 'signed-out',
  session: null,
  user: null,
  verified: false,
  notice,
});

const OFFLINE_MESSAGE = 'Sin conexión. Conéctate a internet para entrar.';

/** Si la app vuelve a primer plano tras este tiempo, se revalida la sesión con el servidor. */
const REVALIDATE_AFTER_MS = 10 * 60 * 1000;

/**
 * Reintento mientras hay red pero la sesión no se ha podido validar (servidor inaccesible o red
 * recién recuperada). supabase-js limita los reintentos de renovación con el mismo token a uno
 * por minuto, así que algunos reintentos devuelven el fallo anterior sin llamar al servidor.
 */
const RETRY_DELAY_MS = 15 * 1000;

/**
 * Autenticación del jugador con Supabase Auth (correo y contraseña).
 *
 * - Arranque: `loading` hasta saber si hay sesión, así nunca parpadea la pantalla de login.
 * - Persistencia y renovación de tokens: las hace supabase-js (localStorage + auto refresh).
 * - Sin conexión: una sesión guardada se mantiene aunque no se pueda renovar; solo se cierra si
 *   el servidor la rechaza (caducada o revocada).
 * - Operaciones remotas: solo con sesión validada por el servidor y conexión (`remoteAvailable`).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const online = useOnlineStatus();
  const [state, setState] = useState<AuthState>(LOADING);
  const statusRef = useRef<AuthStatus>('loading');
  const voluntarySignOutRef = useRef(false);
  const lastVerifiedAtRef = useRef(0);
  const retryTimerRef = useRef<number | undefined>(undefined);
  const revalidateRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  /** Programa un reintento de validación. Sin red no hace falta: lo dispara el evento `online`. */
  const scheduleRetry = useCallback(() => {
    window.clearTimeout(retryTimerRef.current);
    if (!navigator.onLine) return;
    retryTimerRef.current = window.setTimeout(() => void revalidateRef.current(), RETRY_DELAY_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(retryTimerRef.current), []);

  /** Sesión rechazada por el servidor: se borra la sesión local y se vuelve a la pantalla de acceso. */
  const expireSession = useCallback(async () => {
    voluntarySignOutRef.current = false;
    await getSupabase().auth.signOut({ scope: 'local' });
    setState(signedOut('session-expired'));
  }, []);

  /** Confirma la sesión con el servidor (detecta sesiones revocadas aunque el token no haya caducado). */
  const verify = useCallback(async () => {
    if (!navigator.onLine) return;
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.getUser();

    if (!error && data.user) {
      window.clearTimeout(retryTimerRef.current);
      lastVerifiedAtRef.current = Date.now();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      setState((prev) =>
        prev.status === 'signed-in'
          ? { ...prev, session: session ?? prev.session, user: data.user, verified: true }
          : prev,
      );
      return;
    }
    if (isConnectivityError(error)) scheduleRetry();
    else if (isInvalidSessionError(error)) await expireSession();
  }, [expireSession, scheduleRetry]);

  /** Recupera/renueva la sesión guardada y la valida (al volver la conexión o a primer plano). */
  const revalidate = useCallback(async () => {
    if (statusRef.current !== 'signed-in') return;
    const {
      data: { session },
      error,
    } = await getSupabase().auth.getSession();

    if (session) {
      setState((prev) =>
        prev.status === 'signed-in' ? { ...prev, session, user: prev.user ?? session.user } : prev,
      );
      await verify();
    } else if (isConnectivityError(error)) {
      scheduleRetry();
    } else {
      // Ya no hay sesión: el servidor rechazó la renovación y supabase-js la ha borrado.
      setState((prev) => (prev.status === 'signed-in' ? signedOut('session-expired') : prev));
    }
  }, [verify, scheduleRetry]);

  useEffect(() => {
    revalidateRef.current = revalidate;
  }, [revalidate]);

  // Arranque + suscripción a los eventos de Supabase Auth.
  useEffect(() => {
    let active = true;

    const subscription = (() => {
      try {
        return getSupabase().auth.onAuthStateChange((event, session) => {
          // Sin llamadas a supabase-js aquí dentro (puede bloquearse): solo se actualiza el estado.
          if (statusRef.current === 'loading') return; // El arranque decide el estado inicial.
          if (event === 'SIGNED_OUT') {
            const voluntary = voluntarySignOutRef.current;
            voluntarySignOutRef.current = false;
            setState(signedOut(voluntary ? null : 'session-expired'));
          } else if (
            session &&
            (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED')
          ) {
            setState((prev) => ({
              status: 'signed-in',
              session,
              user: session.user,
              // Un token recién renovado lo ha emitido el servidor: la sesión es válida.
              verified: prev.verified || event === 'TOKEN_REFRESHED',
              notice: null,
            }));
          }
        }).data.subscription;
      } catch {
        return null; // Supabase sin configurar: lo gestiona bootAuth().
      }
    })();

    void bootAuth().then((result) => {
      if (!active) return;
      if (result.kind === 'session') {
        statusRef.current = 'signed-in';
        setState({
          status: 'signed-in',
          session: result.session,
          user: result.session.user,
          verified: false,
          notice: null,
        });
        void verify();
      } else if (result.kind === 'offline-session') {
        statusRef.current = 'signed-in';
        setState({ status: 'signed-in', session: null, user: null, verified: false, notice: null });
        scheduleRetry(); // Si hay red (servidor caído), reintenta; si no, espera al evento `online`.
      } else {
        statusRef.current = 'signed-out';
        setState(signedOut(result.notice));
      }
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [verify, scheduleRetry]);

  // Al recuperar la conexión, se renueva y valida la sesión.
  useEffect(() => {
    const onOnline = () => void revalidate();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [revalidate]);

  // Al volver a primer plano tras un rato, se revalida (p. ej. sesión cerrada desde otro dispositivo).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastVerifiedAtRef.current > REVALIDATE_AFTER_MS) void revalidate();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [revalidate]);

  /** Entra al juego con una sesión recién emitida por el servidor (ya validada). */
  const enterWithSession = useCallback((session: Session) => {
    window.clearTimeout(retryTimerRef.current);
    lastVerifiedAtRef.current = Date.now();
    statusRef.current = 'signed-in';
    setState({ status: 'signed-in', session, user: session.user, verified: true, notice: null });
  }, []);

  const signIn = useCallback(
    async ({ email, password }: Credentials): Promise<AuthActionResult> => {
      if (!navigator.onLine) return { ok: false, error: OFFLINE_MESSAGE };
      try {
        const { data, error } = await getSupabase().auth.signInWithPassword({
          email: normalizeEmail(email),
          password,
        });
        if (error) return { ok: false, error: authErrorMessage(error) };
        enterWithSession(data.session);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: authErrorMessage(error) };
      }
    },
    [enterWithSession],
  );

  const signUp = useCallback(
    async ({ email, password }: Credentials): Promise<AuthActionResult> => {
      if (!navigator.onLine) return { ok: false, error: OFFLINE_MESSAGE };
      try {
        const { data, error } = await getSupabase().auth.signUp({
          email: normalizeEmail(email),
          password,
        });
        if (error) return { ok: false, error: authErrorMessage(error) };
        if (!data.session) {
          // Supabase solo devuelve sesión si «Confirm email» está desactivado (ver README).
          console.warn(
            'Supabase: el registro no ha devuelto sesión. Desactiva «Confirm email» en Authentication → Sign In / Providers → Email.',
          );
          return { ok: false, error: 'No se ha podido activar la cuenta. Inténtalo más tarde.' };
        }
        enterWithSession(data.session);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: authErrorMessage(error) };
      }
    },
    [enterWithSession],
  );

  const signOut = useCallback(async () => {
    window.clearTimeout(retryTimerRef.current);
    voluntarySignOutRef.current = true;
    // `local`: cierra la sesión solo en este dispositivo; funciona también sin conexión.
    await getSupabase().auth.signOut({ scope: 'local' });
    statusRef.current = 'signed-out';
    setState(signedOut(null));
  }, []);

  const remoteAvailable =
    state.status === 'signed-in' && state.verified && online && state.session !== null;

  const requireRemoteSession = useCallback(() => {
    if (!remoteAvailable || !state.session) throw new RemoteUnavailableError();
    return state.session;
  }, [remoteAvailable, state.session]);

  // Estado visible en el DOM (depuración y pruebas automáticas).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.auth = state.status;
    root.dataset.remote = remoteAvailable ? 'available' : 'unavailable';
  }, [state.status, remoteAvailable]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      online,
      remoteAvailable,
      signIn,
      signUp,
      signOut,
      requireRemoteSession,
    }),
    [state, online, remoteAvailable, signIn, signUp, signOut, requireRemoteSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
