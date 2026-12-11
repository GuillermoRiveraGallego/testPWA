import { RoomBase } from '../RoomBase';
import { FURNITURE_SHADOW, fromCenter, placed, standing } from '../roomLayout';

const LINE = '#9DA8E6';

const STARS = [
  { cx: 36, cy: 40, r: 2.6, delay: '0s' },
  { cx: 56, cy: 28, r: 1.8, delay: '0.7s' },
  { cx: 46, cy: 74, r: 2.2, delay: '1.3s' },
  { cx: 102, cy: 96, r: 2.4, delay: '0.4s' },
  { cx: 40, cy: 104, r: 1.6, delay: '1.8s' },
  { cx: 104, cy: 28, r: 1.6, delay: '1s' },
];

/** Dormitorio: noche lavanda, ventana con luna y estrellas, cama, lámpara y alfombra redonda. */
export function BedroomScene() {
  return (
    <RoomBase
      wall="linear-gradient(180deg, #DEE2FC 0%, #C5CCF2 100%)"
      wallPattern={{
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 22px, transparent 22px 44px)',
      }}
      floor={{
        color: '#C3BCEB',
        pattern: 'repeating-linear-gradient(90deg, #C8C0EE 0 58px, #B3AAE2 58px 61px)',
        patternSize: 'auto',
      }}
      baseboard="#A7B0EA"
    >
      {/* Ventana de noche */}
      <svg
        viewBox="0 0 140 150"
        style={{ ...placed(fromCenter(-1.32), 0.66, 150 / 140, -1.42), filter: FURNITURE_SHADOW }}
      >
        <defs>
          <linearGradient id="bedroom-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4F60C4" />
            <stop offset="1" stopColor="#97A3EE" />
          </linearGradient>
        </defs>
        <rect x="14" y="10" width="112" height="116" rx="14" fill="#fff" />
        <rect x="22" y="18" width="96" height="100" rx="8" fill="url(#bedroom-sky)" />
        <path d="M90 34a18 18 0 1 0 14 30 14 14 0 0 1-14-30z" fill="#FFF1B8" />
        {STARS.map((star) => (
          <circle
            key={`${star.cx}-${star.cy}`}
            cx={star.cx}
            cy={star.cy}
            r={star.r}
            fill="#fff"
            className="animate-twinkle [transform-box:fill-box] origin-center motion-reduce:animate-none"
            style={{ animationDelay: star.delay }}
          />
        ))}
        <rect x="68" y="18" width="4" height="100" fill="#fff" />
        <rect x="22" y="66" width="96" height="4" fill="#fff" />
        <path d="M6 6h22c0 40-6 80-14 124H6z" fill="#FFB7C9" />
        <path d="M134 6h-22c0 40 6 80 14 124h8z" fill="#FFB7C9" />
        <rect x="2" y="2" width="136" height="9" rx="4.5" fill={LINE} />
        <rect
          x="8"
          y="124"
          width="124"
          height="12"
          rx="6"
          fill="#fff"
          stroke={LINE}
          strokeWidth="3"
        />
      </svg>

      {/* Alfombra redonda bajo la mascota */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse,#FFD2DE_0_32%,#FFE7EE_33%_55%,#FFC3D3_56%_70%,#FFE2EA_71%)] shadow-[0_4px_0_rgba(200,120,150,0.25)]"
        style={{
          top: 'calc(var(--floor-y) + var(--pet-h) * 0.02)',
          width: 'calc(var(--pet-h) * 1.55)',
          height: 'calc(var(--pet-h) * 0.3)',
        }}
      />

      {/* Mesita con lámpara encendida */}
      <svg
        viewBox="0 0 90 170"
        style={{ ...standing(fromCenter(-1.02), 0.42, 170 / 90), filter: FURNITURE_SHADOW }}
      >
        <defs>
          <radialGradient id="bedroom-glow">
            <stop offset="0" stopColor="#FFF2B3" stopOpacity="0.95" />
            <stop offset="1" stopColor="#FFF2B3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle
          cx="45"
          cy="44"
          r="44"
          fill="url(#bedroom-glow)"
          className="animate-glow motion-reduce:animate-none"
        />
        <path
          d="M24 58h42l-8-34H32z"
          fill="#FFE08A"
          stroke="#F2C15C"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <rect x="43" y="58" width="4" height="30" fill="#B7A6E8" />
        <rect x="32" y="86" width="26" height="14" rx="6" fill="#B7A6E8" />
        <rect
          x="6"
          y="100"
          width="78"
          height="66"
          rx="10"
          fill="#C9BCF0"
          stroke="#A796E0"
          strokeWidth="3"
        />
        <path d="M12 130h66" stroke="#A796E0" strokeWidth="3" />
        <circle cx="45" cy="117" r="4" fill="#A796E0" />
        <circle cx="45" cy="148" r="4" fill="#A796E0" />
      </svg>

      {/* Cama */}
      <svg
        viewBox="0 0 240 150"
        style={{ ...standing(fromCenter(0.52), 1.2, 150 / 240), filter: FURNITURE_SHADOW }}
      >
        <rect x="4" y="16" width="34" height="132" rx="16" fill={LINE} />
        <rect x="10" y="24" width="22" height="40" rx="11" fill="#B8C0F0" />
        <rect x="24" y="74" width="210" height="48" rx="18" fill="#fff" />
        <ellipse cx="66" cy="70" rx="32" ry="15" fill="#fff" stroke="#DADFFB" strokeWidth="3" />
        <path d="M96 64h128a12 12 0 0 1 12 12v40a12 12 0 0 1-12 12H96z" fill="#8C9EF0" />
        <g fill="#fff" opacity="0.55">
          <circle cx="120" cy="84" r="5" />
          <circle cx="152" cy="100" r="5" />
          <circle cx="184" cy="82" r="5" />
          <circle cx="210" cy="106" r="5" />
          <circle cx="128" cy="114" r="5" />
        </g>
        <rect x="40" y="120" width="12" height="28" rx="6" fill={LINE} />
        <rect x="212" y="120" width="12" height="28" rx="6" fill={LINE} />
      </svg>
    </RoomBase>
  );
}
