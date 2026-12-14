import type { CSSProperties, ReactNode } from 'react';
import { FURNITURE_SHADOW, fromCenter, placed, standing } from './roomLayout';

/**
 * Decoración que se compra en la tienda (SVG propios). Cada pieza tiene su sitio en su
 * habitación, colocado respecto al suelo y al tamaño de la mascota como el resto de muebles.
 */

interface Decor {
  viewBox: string;
  style: CSSProperties;
  art: ReactNode;
}

const OUT = { stroke: '#7A5A48', strokeWidth: 3, strokeLinejoin: 'round' as const };

const DECOR: Record<string, Decor> = {
  deco_plant: {
    viewBox: '0 0 80 110',
    style: standing(fromCenter(-0.92), 0.3, 110 / 80, 44),
    art: (
      <>
        <ellipse cx="26" cy="36" rx="14" ry="26" fill="#6FCB98" transform="rotate(-25 26 36)" />
        <ellipse cx="54" cy="34" rx="14" ry="26" fill="#5FC25A" transform="rotate(22 54 34)" />
        <ellipse cx="40" cy="26" rx="12" ry="26" fill="#8FD3A8" />
        <path d="M16 62h48l-6 44H22z" fill="#FF9E7A" {...OUT} />
        <rect x="12" y="56" width="56" height="12" rx="6" fill="#FFB08F" {...OUT} />
      </>
    ),
  },
  deco_clock: {
    viewBox: '0 0 90 100',
    style: placed(fromCenter(-0.56), 0.3, 100 / 90, -1.3),
    art: (
      <>
        <path d="M14 30 10 4l24 16zM76 30l4-26-24 16z" fill="#5E5552" />
        <circle cx="45" cy="52" r="38" fill="#5E5552" />
        <circle cx="45" cy="54" r="29" fill="#FFF9F2" />
        <path d="M45 54V34M45 54l14 8" stroke="#3A2A2A" strokeWidth="4" strokeLinecap="round" />
        <circle cx="45" cy="54" r="3.5" fill="#E0533D" />
        <path d="M45 92c-4 0-6 4-6 8h12c0-4-2-8-6-8z" fill="#5E5552" />
      </>
    ),
  },
  deco_ducks: {
    viewBox: '0 0 100 90',
    style: standing(fromCenter(0.88), 0.32, 90 / 100, 48),
    art: (
      <>
        {[
          [28, 66, 1],
          [68, 68, 0.9],
          [48, 36, 0.8],
        ].map(([x, y, s]) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
            <ellipse
              cx="0"
              cy="8"
              rx="22"
              ry="14"
              fill="#FFD84D"
              stroke="#E0A400"
              strokeWidth="2.5"
            />
            <circle cx="-8" cy="-10" r="11" fill="#FFD84D" stroke="#E0A400" strokeWidth="2.5" />
            <path d="M-19-10h-9l6 5z" fill="#FF8F66" />
            <circle cx="-11" cy="-12" r="2" fill="#3A2A2A" />
          </g>
        ))}
      </>
    ),
  },
  deco_towels: {
    viewBox: '0 0 110 100',
    style: placed(fromCenter(-0.62), 0.36, 100 / 110, -1.32),
    art: (
      <>
        <rect x="4" y="8" width="102" height="8" rx="4" fill="#B8C4D6" />
        <rect x="12" y="14" width="40" height="78" rx="8" fill="#FF9EC4" />
        <rect x="12" y="74" width="40" height="8" fill="#FFF" opacity="0.6" />
        <rect x="58" y="14" width="40" height="66" rx="8" fill="#7CD3F7" />
        <rect x="58" y="62" width="40" height="8" fill="#FFF" opacity="0.6" />
      </>
    ),
  },
  deco_ball: {
    viewBox: '0 0 100 100',
    style: standing(fromCenter(-0.98), 0.34, 1, 50),
    art: (
      <>
        <circle cx="50" cy="50" r="46" fill="#FF6FA8" stroke="#D94C86" strokeWidth="3" />
        <path d="M8 46c28-10 56 10 84 0" fill="none" stroke="#FFD84D" strokeWidth="10" />
        <path d="M30 10c12 26 12 54 0 80" fill="none" stroke="#7CD3F7" strokeWidth="10" />
        <circle cx="34" cy="30" r="8" fill="#fff" opacity="0.5" />
      </>
    ),
  },
  deco_arcade: {
    viewBox: '0 0 90 160',
    style: standing(fromCenter(-1.02), 0.48, 160 / 90, 10),
    art: (
      <>
        <path d="M10 20h70l-6 136H16z" fill="#7553D1" {...OUT} stroke="#4A2FA0" />
        <rect x="18" y="30" width="54" height="44" rx="6" fill="#1E1A3A" />
        <path d="M28 60l8-12 8 8 8-14 10 18z" fill="#7BD66A" />
        <circle cx="62" cy="40" r="4" fill="#FFD84D" />
        <rect x="16" y="84" width="58" height="18" rx="6" fill="#A07CF2" />
        <circle cx="32" cy="93" r="5" fill="#FF6FA8" />
        <circle cx="52" cy="93" r="5" fill="#FFD84D" />
        <circle cx="64" cy="93" r="5" fill="#7CD3F7" />
        <rect x="6" y="6" width="78" height="20" rx="8" fill="#FF8F66" />
        <path
          d="M24 16h42"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="6 5"
        />
      </>
    ),
  },
  deco_teddy: {
    viewBox: '0 0 100 110',
    style: standing(fromCenter(-0.74), 0.3, 110 / 100, 46),
    art: (
      <>
        <circle cx="26" cy="20" r="13" fill="#C8936A" />
        <circle cx="74" cy="20" r="13" fill="#C8936A" />
        <circle cx="26" cy="20" r="6" fill="#F2C9A4" />
        <circle cx="74" cy="20" r="6" fill="#F2C9A4" />
        <ellipse cx="50" cy="82" rx="34" ry="26" fill="#C8936A" />
        <circle cx="50" cy="40" r="28" fill="#D9A57A" />
        <ellipse cx="50" cy="50" rx="12" ry="9" fill="#F2C9A4" />
        <circle cx="40" cy="36" r="3.5" fill="#3A2A2A" />
        <circle cx="60" cy="36" r="3.5" fill="#3A2A2A" />
        <ellipse cx="50" cy="47" rx="4" ry="3" fill="#3A2A2A" />
        <path d="M44 72h12l-6 7z" fill="#FF6FA8" />
        <circle cx="50" cy="72" r="3" fill="#E2559A" />
      </>
    ),
  },
  deco_moonlamp: {
    viewBox: '0 0 80 120',
    style: placed(fromCenter(-0.5), 0.26, 120 / 80, -1.4),
    art: (
      <>
        <path d="M40 0v40" stroke="#9DA8E6" strokeWidth="3" />
        <circle cx="40" cy="78" r="38" fill="#FFF1B8" opacity="0.35" className="animate-glow" />
        <path
          d="M52 46a32 32 0 1 0 0 64 26 26 0 0 1 0-64z"
          fill="#FFE58A"
          stroke="#E8C24A"
          strokeWidth="3"
        />
        <circle cx="34" cy="70" r="4" fill="#F2D06B" />
        <circle cx="40" cy="92" r="3" fill="#F2D06B" />
      </>
    ),
  },
};

/** Dibujo de una decoración (también para la tienda). */
export function DecorArt({ id, className }: { id: string; className?: string }) {
  const decor = DECOR[id];
  if (!decor) return null;
  return (
    <svg viewBox={decor.viewBox} className={className} aria-hidden="true">
      {decor.art}
    </svg>
  );
}

/** Decoración colocada en su sitio de la habitación. */
export function RoomDecor({ id }: { id: string }) {
  const decor = DECOR[id];
  if (!decor) return null;
  return (
    <svg
      viewBox={decor.viewBox}
      data-decor={id}
      aria-hidden="true"
      className="animate-pop-in motion-reduce:animate-none"
      style={{ ...decor.style, filter: FURNITURE_SHADOW }}
    >
      {decor.art}
    </svg>
  );
}
