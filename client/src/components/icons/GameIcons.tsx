import type { SVGProps } from 'react';

/**
 * Iconos del juego, dibujados a mano con un estilo común: rejilla de 32×32, formas rellenas y
 * redondeadas en `currentColor` y un brillo blanco. Sin recursos externos.
 */
export type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

const SHINE = { fill: '#fff', opacity: 0.45 } as const;
/**
 * Color de los detalles interiores (cruceta del mando, corazón de la bolsa…). Por defecto blanco;
 * sobre un icono blanco (botón activo) se cambia con la variable CSS `--icon-detail`.
 */
const DETAIL = 'var(--icon-detail, #fff)';

export function StarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M16 3.5l3.64 7.98 8.72.99-6.46 5.94 1.74 8.6L16 22.7l-7.64 4.31 1.74-8.6-6.46-5.94 8.72-.99z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M11.4 12.6c1.6-.3 2.6-.6 3.3-2.3"
        stroke="#fff"
        strokeOpacity="0.5"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </Icon>
  );
}

export function CoinIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="16" cy="16" r="13" />
      <circle
        cx="16"
        cy="16"
        r="9.6"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      {/* Huella de la mascota. */}
      <g fill="#fff" opacity="0.9">
        <ellipse cx="16" cy="18.6" rx="3.6" ry="3" />
        <circle cx="11.8" cy="14.4" r="1.6" />
        <circle cx="14.4" cy="12" r="1.6" />
        <circle cx="17.6" cy="12" r="1.6" />
        <circle cx="20.2" cy="14.4" r="1.6" />
      </g>
    </Icon>
  );
}

export function HungerIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Muslito: hueso + carne. */}
      <path
        d="M10.6 19.6l-3.4 3.4a2.4 2.4 0 1 0-1.3 3.9 2.4 2.4 0 1 0 3.9-1.3l3.4-3.4z"
        fill="#fff"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="19.2" cy="12.8" rx="9.6" ry="7.6" transform="rotate(-45 19.2 12.8)" />
      <ellipse cx="17.2" cy="9.6" rx="3.4" ry="1.8" transform="rotate(-45 17.2 9.6)" {...SHINE} />
    </Icon>
  );
}

export function HygieneIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12.5" cy="18.5" r="8.5" />
      <circle cx="23" cy="10.5" r="5.5" />
      <circle cx="24.5" cy="22.5" r="3.5" />
      <ellipse cx="9.6" cy="15.4" rx="2.6" ry="1.6" transform="rotate(-35 9.6 15.4)" {...SHINE} />
      <ellipse cx="21.4" cy="8.8" rx="1.6" ry="1" transform="rotate(-35 21.4 8.8)" {...SHINE} />
    </Icon>
  );
}

export function HappinessIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M16 27.6S3.6 20.4 3.6 11.9C3.6 7.6 6.9 4.4 10.9 4.4c2.2 0 4 1 5.1 2.7 1.1-1.7 2.9-2.7 5.1-2.7 4 0 7.3 3.2 7.3 7.5 0 8.5-12.4 15.7-12.4 15.7z" />
      <ellipse cx="9.6" cy="10.4" rx="2.6" ry="1.7" transform="rotate(-40 9.6 10.4)" {...SHINE} />
    </Icon>
  );
}

export function EnergyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M18.6 3.2L6.8 18.2h8.3l-2.3 10.6 12.4-15.6h-8.4z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M17 7.6l-4.4 5.7"
        stroke="#fff"
        strokeOpacity="0.5"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Icon>
  );
}

export function KitchenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Cazuela con tapa. */}
      <circle cx="16" cy="6.6" r="2.1" />
      <path d="M5.2 13.2a10.8 5.6 0 0 1 21.6 0z" />
      <path d="M5.6 15.2h20.8v6.6a5.6 5.6 0 0 1-5.6 5.6h-9.6a5.6 5.6 0 0 1-5.6-5.6z" />
      <rect x="1.8" y="16.4" width="4.6" height="3.4" rx="1.7" />
      <rect x="25.6" y="16.4" width="4.6" height="3.4" rx="1.7" />
      <rect x="8.6" y="17.8" width="3" height="6" rx="1.5" {...SHINE} />
    </Icon>
  );
}

