/**
 * Cacas en el suelo cuando la mascota está sucia. Son solo visuales (no cambian nada en el
 * servidor):
 * - Cada caca sale cuando la higiene baja de su umbral: con más suciedad, más cacas (hasta 3).
 * - El jugador las recoge tocándolas. Una caca recogida no vuelve a salir hasta que la higiene
 *   sube por encima de su umbral (el baño) y vuelve a bajar.
 * - Las recogidas se guardan en este dispositivo.
 */

/** Higiene por debajo de la cual sale cada caca (la primera, la segunda y la tercera). */
export const POOP_HYGIENE_THRESHOLDS = [55, 35, 15] as const;

const STORAGE_KEY = 'mysterpou:poops-cleaned';

/** Cacas que tocan con esta higiene (índices). */
export function poopsDue(hygiene: number): number[] {
  return POOP_HYGIENE_THRESHOLDS.flatMap((threshold, index) =>
    hygiene < threshold ? [index] : [],
  );
}

/** Olvida las recogidas que ya no tocan (tras el baño), para que puedan volver a salir. */
export function forgetCleaned(cleaned: readonly number[], hygiene: number): number[] {
  const due = poopsDue(hygiene);
  return cleaned.filter((index) => due.includes(index));
}

/** Cacas que se ven: las que tocan menos las ya recogidas. */
export function visiblePoops(hygiene: number, cleaned: readonly number[]): number[] {
  return poopsDue(hygiene).filter((index) => !cleaned.includes(index));
}

export function readCleanedPoops(): number[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value)
      ? value.filter(
          (index): index is number =>
            Number.isInteger(index) && index >= 0 && index < POOP_HYGIENE_THRESHOLDS.length,
        )
      : [];
  } catch {
    return [];
  }
}

export function writeCleanedPoops(cleaned: readonly number[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Sin almacenamiento: las recogidas duran hasta cerrar la app.
  }
}
