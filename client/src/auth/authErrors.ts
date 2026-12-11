import {
  isAuthApiError,
  isAuthError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  isAuthWeakPasswordError,
} from '@supabase/supabase-js';
import { MIN_PASSWORD_LENGTH } from './authValidation';

/**
 * Error de conectividad (sin red, tiempo agotado, servidor caído temporalmente).
 * NO invalida la sesión: el jugador sigue dentro y se reintenta al recuperar la conexión.
 */
export function isConnectivityError(error: unknown): boolean {
  return isAuthRetryableFetchError(error);
}

/** Códigos de Supabase Auth que indican que la sesión ya no existe o fue revocada. */
const INVALID_SESSION_CODES = new Set([
  'session_not_found',
  'session_expired',
  'refresh_token_not_found',
  'refresh_token_already_used',
  'user_not_found',
  'user_banned',
  'bad_jwt',
]);

/**
 * El servidor ha rechazado la sesión: caducada, revocada o usuario eliminado.
 * Hay que volver a identificarse.
 */
export function isInvalidSessionError(error: unknown): boolean {
  if (isAuthSessionMissingError(error)) return true;
  if (!isAuthApiError(error)) return false;
  if (error.code && INVALID_SESSION_CODES.has(error.code)) return true;
  return error.status === 401 || error.status === 403;
}

const WEAK_PASSWORD_REASONS: Record<string, string> = {
  length: `al menos ${MIN_PASSWORD_LENGTH} caracteres`,
  characters: 'mezclar letras, números y símbolos',
  pwned: 'una contraseña que no haya aparecido en filtraciones conocidas',
};

/** Traduce los errores de Supabase Auth a mensajes para el jugador. */
export function authErrorMessage(error: unknown): string {
  if (isConnectivityError(error)) return 'Sin conexión. Conéctate a internet e inténtalo de nuevo.';

  if (isAuthWeakPasswordError(error)) {
    const reasons = error.reasons.map((reason) => WEAK_PASSWORD_REASONS[reason]).filter(Boolean);
    return reasons.length
      ? `Contraseña demasiado débil: usa ${reasons.join(' y ')}.`
      : 'Contraseña demasiado débil. Prueba con otra.';
  }

  if (isAuthError(error)) {
    switch (error.code) {
      case 'invalid_credentials':
        return 'Correo o contraseña incorrectos.';
      case 'user_already_exists':
      case 'email_exists':
        return 'Ya existe una cuenta con ese correo. Inicia sesión.';
      case 'over_request_rate_limit':
      case 'over_email_send_rate_limit':
        return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
      case 'email_address_invalid':
        return 'Ese correo no es válido.';
      case 'signup_disabled':
        return 'El registro de nuevas cuentas está cerrado ahora mismo.';
      case 'email_provider_disabled':
        return 'El acceso con correo no está disponible ahora mismo.';
      case 'email_not_confirmed':
        return 'Esta cuenta aún no está activada. Inténtalo más tarde.';
      case 'user_banned':
        return 'Esta cuenta está bloqueada.';
    }
    if (error.status === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  }

  return 'No se ha podido completar. Inténtalo de nuevo.';
}
