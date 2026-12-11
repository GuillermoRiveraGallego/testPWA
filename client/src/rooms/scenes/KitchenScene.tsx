import { RoomBase } from '../RoomBase';
import { FURNITURE_SHADOW, fromCenter, placed, standing } from '../roomLayout';

const LINE = '#EFA07C';

/** Cocina: tonos melocotón, suelo de baldosas, nevera, encimera con cazuela humeante y estante. */
export function KitchenScene() {
  return (
    <RoomBase
      wall="linear-gradient(180deg, #FFF4EC 0%, #FFE3D3 100%)"
      wallPattern={{
        backgroundImage: 'radial-gradient(circle, rgba(255,143,102,0.16) 3px, transparent 3.5px)',
        backgroundSize: '30px 30px',
      }}
      floor={{
        color: '#FCE0CC',
        pattern: 'conic-gradient(#F9CBAD 25%, #FFF1E7 0 50%, #F9CBAD 0 75%, #FFF1E7 0)',
        patternSize: '90px 90px',
      }}
      baseboard="#F6B394"
    >
      {/* Nevera */}
      <svg
        viewBox="0 0 120 220"
        style={{ ...standing(fromCenter(-1.22), 0.68, 220 / 120), filter: FURNITURE_SHADOW }}
      >
        <rect
          x="6"
          y="4"
          width="108"
          height="208"
          rx="20"
          fill="#FFF9F5"
          stroke={LINE}
          strokeWidth="5"
        />
        <path d="M8 82h104" stroke={LINE} strokeWidth="5" />
        <rect x="88" y="30" width="9" height="34" rx="4.5" fill="#F58E66" />
        <rect x="88" y="100" width="9" height="52" rx="4.5" fill="#F58E66" />
        <rect x="16" y="16" width="8" height="52" rx="4" fill="#fff" />
        {/* Dibujo sujeto con imanes */}
        <rect
          x="30"
          y="98"
          width="38"
          height="44"
          rx="4"
          fill="#fff"
          stroke="#F3C9B4"
          strokeWidth="2"
          transform="rotate(-4 49 120)"
        />
        <circle cx="49" cy="116" r="9" fill="#FFD45C" />
        <path
          d="M37 136c6-6 18-6 24 0"
          stroke="#8FD3A8"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="46" cy="98" r="4.5" fill="#FF7EB3" />
        <path
          d="M30 34s-8-5-8-10c0-3 2-5 4.5-5 1.6 0 2.8.8 3.5 2 .7-1.2 1.9-2 3.5-2 2.5 0 4.5 2 4.5 5 0 5-8 10-8 10z"
          fill="#FF7EB3"
        />
        <circle cx="34" cy="168" r="7" fill="#7FD8B0" />
        <rect x="20" y="208" width="16" height="8" rx="4" fill={LINE} />
        <rect x="84" y="208" width="16" height="8" rx="4" fill={LINE} />
      </svg>

      {/* Estante con botes y una planta */}
      <svg
        viewBox="0 0 160 84"
        style={{ ...placed(fromCenter(0.58, 6), 0.8, 84 / 160, -1.12), filter: FURNITURE_SHADOW }}
      >
        <rect
          x="14"
          y="22"
          width="32"
          height="40"
          rx="9"
          fill="#FFE9A8"
          stroke="#F2C15C"
          strokeWidth="3"
        />
        <rect x="11" y="15" width="38" height="10" rx="5" fill="#FF8F66" />
        <rect
          x="58"
          y="32"
          width="28"
          height="30"
          rx="8"
          fill="#C9F0DC"
          stroke="#86D9B0"
          strokeWidth="3"
        />
        <rect x="55" y="26" width="34" height="9" rx="4.5" fill="#7FD8B0" />
        <path
          d="M104 40h34l-4 22h-26z"
          fill="#FF9E7A"
          stroke={LINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse cx="114" cy="28" rx="7" ry="13" fill="#8FD3A8" transform="rotate(-25 114 28)" />
        <ellipse cx="128" cy="26" rx="7" ry="14" fill="#6FCB98" transform="rotate(20 128 26)" />
        <rect x="0" y="62" width="160" height="11" rx="5.5" fill={LINE} />
        <path d="M24 73v8M136 73v8" stroke={LINE} strokeWidth="5" strokeLinecap="round" />
      </svg>

      {/* Encimera con cazuela humeante */}
      <svg
        viewBox="0 -44 200 184"
        style={{ ...standing(fromCenter(0.56, 6), 0.98, 184 / 200), filter: FURNITURE_SHADOW }}
      >
        <g
          className="motion-reduce:hidden"
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
          opacity="0.9"
        >
          <path className="animate-steam [transform-box:fill-box]" d="M80 -6c-7-8 7-12 0-22" />
          <path
            className="animate-steam [animation-delay:0.8s] [transform-box:fill-box]"
            d="M94 -10c-7-8 7-12 0-22"
          />
          <path
            className="animate-steam [animation-delay:1.6s] [transform-box:fill-box]"
            d="M108 -6c-7-8 7-12 0-22"
          />
        </g>
        <rect x="48" y="12" width="10" height="7" rx="3.5" fill="#E46F45" />
        <rect x="128" y="12" width="10" height="7" rx="3.5" fill="#E46F45" />
        <rect x="56" y="6" width="74" height="26" rx="10" fill="#FF8F66" />
        <rect x="64" y="12" width="20" height="5" rx="2.5" fill="#fff" opacity="0.5" />
        <path d="M52 8a41 12 0 0 1 82 0z" fill="#FFB08F" />
        <circle cx="93" cy="-6" r="5" fill="#E46F45" />
        <rect
          x="0"
          y="30"
          width="200"
          height="16"
          rx="8"
          fill="#FFF7F2"
          stroke={LINE}
          strokeWidth="4"
        />
        <rect
          x="4"
          y="44"
          width="192"
          height="92"
          rx="14"
          fill="#FFD3BD"
          stroke={LINE}
          strokeWidth="4"
        />
        <rect
          x="18"
          y="58"
          width="76"
          height="64"
          rx="10"
          fill="#FFE4D7"
          stroke={LINE}
          strokeWidth="3"
        />
        <rect
          x="106"
          y="58"
          width="76"
          height="64"
          rx="10"
          fill="#FFE4D7"
          stroke={LINE}
          strokeWidth="3"
        />
        <circle cx="84" cy="90" r="4" fill={LINE} />
        <circle cx="116" cy="90" r="4" fill={LINE} />
      </svg>
    </RoomBase>
  );
}
