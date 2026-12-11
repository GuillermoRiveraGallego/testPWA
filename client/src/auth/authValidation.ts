/**
 * Validación de los formularios de acceso (en el cliente, para dar errores claros antes de llamar a
 * Supabase). La validación definitiva la hace siempre Supabase Auth.
 */

/** Longitud mínima de contraseña. Debe coincidir con «Minimum password length» en Supabase. */
export const MIN_PASSWORD_LENGTH = 8;
/** Supabase Auth (bcrypt) no admite contraseñas de más de 72 caracteres. */
export const MAX_PASSWORD_LENGTH = 72;

// Formato razonable: algo@dominio.tld, sin espacios. Supabase valida el resto.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  const value = normalizeEmail(email);
  if (!value) return 'Escribe tu correo.';
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) return 'Ese correo no parece válido.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Escribe una contraseña.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `La contraseña no puede tener más de ${MAX_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): string | null {
  if (!confirmation) return 'Repite la contraseña.';
  if (password !== confirmation) return 'Las contraseñas no coinciden.';
  return null;
}
