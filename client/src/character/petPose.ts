/**
 * Dónde está la mascota en la pantalla (px, coordenadas del viewport). La escena 3D lo actualiza
 * en cada fotograma; la interfaz lo lee cuando lo necesita (soltar comida en la boca, burbujas,
 * «Zzz»…) sin re-renderizar nada.
 */
export interface ScreenPoint {
  x: number;
  y: number;
}

export const petPose = {
  /** Ya se ha dibujado al menos un fotograma. */
  ready: false,
  /** Centro del cuerpo y semiejes de la elipse que ocupa. */
  center: { x: 0, y: 0 } as ScreenPoint,
  rx: 1,
  ry: 1,
  /** Boca y parte alta de la cabeza. */
  mouth: { x: 0, y: 0 } as ScreenPoint,
  head: { x: 0, y: 0 } as ScreenPoint,
};

/** Distancia del punto a la boca relativa al tamaño de la mascota (0 = en la boca). */
export function distanceToMouth(x: number, y: number): number {
  if (!petPose.ready) return Infinity;
  const size = Math.max(petPose.ry * 2, 1);
  return Math.hypot(x - petPose.mouth.x, y - petPose.mouth.y) / size;
}
