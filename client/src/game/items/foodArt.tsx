import type { ReactNode } from 'react';

/**
 * Dibujos de los alimentos (SVG propios, 64 × 64). El catálogo (precio, efectos) lo define el
 * servidor; aquí solo está cómo se ve cada uno. Un alimento desconocido se dibuja como un plato.
 */

const OUTLINE = { stroke: '#5B3A2E', strokeWidth: 2.4, strokeLinejoin: 'round' as const };
const shine = (d: string) => <path d={d} fill="#fff" opacity="0.55" />;

const ART: Record<string, ReactNode> = {
  apple: (
    <>
      <path d="M32 18c-3-6-8-8-8-8" fill="none" {...OUTLINE} strokeLinecap="round" />
      <path d="M33 16c4-7 12-7 15-5-3 6-9 8-15 5z" fill="#7BD66A" {...OUTLINE} />
      <path
        d="M32 21c-6-4-20-4-21 11 0 13 9 23 16 23 2 0 3-1 5-1s3 1 5 1c7 0 16-10 16-23-1-15-15-15-21-11z"
        fill="#FF5E62"
        {...OUTLINE}
      />
      {shine('M19 29c1-4 4-6 7-6-3 2-5 5-5 9z')}
    </>
  ),
  banana: (
    <>
      <path
        d="M12 22c4 20 20 32 42 26 2-1 2-4 0-4-16 2-28-8-34-24-2-4-9-3-8 2z"
        fill="#FFD84D"
        {...OUTLINE}
      />
      <path d="M17 24c6 14 16 22 30 22" fill="none" stroke="#E8B524" strokeWidth="2.4" />
      <path d="M12 20l-2-6 5 1z" fill="#8A5A3A" {...OUTLINE} />
    </>
  ),
  carrot: (
    <>
      <path d="M38 18c2-7 8-10 12-9-1 5-5 9-12 9z" fill="#7BD66A" {...OUTLINE} />
      <path d="M36 17c-2-6 0-11 3-13 2 4 1 9-3 13z" fill="#5FC25A" {...OUTLINE} />
      <path
        d="M40 20c-6-5-14-2-18 6L10 54c-1 2 1 4 3 3l27-17c7-5 6-15 0-20z"
        fill="#FF9A3D"
        {...OUTLINE}
      />
      <path
        d="M24 32l5 2M19 42l5 2M30 24l4 3"
        stroke="#D9701F"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  ),
  milk: (
    <>
      <path d="M20 22l4-10h16l4 10z" fill="#7CC7F5" {...OUTLINE} />
      <rect x="20" y="22" width="24" height="34" rx="3" fill="#fff" {...OUTLINE} />
      <path d="M20 34h24v12H20z" fill="#7CC7F5" />
      <circle cx="32" cy="40" r="4" fill="#fff" />
      <path d="M26 12h12" {...OUTLINE} strokeLinecap="round" />
    </>
  ),
  cookie: (
    <>
      <circle cx="32" cy="34" r="21" fill="#E8B36A" {...OUTLINE} />
      <circle cx="24" cy="28" r="3.2" fill="#6B3E26" />
      <circle cx="38" cy="25" r="2.6" fill="#6B3E26" />
      <circle cx="40" cy="39" r="3.4" fill="#6B3E26" />
      <circle cx="28" cy="43" r="2.8" fill="#6B3E26" />
      <circle cx="32" cy="34" r="1.8" fill="#6B3E26" />
      {shine('M16 30c1-6 5-10 10-12-3 3-6 7-7 12z')}
    </>
  ),
  fish: (
    <>
      <path d="M45 33l13-10v20z" fill="#FF8F66" {...OUTLINE} />
      <path
        d="M8 33c6-12 18-16 28-14 6 1 10 7 10 14s-4 13-10 14C26 49 14 45 8 33z"
        fill="#FFB08F"
        {...OUTLINE}
      />
      <path d="M26 22c2 7 2 15 0 22" fill="none" stroke="#E07A55" strokeWidth="2.4" />
      <circle cx="16" cy="30" r="2.6" fill="#3A2A2A" />
      {shine('M30 24c5 0 9 3 10 6-4-2-7-3-10-6z')}
    </>
  ),
  broccoli: (
    <>
      <path d="M27 38h10l2 18h-14z" fill="#B7E48F" {...OUTLINE} />
      <circle cx="22" cy="28" r="10" fill="#4CB85C" {...OUTLINE} />
      <circle cx="42" cy="28" r="10" fill="#4CB85C" {...OUTLINE} />
      <circle cx="32" cy="20" r="12" fill="#5ACB69" {...OUTLINE} />
      <circle cx="32" cy="33" r="9" fill="#4CB85C" />
      <circle cx="28" cy="18" r="2" fill="#8FE09A" />
      <circle cx="38" cy="24" r="2" fill="#8FE09A" />
    </>
  ),
  strawberry: (
    <>
      <path
        d="M32 56C18 46 12 34 16 25c3-6 10-7 16-4 6-3 13-2 16 4 4 9-2 21-16 31z"
        fill="#FF4F6D"
        {...OUTLINE}
      />
      <path d="M22 18l10 5 10-5-4 8-6-3-6 3z" fill="#5FC25A" {...OUTLINE} />
      {[
        [24, 32],
        [32, 30],
        [40, 32],
        [28, 40],
        [36, 40],
        [32, 48],
      ].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="1.3" ry="2" fill="#FFE07A" />
      ))}
    </>
  ),
  fries: (
    <>
      {[20, 26, 32, 38, 44].map((x, i) => (
        <rect
          key={x}
          x={x - 2.5}
          y={10 + (i % 2) * 5}
          width="5"
          height="26"
          rx="2"
          fill="#FFD84D"
          {...OUTLINE}
          strokeWidth={2}
          transform={`rotate(${(i - 2) * 6} ${x} 36)`}
        />
      ))}
      <path d="M14 28h36l-5 28H19z" fill="#FF5E62" {...OUTLINE} />
      <path
        d="M26 40c3 3 9 3 12 0"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </>
  ),
  burger: (
    <>
      <path d="M12 30c0-12 10-18 20-18s20 6 20 18z" fill="#F2A541" {...OUTLINE} />
      <path
        d="M11 33c4 3 8-2 11 1s7-2 10 1 7-2 10 1 7-2 11 0l-1 4H12z"
        fill="#7BD66A"
        {...OUTLINE}
      />
      <path d="M12 38h40l-3 7-6-3-5 4-4-4H13z" fill="#FFD84D" />
      <rect x="11" y="40" width="42" height="7" rx="3.5" fill="#8A4B2E" {...OUTLINE} />
      <path d="M12 48h40c0 5-4 8-8 8H20c-4 0-8-3-8-8z" fill="#F2A541" {...OUTLINE} />
      <circle cx="24" cy="21" r="1.4" fill="#FFF3D6" />
      <circle cx="34" cy="18" r="1.4" fill="#FFF3D6" />
      <circle cx="40" cy="24" r="1.4" fill="#FFF3D6" />
    </>
  ),
  ice_cream: (
    <>
      <path d="M22 34h20L32 60z" fill="#F2B866" {...OUTLINE} />
      <path d="M25 40l12 6M27 48l8 4M39 40l-12 8" stroke="#D99545" strokeWidth="2" />
      <path d="M18 32c-4-10 4-20 14-20s18 10 14 20c-2 3-26 3-28 0z" fill="#FF9EC4" {...OUTLINE} />
      <path d="M20 32c3 3 6-1 9 2s6-1 9 2 6-1 8-4" fill="none" {...OUTLINE} />
      <circle cx="33" cy="10" r="4.5" fill="#FF4F6D" {...OUTLINE} />
      {shine('M23 22c1-4 4-6 7-7-2 2-4 4-5 8z')}
    </>
  ),
  chicken: (
    <>
      <path d="M14 50l8-8" stroke="#F3EDE4" strokeWidth="7" strokeLinecap="round" />
      <circle cx="11" cy="49" r="4" fill="#F3EDE4" {...OUTLINE} />
      <circle cx="15" cy="53" r="4" fill="#F3EDE4" {...OUTLINE} />
      <path
        d="M20 42c-4-12 4-28 18-30 12-1 18 8 15 18-3 11-18 17-33 12z"
        fill="#C8783E"
        {...OUTLINE}
      />
      {shine('M36 17c6 0 10 3 11 7-4-3-7-4-11-7z')}
    </>
  ),
  pizza: (
    <>
      <path d="M10 18c14-6 30-6 44 0L32 58z" fill="#FFD36B" {...OUTLINE} />
      <path d="M10 18c14-6 30-6 44 0l-2 5c-13-5-27-5-40 0z" fill="#E8A24E" {...OUTLINE} />
      <circle cx="26" cy="29" r="4" fill="#E0533D" />
      <circle cx="38" cy="31" r="3.6" fill="#E0533D" />
      <circle cx="32" cy="42" r="3.4" fill="#E0533D" />
      <path d="M22 36h3M40 24h3" stroke="#7BD66A" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  sushi: (
    <>
      <rect x="12" y="26" width="40" height="24" rx="10" fill="#FFFBF2" {...OUTLINE} />
      <path d="M12 30c8-10 32-10 40 0v6c-8-8-32-8-40 0z" fill="#FF9466" {...OUTLINE} />
      <path d="M18 24c6-2 22-2 28 0" stroke="#fff" strokeWidth="2" opacity="0.7" fill="none" />
      <rect x="28" y="25" width="8" height="25" fill="#2F4A3A" />
      <path d="M17 44h2M44 42h2M22 47h2" stroke="#E9E1D0" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  cake: (
    <>
      <rect
        x="31"
        y="6"
        width="3"
        height="10"
        rx="1.5"
        fill="#7CC7F5"
        {...OUTLINE}
        strokeWidth={1.6}
      />
      <path d="M32.5 2c2 2 2 4 0 5-2-1-2-3 0-5z" fill="#FFC94D" />
      <rect x="12" y="22" width="41" height="32" rx="6" fill="#FFF1E2" {...OUTLINE} />
      <path d="M12 34h41v8H12z" fill="#FF9EC4" />
      <path
        d="M12 28c0-4 3-6 6-6h29c3 0 6 2 6 6 0 4-4 4-5 1-1 4-5 4-6 0-1 4-5 4-6 0-1 4-5 4-6 0-1 4-5 4-6 0-1 3-5 3-6-1-1 3-5 3-6 0z"
        fill="#FF6FA8"
        {...OUTLINE}
      />
      <circle cx="32.5" cy="20" r="4" fill="#FF4F6D" {...OUTLINE} />
    </>
  ),
};

const PLATE = (
  <>
    <ellipse cx="32" cy="40" rx="24" ry="10" fill="#fff" {...OUTLINE} />
    <ellipse cx="32" cy="38" rx="14" ry="5" fill="#F3EDE4" />
  </>
);

export function FoodArt({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {ART[id] ?? PLATE}
    </svg>
  );
}
