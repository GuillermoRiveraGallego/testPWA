import type { CharacterDimensions } from '../character/useCharacterModel';

/** Fracción máxima del alto y del ancho de la vista que puede ocupar el personaje. */
export interface FitOptions {
  fovDeg: number;
  maxHeightFill: number;
  maxWidthFill: number;
}

/**
 * Distancia a la que debe colocarse una cámara frontal (mirando al origen por -Z) para que el
 * objeto quepa entero en la vista, sin recortes, en cualquier relación de aspecto.
 */
export function getFitDistance(
  { width, height, depth }: CharacterDimensions,
  aspect: number,
  { fovDeg, maxHeightFill, maxWidthFill }: FitOptions,
): number {
  const tanHalfFov = Math.tan((fovDeg * Math.PI) / 360);
  const safeAspect = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;

  const distanceForHeight = height / 2 / maxHeightFill / tanHalfFov;
  const distanceForWidth = width / 2 / maxWidthFill / (tanHalfFov * safeAspect);

  // Se mide desde la cara frontal del modelo, que está a depth/2 del origen.
  return depth / 2 + Math.max(distanceForHeight, distanceForWidth);
}
