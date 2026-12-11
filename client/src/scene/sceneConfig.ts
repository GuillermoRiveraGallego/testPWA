import type { FitOptions } from './fitCamera';

/** Parámetros de la escena del personaje. Valores en unidades de escena (altura del personaje = 1). */
export const SCENE_CONFIG = {
  camera: {
    // FOV estrecho: menos distorsión de perspectiva, aspecto más fiel al modelo.
    fovDeg: 30,
    // La mascota ocupa como máximo el 44 % del alto y el 56 % del ancho del escenario (la zona
    // entre la barra superior y la navegación): un 20 % menos que en la versión anterior.
    maxHeightFill: 0.44,
    maxWidthFill: 0.56,
  } satisfies FitOptions,
  /** Exposición del tone mapping. */
  exposure: 1.45,
  /** Límite de densidad de píxeles: por encima de 2 el coste en batería no compensa. */
  dpr: [1, 2] as [number, number],
  /**
   * Proporción ancho/alto aproximada del modelo, solo para colocar el suelo de la habitación
   * antes de que termine de cargar el GLB (después se usa la medida exacta).
   */
  approxAspect: 1.07,
} as const;
