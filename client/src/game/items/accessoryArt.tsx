import type { ReactNode } from 'react';

/** Dibujos de los accesorios para la tienda (SVG propios, 64 × 64). */
const O = { stroke: '#4A3A44', strokeWidth: 2.4, strokeLinejoin: 'round' as const };

const ART: Record<string, ReactNode> = {
  bow_pink: (
    <>
      <path d="M32 32 10 18c-4 6-4 22 0 28z" fill="#FF7EB3" {...O} />
      <path d="M32 32 54 18c4 6 4 22 0 28z" fill="#FF7EB3" {...O} />
      <circle cx="32" cy="32" r="7" fill="#E2559A" {...O} />
    </>
  ),
  hat_party: (
    <>
      <path d="M32 6 14 54h36z" fill="#FF6FA8" {...O} />
      <path d="M20 40h24M24 28h16" stroke="#FFD84D" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="7" r="5" fill="#fff" {...O} />
      <ellipse cx="32" cy="55" rx="20" ry="4" fill="#E2559A" />
    </>
  ),
  hat_beanie: (
    <>
      <path d="M10 44c0-18 10-30 22-30s22 12 22 30z" fill="#6FB8FF" {...O} />
      <rect x="8" y="40" width="48" height="12" rx="6" fill="#fff" {...O} />
      <circle cx="32" cy="12" r="7" fill="#FF7EB3" {...O} />
    </>
  ),
  hat_top: (
    <>
      <rect x="18" y="10" width="28" height="36" rx="3" fill="#2B2633" {...O} />
      <rect x="18" y="36" width="28" height="7" fill="#E0533D" />
      <ellipse cx="32" cy="47" rx="26" ry="6" fill="#2B2633" {...O} />
    </>
  ),
  flower_crown: (
    <>
      <ellipse cx="32" cy="40" rx="26" ry="10" fill="none" stroke="#5FC25A" strokeWidth="4" />
      {[
        [10, 38, '#FF9EC4'],
        [22, 30, '#FFD84D'],
        [32, 28, '#fff'],
        [42, 30, '#B8A2FF'],
        [54, 38, '#FF9EC4'],
      ].map(([x, y, color]) => (
        <g key={`${x}`}>
          <circle
            cx={x as number}
            cy={y as number}
            r="6"
            fill={color as string}
            {...O}
            strokeWidth={1.6}
          />
          <circle cx={x as number} cy={y as number} r="2.2" fill="#F5A623" />
        </g>
      ))}
    </>
  ),
  crown_gold: (
    <>
      <path d="M8 48 12 18l12 14 8-18 8 18 12-14 4 30z" fill="#F5C542" {...O} />
      <rect x="8" y="46" width="48" height="8" rx="3" fill="#E0A400" {...O} />
      <circle cx="32" cy="38" r="4" fill="#FF4F6D" />
      <circle cx="18" cy="40" r="3" fill="#6FB8FF" />
      <circle cx="46" cy="40" r="3" fill="#7BD66A" />
    </>
  ),
  glasses_round: (
    <>
      <circle
        cx="19"
        cy="34"
        r="12"
        fill="#fff"
        fillOpacity="0.5"
        stroke="#3A2A2A"
        strokeWidth="4"
      />
      <circle
        cx="45"
        cy="34"
        r="12"
        fill="#fff"
        fillOpacity="0.5"
        stroke="#3A2A2A"
        strokeWidth="4"
      />
      <path d="M31 32c1-2 1-2 2 0" stroke="#3A2A2A" strokeWidth="4" fill="none" />
    </>
  ),
  glasses_sun: (
    <>
      <path
        d="M6 26h24c0 10-4 16-12 16S6 36 6 26zM34 26h24c0 10-4 16-12 16s-12-6-12-16z"
        fill="#20242E"
        {...O}
      />
      <path d="M30 28h4" stroke="#1E1A24" strokeWidth="4" />
      <path d="M11 30l6 0" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
    </>
  ),
  glasses_heart: (
    <>
      {[18, 46].map((x) => (
        <path
          key={x}
          d={`M${x} 44s-12-7-12-15c0-4 3-7 7-7 2 0 4 1 5 3 1-2 3-3 5-3 4 0 7 3 7 7 0 8-12 15-12 15z`}
          fill="#FF7EB3"
          fillOpacity="0.7"
          stroke="#E0335A"
          strokeWidth="3.5"
        />
      ))}
      <path d="M30 28h4" stroke="#E0335A" strokeWidth="3.5" />
    </>
  ),
  bowtie_red: (
    <>
      <path d="M32 32 8 18v28zM32 32l24-14v28z" fill="#E0533D" {...O} />
      <rect x="26" y="25" width="12" height="14" rx="4" fill="#B93A28" {...O} />
    </>
  ),
  necklace_bell: (
    <>
      <path
        d="M8 18c4 16 44 16 48 0"
        fill="none"
        stroke="#E0533D"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="40" r="12" fill="#F5C542" {...O} />
      <path d="M22 42h20" stroke="#B9871A" strokeWidth="2.5" />
      <circle cx="32" cy="47" r="2.5" fill="#4A3A44" />
    </>
  ),
  scarf_blue: (
    <>
      <path d="M8 22c8 10 40 10 48 0v12c-8 10-40 10-48 0z" fill="#45BBE8" {...O} />
      <path d="M38 34v22l10-3-2-20" fill="#45BBE8" {...O} />
      <path d="M40 52h8" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
};

export function AccessoryArt({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {ART[id] ?? <circle cx="32" cy="32" r="20" fill="#E8E2EC" />}
    </svg>
  );
}
