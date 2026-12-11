import { RoomBase } from '../RoomBase';
import { FURNITURE_SHADOW, fromCenter, placed } from '../roomLayout';

const LINE = '#2FB57E';

/** Destellos sobre los productos. */
function Sparkle({ x, y, delay }: { x: number; y: number; delay: string }) {
  return (
    <path
      d={`M${x} ${y - 7}l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.8z`}
      fill="#FFE27A"
      className="animate-twinkle [transform-box:fill-box] origin-center motion-reduce:animate-none"
      style={{ animationDelay: delay }}
    />
  );
}

/** Estantería con productos (sin precios reales: la economía aún no existe). */
function Shelf({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <g transform={mirrored ? 'translate(150 0) scale(-1 1)' : undefined}>
      <rect
        x="10"
        y="34"
        width="30"
        height="38"
        rx="9"
        fill="#FFC6DA"
        stroke="#F08CB2"
        strokeWidth="3"
      />
      <rect x="7" y="27" width="36" height="10" rx="5" fill="#F08CB2" />
      <rect
        x="54"
        y="42"
        width="38"
        height="30"
        rx="6"
        fill="#FFE27A"
        stroke="#E8B42E"
        strokeWidth="3"
      />
      <path d="M73 42v30M54 55h38" stroke="#FF8FB8" strokeWidth="5" />
      <path
        d="M110 30h12v10l10 18v10a4 4 0 0 1-4 4h-24a4 4 0 0 1-4-4V58l10-18z"
        fill="#A7EBD0"
        stroke={LINE}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect x="0" y="72" width="150" height="10" rx="5" fill={LINE} />
      <rect
        x="12"
        y="118"
        width="40"
        height="40"
        rx="8"
        fill="#BFE3FF"
        stroke="#6FB8EE"
        strokeWidth="3"
      />
      <circle cx="32" cy="138" r="9" fill="#fff" />
      <circle cx="80" cy="144" r="14" fill="#FFB38A" stroke="#F58E66" strokeWidth="3" />
      <rect
        x="104"
        y="124"
        width="34"
        height="34"
        rx="8"
        fill="#D9C8FF"
        stroke="#A07CF2"
        strokeWidth="3"
      />
      <rect x="0" y="158" width="150" height="10" rx="5" fill={LINE} />
      <Sparkle x={26} y={24} delay="0s" />
      <Sparkle x={124} y={22} delay="1.1s" />
      <Sparkle x={94} y={128} delay="0.6s" />
    </g>
  );
}

/** Tienda: menta, toldo de rayas, estanterías con productos y destellos. */
export function ShopScene() {
  return (
    <RoomBase
      wall="linear-gradient(180deg, #F1FDF7 0%, #D6F5E6 100%)"
      wallPattern={{
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(54,196,140,0.10) 0 28px, transparent 28px 56px)',
      }}
      floor={{
        color: '#CDEFDF',
        pattern: 'conic-gradient(#BDEAD4 25%, #EAFBF2 0 50%, #BDEAD4 0 75%, #EAFBF2 0)',
        patternSize: '80px 80px',
      }}
      baseboard="#8EDDB9"
    >
      {/* Toldo de rayas */}
      <div
        className="absolute inset-x-0 shadow-[0_6px_10px_rgba(30,120,80,0.15)]"
        style={{
          top: 'calc(var(--floor-y) - var(--pet-h) * 1.74)',
          height: 'calc(var(--pet-h) * 0.2)',
          background: 'repeating-linear-gradient(90deg, #36C48C 0 36px, #F4FFF9 36px 72px)',
        }}
      >
        <div
          className="absolute inset-x-0 top-full h-[18px]"
          style={{
            background:
              'radial-gradient(circle at 18px 0, #36C48C 17px, transparent 18px) 0 0 / 72px 18px repeat-x, radial-gradient(circle at 54px 0, #F4FFF9 17px, transparent 18px) 0 0 / 72px 18px repeat-x',
          }}
        />
      </div>

      <svg
        viewBox="0 0 150 170"
        style={{ ...placed(fromCenter(-1.3), 0.72, 170 / 150, -1.28), filter: FURNITURE_SHADOW }}
      >
        <Shelf />
      </svg>
      <svg
        viewBox="0 0 150 170"
        style={{ ...placed(fromCenter(0.58), 0.72, 170 / 150, -1.28), filter: FURNITURE_SHADOW }}
      >
        <Shelf mirrored />
      </svg>
    </RoomBase>
  );
}
