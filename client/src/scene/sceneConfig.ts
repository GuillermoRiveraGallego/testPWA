import type { FitOptions } from './fitCamera';

/** Parámetros de la escena del personaje. Valores en unidades de escena (altura del personaje = 1). */
export const SCENE_CONFIG = {
  camera: {
    // FOV estrecho: menos distorsión de perspectiva, aspecto más fiel al render original.
    fovDeg: 30,
    // El personaje ocupa como máximo el 55 % del alto y el 70 % del ancho disponibles.
    maxHeightFill: 0.55,
    maxWidthFill: 0.7,
  } satisfies FitOptions,
  /** Exposición del tone mapping. Ajustada para acercar el render al PNG de referencia. */
  exposure: 1.45,
  /** Límite de densidad de píxeles: por encima de 2 el coste en batería no compensa. */
  dpr: [1, 2] as [number, number],
  shadow: {
    opacity: 0.42,
    blur: 2.6,
    scale: 2.4,
    far: 0.8,
    resolution: 512,
  },
} as const;
