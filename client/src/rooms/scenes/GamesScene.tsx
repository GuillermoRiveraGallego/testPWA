import { RoomBase } from '../RoomBase';
import { FURNITURE_SHADOW, fromCenter, placed, standing } from '../roomLayout';

const FLAG_COLORS = ['#FF8FB8', '#FFD45C', '#7FD8F5', '#9EE6B8', '#C3A5FF'];
/** Banderines a lo largo de una cuerda curva (curva cuadrática de 0 a 360). */
const FLAGS = Array.from({ length: 9 }, (_, index) => {
  const x = 20 + index * 40;
  const t = x / 360;
  const y = 8 + 52 * t * (1 - t);
  return { x, y, color: FLAG_COLORS[index % FLAG_COLORS.length] };
});

const STAR_PATH =
  'M16 3.5l3.64 7.98 8.72.99-6.46 5.94 1.74 8.6L16 22.7l-7.64 4.31 1.74-8.6-6.46-5.94 8.72-.99z';

/** Sala de juegos: lilas, moqueta a rayas, banderines, cuadros, cubos y pelota. */
export function GamesScene() {
  return (
    <RoomBase
      wall="linear-gradient(180deg, #F8F3FF 0%, #E6DAFF 100%)"
      wallPattern={{
        backgroundImage:
          'radial-gradient(circle at 20% 30%, rgba(255,143,184,0.35) 3px, transparent 3.5px), radial-gradient(circle at 70% 70%, rgba(127,216,245,0.4) 3px, transparent 3.5px), radial-gradient(circle at 80% 20%, rgba(255,212,92,0.45) 2.5px, transparent 3px)',
        backgroundSize: '80px 80px',
      }}
      floor={{
        color: '#DCCEFB',
        pattern: 'repeating-linear-gradient(90deg, #D3C2FA 0 50px, #E6DCFD 50px 100px)',
        patternSize: 'auto',
      }}
      baseboard="#C1A9F7"
    >
      {/* Banderines */}
      <svg
        viewBox="0 0 360 60"
        preserveAspectRatio="xMidYMin meet"
        className="absolute inset-x-0 w-full"
        style={{
          top: 'calc(var(--floor-y) - var(--pet-h) * 1.62)',
          height: 'calc(var(--pet-h) * 0.3)',
        }}
      >
        <path d="M0 8Q180 60 360 8" stroke="#B79CF5" strokeWidth="3" fill="none" />
        {FLAGS.map((flag) => (
          <path
            key={flag.x}
            d={`M${flag.x - 14} ${flag.y - 1}L${flag.x + 14} ${flag.y + 1}L${flag.x} ${flag.y + 28}z`}
            fill={flag.color}
            stroke="#fff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      {/* Cuadros */}
      <svg
        viewBox="0 0 80 100"
        style={{ ...placed(fromCenter(-1.05), 0.36, 1.25, -1.28), filter: FURNITURE_SHADOW }}
      >
        <rect
          x="4"
          y="4"
          width="72"
          height="92"
          rx="10"
          fill="#fff"
          stroke="#B79CF5"
          strokeWidth="5"
        />
        <rect x="13" y="13" width="54" height="74" rx="5" fill="#F1E9FF" />
        {/* La posición va en el grupo: la animación CSS sustituiría al atributo `transform`. */}
        <g transform="translate(16 26) scale(1.5)">
          <path
            d={STAR_PATH}
            fill="#FFD45C"
            stroke="#F2B52B"
            strokeWidth="2"
            strokeLinejoin="round"
            className="animate-twinkle [transform-box:fill-box] origin-center motion-reduce:animate-none"
          />
        </g>
      </svg>
      <svg
        viewBox="0 0 80 80"
        style={{ ...placed(fromCenter(0.72), 0.32, 1, -1.18), filter: FURNITURE_SHADOW }}
      >
        <rect
          x="4"
          y="4"
          width="72"
          height="72"
          rx="10"
          fill="#fff"
          stroke="#B79CF5"
          strokeWidth="5"
        />
        <rect x="13" y="13" width="54" height="54" rx="5" fill="#E2F6FD" />
        <path
          d="M40 60S22 49 22 37c0-5 4-9 9-9 4 0 7 2 9 5 2-3 5-5 9-5 5 0 9 4 9 9 0 12-18 23-18 23z"
          fill="#FF8FB8"
        />
      </svg>

      {/* Cubos de juguete */}
      <svg
        viewBox="0 0 120 112"
        style={{ ...standing(fromCenter(-1.17), 0.56, 112 / 120, 30), filter: FURNITURE_SHADOW }}
      >
        <rect
          x="4"
          y="56"
          width="52"
          height="52"
          rx="9"
          fill="#FF9EC3"
          stroke="#E5779F"
          strokeWidth="4"
        />
        <path
          d="M30 94s-12-7-12-15c0-3.5 2.6-6 6-6 2.4 0 4.6 1.4 6 3.4 1.4-2 3.6-3.4 6-3.4 3.4 0 6 2.5 6 6 0 8-12 15-12 15z"
          fill="#fff"
        />
        <rect
          x="62"
          y="56"
          width="52"
          height="52"
          rx="9"
          fill="#FFD45C"
          stroke="#E8B42E"
          strokeWidth="4"
        />
        <path d={STAR_PATH} transform="translate(72 66) scale(1)" fill="#fff" />
        <rect
          x="34"
          y="4"
          width="52"
          height="52"
          rx="9"
          fill="#7FD8F5"
          stroke="#4EBEE3"
          strokeWidth="4"
          transform="rotate(6 60 30)"
        />
        <circle cx="60" cy="30" r="10" fill="#fff" transform="rotate(6 60 30)" />
      </svg>

      {/* Pelota */}
      <svg
        viewBox="0 0 100 100"
        style={{ ...placed(fromCenter(0.7), 0.4, 1, -0.18), filter: FURNITURE_SHADOW }}
      >
        <defs>
          <clipPath id="games-ball">
            <circle cx="50" cy="50" r="44" />
          </clipPath>
        </defs>
        <g clipPath="url(#games-ball)">
          <rect width="100" height="100" fill="#fff" />
          <rect y="14" width="100" height="20" fill="#FF8FB8" />
          <rect y="46" width="100" height="16" fill="#FFD45C" />
          <rect y="74" width="100" height="20" fill="#7FD8F5" />
        </g>
        <circle cx="50" cy="50" r="44" fill="none" stroke="#B79CF5" strokeWidth="4" />
        <ellipse
          cx="34"
          cy="30"
          rx="10"
          ry="6"
          fill="#fff"
          opacity="0.7"
          transform="rotate(-30 34 30)"
        />
      </svg>
    </RoomBase>
  );
}