export function BathIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Bañera con burbujas. */}
      <circle cx="10" cy="8.6" r="2.8" />
      <circle cx="15.6" cy="6.4" r="2.1" />
      <circle cx="20.6" cy="9" r="3.1" />
      <rect x="2.6" y="13" width="26.8" height="3.4" rx="1.7" />
      <path d="M4.4 17.6h23.2v1.6a7.6 7.6 0 0 1-7.6 7.6h-8a7.6 7.6 0 0 1-7.6-7.6z" />
      <rect x="7.4" y="25.4" width="3" height="4" rx="1.5" />
      <rect x="21.6" y="25.4" width="3" height="4" rx="1.5" />
      <rect x="8" y="19.4" width="7" height="2.4" rx="1.2" {...SHINE} />
    </Icon>
  );
}

export function GamesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Mando. */}
      <path d="M9.6 8.6h12.8c3.7 0 6.6 3.2 6.2 6.9l-.6 6.2c-.3 2.5-2.4 4.4-4.9 4.4-1.6 0-3.1-.8-4-2.2l-1.3-2.1h-3.6l-1.3 2.1c-.9 1.4-2.4 2.2-4 2.2-2.5 0-4.6-1.9-4.9-4.4l-.6-6.2C3 11.8 5.9 8.6 9.6 8.6z" />
      <path d="M9.4 12.8h2.4v2.4h2.4v2.4h-2.4V20H9.4v-2.4H7v-2.4h2.4z" fill={DETAIL} />
      <circle cx="21.4" cy="14.2" r="1.7" fill={DETAIL} />
      <circle cx="24.6" cy="17.4" r="1.7" fill={DETAIL} />
    </Icon>
  );
}

export function BedroomIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Luna y estrella. */}
      <path d="M20.4 4.2a11.8 11.8 0 1 0 7.4 17.6 9.6 9.6 0 0 1-7.4-17.6z" />
      <path d="M24.8 3.6l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" />
      <ellipse cx="9.8" cy="12.2" rx="2.8" ry="1.7" transform="rotate(-50 9.8 12.2)" {...SHINE} />
    </Icon>
  );
}

export function ShopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {/* Bolsa de la compra con corazón. */}
      <path
        d="M11.4 11.4V9.6a4.6 4.6 0 0 1 9.2 0v1.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="M5.6 11h20.8l-1.5 14.6a3 3 0 0 1-3 2.7H10.1a3 3 0 0 1-3-2.7z" />
      <path
        d="M16 24.2s-4.8-2.8-4.8-6.1c0-1.6 1.2-2.8 2.7-2.8.9 0 1.6.4 2.1 1.1.5-.7 1.2-1.1 2.1-1.1 1.5 0 2.7 1.2 2.7 2.8 0 3.3-4.8 6.1-4.8 6.1z"
        fill={DETAIL}
        opacity="0.9"
      />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M16 7v18M7 16h18" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </Icon>
  );
}

export function WeightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 9h16l4 17a2 2 0 0 1-2 2.4H6A2 2 0 0 1 4 26z" />
      <circle cx="16" cy="9" r="4.5" />
      <path d="M16 17.5l3-3" stroke={DETAIL} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11 20a5 5 0 0 1 10 0" fill="none" stroke={DETAIL} strokeWidth="2.4" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 14v-3a6 6 0 0 1 12 0v3" fill="none" stroke="currentColor" strokeWidth="3.4" />
      <rect x="6" y="13" width="20" height="15" rx="4.5" />
      <circle cx="16" cy="20.5" r="2.4" fill={DETAIL} />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M9 9l14 14M23 9L9 23"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
    </Icon>
  );
}

export function BasketIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path
        d="M11 13l4-7M21 13l-4-7"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="M3.5 12h25a1.5 1.5 0 0 1 1.4 2L26 26.5a2.5 2.5 0 0 1-2.4 1.5H8.4A2.5 2.5 0 0 1 6 26.5L2.1 14a1.5 1.5 0 0 1 1.4-2z" />
      <path d="M11 17v6M16 17v6M21 17v6" stroke={DETAIL} strokeWidth="2.4" strokeLinecap="round" />
    </Icon>
  );
}

export function SoundIcon({ muted, ...props }: IconProps & { muted?: boolean }) {
  return (
    <Icon {...props}>
      <path d="M4 12.5h5l7-6v19l-7-6H4z" />
      {muted ? (
        <path
          d="M21 12l7 8M28 12l-7 8"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M21 11c2.5 3 2.5 7 0 10M25 8c4.5 5 4.5 11 0 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )}
    </Icon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="16" cy="16" r="7" />
      <path
        d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="13.5" cy="13.5" r="2" {...SHINE} />
    </Icon>
  );
}
