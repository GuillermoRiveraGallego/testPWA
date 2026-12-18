/**
 * Cacas en el suelo cuando la mascota está sucia. El servidor manda los umbrales y cuáles se han
 * recogido ya (y paga cada una al recogerla, `collect_poop`); aquí solo se decide qué se ve:
 * - Cada caca sale cuando la higiene baja de su umbral: con más suciedad, más cacas.
 * - Una caca recogida no vuelve a salir hasta que la higiene sube por encima de su umbral (el baño)
 *   y vuelve a bajar.
 */

/** Cacas que tocan con esta higiene (índices). */
export function poopsDue(hygiene: number, thresholds: readonly number[]): number[] {
  return thresholds.flatMap((threshold, index) => (hygiene < threshold ? [index] : []));
}

/** Recogidas que siguen contando (tras el baño ya no cuenta ninguna). */
export function forgetCleaned(
  cleaned: readonly number[],
  hygiene: number,
  thresholds: readonly number[],
): number[] {
  const due = poopsDue(hygiene, thresholds);
  return cleaned.filter((index) => due.includes(index));
}

/** Cacas que se ven: las que tocan menos las ya recogidas. */
export function visiblePoops(
  hygiene: number,
  cleaned: readonly number[],
  thresholds: readonly number[],
): number[] {
  return poopsDue(hygiene, thresholds).filter((index) => !cleaned.includes(index));
}
