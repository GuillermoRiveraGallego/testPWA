import type { CSSProperties } from 'react';
import { RoomBase } from '../RoomBase';
import { FURNITURE_SHADOW, fromCenter, placed, standing } from '../roomLayout';

const LINE = '#8FD3EE';

/** Burbujas que suben (posición horizontal, tamaño, duración y retraso). */
const BUBBLES = [
  { left: '58%', size: 18, duration: 7, delay: 0 },
  { left: '66%', size: 12, duration: 6, delay: 1.6 },
  { left: '74%', size: 22, duration: 8, delay: 3.1 },
  { left: '82%', size: 14, duration: 6.5, delay: 4.4 },
  { left: '24%', size: 16, duration: 7.5, delay: 2.2 },
  { left: '12%', size: 10, duration: 6, delay: 5 },
];

/** Baño: azules agua, azulejos, bañera con espuma, espejo, patito y burbujas. */
export function BathroomScene() {
  return (
    <RoomBase
      wall="linear-gradient(180deg, #F0FBFF 0%, #D4F0FB 100%)"
      wallPattern={{
        backgroundImage:
          'linear-gradient(rgba(69,187,232,0.16) 2px, transparent 2px), linear-gradient(90deg, rgba(69,187,232,0.16) 2px, transparent 2px)',
        backgroundSize: '36px 36px',
      }}
      floor={{
        color: '#CDEFFA',
        pattern: 'conic-gradient(#BCE6F5 25%, #E8F8FE 0 50%, #BCE6F5 0 75%, #E8F8FE 0)',
        patternSize: '60px 60px',
      }}
      baseboard="#9ADAF1"
    >
      {/* Espejo */}
      <svg
        viewBox="0 0 100 130"
        style={{ ...placed(fromCenter(-1.12), 0.5, 1.3, -1.4), filter: FURNITURE_SHADOW }}
      >
        <circle cx="50" cy="6" r="5" fill={LINE} />
        <ellipse cx="50" cy="66" rx="44" ry="58" fill={LINE} />
        <ellipse cx="50" cy="66" rx="35" ry="49" fill="#EDFAFF" />
        <path d="M30 48l14-14M30 64l24-24" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </svg>

      {/* Bañera con espuma */}
      <svg
        viewBox="0 0 220 150"
        style={{ ...standing(fromCenter(0.55, 4), 1.08, 150 / 220), filter: FURNITURE_SHADOW }}
      >
        <path
          d="M196 46V20a12 12 0 0 0-24 0v4"
          stroke="#B3C4D4"
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
        />
        <g fill="#fff" stroke="#BCE6F5" strokeWidth="2.5">
          <circle cx="42" cy="38" r="14" />
          <circle cx="66" cy="30" r="17" />
          <circle cx="94" cy="36" r="13" />
          <circle cx="118" cy="28" r="16" />
          <circle cx="144" cy="38" r="12" />
          <circle cx="160" cy="44" r="8" />
        </g>
        <rect
          x="2"
          y="44"
          width="216"
          height="14"
          rx="7"
          fill="#F4FCFF"
          stroke={LINE}
          strokeWidth="5"
        />
        <path
          d="M12 58h196v16a54 54 0 0 1-54 54H66a54 54 0 0 1-54-54z"
          fill="#fff"
          stroke={LINE}
          strokeWidth="5"
        />
        <path
          d="M24 82c16 8 32 8 48 0s32-8 48 0 32 8 48 0 22-6 30-2"
          stroke="#BCE6F5"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M44 126l-6 18h14l4-14zM176 126l6 18h-14l-4-14z" fill="#B3C4D4" />
      </svg>

      {/* Patito de goma */}
      <svg
        viewBox="0 0 90 80"
        style={{ ...placed(fromCenter(-1.02), 0.34, 80 / 90, 0.22), filter: FURNITURE_SHADOW }}
      >
        <path
          d="M8 52c0-13 11-20 28-20h8c-6-4-9-10-9-16 0-10 8-16 18-16s17 7 17 16c0 3-1 6-2 9 10 4 14 14 10 24-4 12-17 18-34 18H32C18 67 8 63 8 52z"
          fill="#FFD84D"
          stroke="#F2B52B"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M68 18l14 3-12 6z"
          fill="#FF9A3D"
          stroke="#F07D1F"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="14" r="3.2" fill="#3B2A22" />
        <path
          d="M28 46c8 4 18 3 24-4"
          stroke="#F2B52B"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Burbujas */}
      <div className="pointer-events-none absolute inset-0 motion-reduce:hidden">
        {BUBBLES.map((bubble) => (
          <span
            key={bubble.left}
            className="animate-bubble absolute rounded-full border-2 border-white/90 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.95),rgba(190,235,250,0.35))]"
            style={
              {
                left: bubble.left,
                top: 'calc(var(--floor-y) - 10px)',
                width: bubble.size,
                height: bubble.size,
                animationDuration: `${bubble.duration}s`,
                animationDelay: `${bubble.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </RoomBase>
  );
}
