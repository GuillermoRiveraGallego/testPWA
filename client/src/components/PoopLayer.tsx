import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { petPose } from '../character/petPose';
import { forgetCleaned, visiblePoops } from '../game/pet/poops';
import { usePetNeeds, usePetState } from '../game/pet/usePet';
import { useGameAction } from '../game/useGameAction';
import { burst } from '../ui/particles';

/**
 * Sitio de cada caca en el suelo, respecto a la mascota en pantalla: `x` en semianchos desde el
 * centro, `y` en semialtos (1 = los pies) y su tamaño relativo.
 */
const SPOTS = [
  { x: 1.32, y: 0.98, size: 1 },
  { x: -1.34, y: 1, size: 0.9 },
  { x: 0.92, y: 1.14, size: 0.82 },
] as const;

/** Tiempo de la animación al recogerla (ms). */
const POOF_MS = 420;

interface PetBox {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/**
 * Cacas en el suelo cuando la mascota está sucia (ver `game/pet/poops.ts`). Al tocar una se
 * recoge y el servidor la paga (`collect_poop`, con el «+N» de monedas de siempre); con el baño
 * desaparecen solas. Solo SVG y CSS, sin tocar la escena 3D.
 */
export function PoopLayer() {
  const hygiene = usePetNeeds()?.hygiene;
  const poops = usePetState().snapshot?.poops;
  const act = useGameAction();
  // Recogidas pendientes de la respuesta del servidor (se ocultan ya).
  const [picking, setPicking] = useState<number[]>([]);
  const [poofing, setPoofing] = useState<number[]>([]);
  const [pet, setPet] = useState<PetBox | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const thresholds = poops?.thresholds ?? [];
  // Sin necesidades todavía (cargando) no se dibuja nada.
  const visible =
    hygiene === undefined
      ? []
      : visiblePoops(
          hygiene,
          [...forgetCleaned(poops?.collected ?? [], hygiene, thresholds), ...picking],
          thresholds,
        ).filter((index) => index < SPOTS.length);
  const shown = [...visible, ...poofing.filter((index) => !visible.includes(index))];
  const visibleKey = visible.join();
  const active = shown.length > 0;

  // «Plop» cuando sale una caca nueva con la app abierta (no al entrar).
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = visibleKey;
    if (before === null || !visibleKey) return;
    const old = before ? before.split(',') : [];
    if (visibleKey.split(',').some((index) => !old.includes(index))) sfx.play('plop');
  }, [visibleKey]);

  // Sigue a la mascota en pantalla (cambia con el tamaño de la ventana y la figura).
  useEffect(() => {
    if (!active) return;
    const update = () => {
      if (!petPose.ready) return;
      setPet((current) => {
        const next = { x: petPose.center.x, y: petPose.center.y, rx: petPose.rx, ry: petPose.ry };
        const same =
          current &&
          Math.abs(current.x - next.x) < 1 &&
          Math.abs(current.y - next.y) < 1 &&
          Math.abs(current.rx - next.rx) < 1 &&
          Math.abs(current.ry - next.ry) < 1;
        return same ? current : next;
      });
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!active || !pet) return null;

  const pickUp = (index: number, x: number, y: number) => {
    if (picking.includes(index)) return;
    sfx.play('sparkle');
    burst(x, y, { html: '✨', count: 6, size: 14, distance: [20, 46], duration: [450, 750] });
    setPicking((current) => [...current, index]);
    setPoofing((current) => [...current, index]);
    window.setTimeout(
      () => setPoofing((current) => current.filter((item) => item !== index)),
      POOF_MS,
    );
    // Una petición detrás de otra: el almacén no deja dos acciones iguales a la vez.
    queue.current = queue.current
      .then(async () => {
        try {
          const outcome = await act({ type: 'collect-poop', poop: index }, [
            'no_poop',
            'already_collected',
          ]);
          if (outcome.ok) sfx.play('coin');
        } finally {
          // Ya manda el servidor: recogida (no se ve) o, si no se pudo (sin conexión), vuelve.
          setPicking((current) => current.filter((item) => item !== index));
        }
      })
      .catch(() => undefined);
  };

  const margin = 8;
  return (
    <div className="pointer-events-none fixed inset-0 z-[15]">
      {shown.map((index) => {
        const spot = SPOTS[index];
        const size = Math.round(Math.max(44, pet.rx * 0.56) * spot.size);
        const x = Math.min(
          window.innerWidth - size / 2 - margin,
          Math.max(size / 2 + margin, pet.x + spot.x * pet.rx),
        );
        const y = pet.y + spot.y * pet.ry;
        const leaving = poofing.includes(index);
        return (
          <button
            key={index}
            type="button"
            aria-label="Recoger la caca"
            disabled={leaving}
            onClick={() => pickUp(index, x, y - size / 2)}
            className="pointer-events-auto absolute touch-manipulation"
            style={{
              left: x,
              top: y,
              width: size,
              height: size,
              transform: 'translate(-50%, -92%)',
            }}
          >
            <span
              className={`block size-full origin-bottom ${leaving ? 'animate-poop-poof' : 'animate-poop-drop'} motion-reduce:animate-none`}
            >
              <PoopArt />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Caca de dibujos animados, con su olorcillo. */
function PoopArt() {
  return (
    <svg viewBox="0 0 64 64" className="size-full overflow-visible" aria-hidden="true">
      <ellipse cx="32" cy="59" rx="25" ry="4" fill="rgba(60,40,30,0.22)" />
      <g stroke="#5B3519" strokeWidth="2.5" strokeLinejoin="round">
        <path
          d="M7 51c0-7 7-11 13-11h24c6 0 13 4 13 11 0 5-4 7-9 7H16c-5 0-9-2-9-7z"
          fill="#8A5527"
        />
        <path
          d="M14 39c0-6 6-9 11-9h14c5 0 11 3 11 9 0 4-3 5-7 5H21c-4 0-7-1-7-5z"
          fill="#9A6230"
        />
        <path d="M21 28c0-5 4-8 9-8h4c5 0 9 3 9 8 0 3-3 4-6 4H27c-4 0-6-1-6-4z" fill="#A86E38" />
        <path d="M30 20c-1-6 3-10 8-11-1 3 0 6 2 9" fill="#A86E38" />
      </g>
      <g fill="none" stroke="#D29B66" strokeWidth="2.5" strokeLinecap="round" opacity="0.85">
        <path d="M13 49c3-3 7-4 11-4" />
        <path d="M20 37c2-2 5-3 8-3" />
        <path d="M27 26c1-2 3-3 5-3" />
      </g>
      {[
        { d: 'M18 12c-4-4 4-6 0-10', delay: '0s' },
        { d: 'M48 14c-4-4 4-6 0-10', delay: '1.1s' },
      ].map((wave) => (
        <path
          key={wave.d}
          d={wave.d}
          fill="none"
          stroke="#9BC46A"
          strokeWidth="3"
          strokeLinecap="round"
          className="animate-steam [transform-box:fill-box] motion-reduce:hidden"
          style={{ animationDelay: wave.delay }}
        />
      ))}
    </svg>
  );
}
