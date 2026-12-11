import type { CSSProperties, ReactNode } from 'react';

/**
 * Piezas comunes de las habitaciones (solo CSS y SVG propios, sin imágenes externas).
 *
 * La pantalla de juego publica dos variables CSS calculadas a partir de la escena 3D:
 * - `--floor-y`: línea donde la pared se une con el suelo (detrás de la mascota).
 * - `--pet-h`: alto de la mascota en pantalla.
 * Los muebles se colocan y escalan respecto a ellas, así la composición se mantiene en cualquier
 * tamaño de pantalla y la mascota siempre queda de pie sobre el suelo.
 */

interface FloorProps {
  /** Color base del suelo. */
  color: string;
  /** Dibujo del suelo (se proyecta en perspectiva). */
  pattern: string;
  patternSize: string;
}

/** Suelo en perspectiva: el dibujo se aleja hacia la pared. */
function Floor({ color, pattern, patternSize }: FloorProps) {
  return (
    <div
      className="absolute inset-x-0 bottom-0 overflow-hidden"
      style={{ top: 'var(--floor-y)', background: color }}
    >
      <div
        className="absolute bottom-0 left-[-100%] h-[1800px] w-[300%] origin-bottom"
        style={{
          backgroundImage: pattern,
          backgroundSize: patternSize,
          backgroundPosition: 'center bottom',
          transform: 'perspective(900px) rotateX(60deg)',
        }}
      />
      {/* Bruma cerca de la pared: da profundidad. */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.5),rgba(255,255,255,0)_55%)]" />
    </div>
  );
}

interface RoomBaseProps {
  /** Fondo de la pared (degradado). */
  wall: string;
  /** Dibujo de la pared (papel pintado). */
  wallPattern?: CSSProperties;
  floor: FloorProps;
  /** Color del zócalo. */
  baseboard: string;
  children?: ReactNode;
}

export function RoomBase({ wall, wallPattern, floor, baseboard, children }: RoomBaseProps) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: wall }}>
      {wallPattern && <div className="absolute inset-0" style={wallPattern} />}
      <Floor {...floor} />
      <div
        className="absolute inset-x-0 h-3 shadow-[0_3px_6px_rgba(70,45,80,0.12)]"
        style={{ top: 'calc(var(--floor-y) - 12px)', background: baseboard }}
      />
      {children}
    </div>
  );
}
