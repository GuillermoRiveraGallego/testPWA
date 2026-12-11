/**
 * Autenticación de jugadores (Supabase Auth con correo y contraseña).
 *
 * Importar siempre desde aquí: `import { useAuth } from '../auth';`
 */
export { AuthProvider } from './AuthProvider';
export { useAuth } from './useAuth';
export {
  RemoteUnavailableError,
  type AuthActionResult,
  type AuthContextValue,
  type AuthStatus,
  type Credentials,
} from './AuthContext';
export { AUTH_NOTICE_MESSAGES, type AuthNotice } from './authNotices';
export {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
} from './authValidation';
