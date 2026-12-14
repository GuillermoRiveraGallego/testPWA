import { useEffect, useState } from 'react';
import { petPose } from '../character/petPose';
import { dirtFromHygiene } from '../game/pet/petMath';
import { usePetNeeds } from '../game/pet/usePet';

/** A partir de esta suciedad (0–1) se ven ondas de olor y una mosca alrededor de la cabeza. */
const STINK_FROM = 0.6;

/** Olor (ondas verdes) y una mosca cuando la mascota está muy sucia. Solo CSS y SVG. */
export function DirtFx() {
  const needs = usePetNeeds();
  const dirty = needs ? dirtFromHygiene(needs.hygiene) >= STINK_FROM : false;
  const [head, setHead] = useState<{ x: number; y: number; r: number } | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const update = () => {
      if (petPose.ready) setHead({ x: petPose.head.x, y: petPose.head.y, r: petPose.rx });
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [dirty]);

  if (!dirty || !head) return null;
  return (
    <div
      aria-hidden="true"
      data-stink
      className="pointer-events-none fixed z-[15] motion-reduce:hidden"
      style={{
        left: head.x,
        top: head.y,
        width: head.r * 2.4,
        height: head.r * 1.4,
        transform: 'translate(-50%, -35%)',
      }}
    >
      <svg viewBox="0 0 240 140" className="size-full overflow-visible">
        {[
          { d: 'M30 120c-12-14 12-24 0-38s12-24 0-38', delay: '0s' },
          { d: 'M210 120c-12-14 12-24 0-38s12-24 0-38', delay: '0.9s' },
          { d: 'M48 70c-10-12 10-20 0-32', delay: '1.6s' },
        ].map((wave) => (
          <path
            key={wave.d}
            d={wave.d}
            fill="none"
            stroke="#9BC46A"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.85"
            className="animate-steam [transform-box:fill-box]"
            style={{ animationDelay: wave.delay }}
          />
        ))}
        <g className="pet-fly">
          <ellipse cx="0" cy="-5" rx="5" ry="7" fill="#fff" opacity="0.8" transform="rotate(-30)" />
          <ellipse
            cx="6"
            cy="-5"
            rx="5"
            ry="7"
            fill="#fff"
            opacity="0.8"
            transform="rotate(30 6 0)"
          />
          <circle cx="3" cy="2" r="5" fill="#3A3A44" />
        </g>
      </svg>
    </div>
  );
}
