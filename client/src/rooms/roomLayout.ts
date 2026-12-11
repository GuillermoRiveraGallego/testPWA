import type { CSSProperties } from 'react';

/**
 * Colocación de los elementos de las habitaciones respecto a dos variables CSS que publica la
 * pantalla de juego a partir de la escena 3D:
 * - `--floor-y`: línea donde la pared se une con el suelo (detrás de la mascota).
 * - `--pet-h`: alto de la mascota en pantalla.
 * Así la composición se mantiene en cualquier tamaño de pantalla y la mascota queda de pie sobre
 * el suelo.
 */

/** Posición horizontal relativa al centro de la mascota (k = múltiplos de su alto). */
export const fromCenter = (k: number, extraPx = 0) =>
  `calc(50% + var(--pet-h) * ${k} + ${extraPx}px)`;

/** Mueble apoyado en el suelo, contra la pared. `aspect` = alto / ancho. */
export function standing(left: string, widthK: number, aspect: number, sinkPx = 14): CSSProperties {
  return {
    position: 'absolute',
    left,
    width: `calc(var(--pet-h) * ${widthK})`,
    height: `calc(var(--pet-h) * ${widthK * aspect})`,
    top: `calc(var(--floor-y) + ${sinkPx}px - var(--pet-h) * ${widthK * aspect})`,
  };
}

/** Objeto en la pared o en el suelo: `topK` = distancia vertical al suelo en altos de mascota. */
export function placed(left: string, widthK: number, aspect: number, topK: number): CSSProperties {
  return {
    position: 'absolute',
    left,
    width: `calc(var(--pet-h) * ${widthK})`,
    height: `calc(var(--pet-h) * ${widthK * aspect})`,
    top: `calc(var(--floor-y) + var(--pet-h) * ${topK})`,
  };
}

/** Sombra suave bajo los muebles. */
export const FURNITURE_SHADOW = 'drop-shadow(0 6px 4px rgba(70, 45, 80, 0.16))';
