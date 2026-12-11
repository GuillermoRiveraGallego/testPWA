/**
 * Nombre de la mascota: mismas reglas que la función `create_my_pet` del servidor (que es quien
 * decide). Aquí solo sirven para dar errores claros antes de enviar.
 */

export const PET_NAME_MAX_LENGTH = 20;

/** Quita espacios al principio y al final y junta los repetidos. */
export function normalizePetName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

export function validatePetName(name: string): string | null {
  const normalized = normalizePetName(name);
  // Se cuentan caracteres (no unidades UTF-16), igual que `char_length` en Postgres.
  const length = [...normalized].length;
  if (length === 0) return 'Ponle un nombre a tu mascota.';
  if (length > PET_NAME_MAX_LENGTH) return `Como mucho ${PET_NAME_MAX_LENGTH} caracteres.`;
  if (CONTROL_CHARACTERS.test(normalized)) return 'Ese nombre tiene caracteres no válidos.';
  return null;
}
