import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { petPose } from '../../character/petPose';
import { ItemArt } from '../../game/items/ItemArt';
import { useCatalog } from '../../game/pet/usePet';
import { burst, confetti, star } from '../../ui/particles';
import { setParticleLayer } from '../../ui/particles';
import { toastStore } from '../../ui/toasts';
import { CoinIcon, StarIcon } from '../icons/GameIcons';
import { GameButton } from './GameButton';

/** Capa fija para las partículas (migas, burbujas, confeti…). */
export function ParticleLayer() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setParticleLayer(ref.current);
    return () => setParticleLayer(null);
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[78] overflow-hidden"
    />
  );
}

const TOAST_TONES = {
  info: 'bg-stone-800/90 text-white',
  success: 'bg-emerald-500 text-white',
  warning: 'bg-amber-400 text-amber-950',
};

/** Avisos breves en la parte alta. */
export function ToastLayer() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getToasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+128px)] z-[80] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-in font-rounded max-w-sm rounded-2xl px-4 py-2.5 text-center text-sm font-bold shadow-[0_4px_0_rgba(0,0,0,0.12),0_12px_24px_-12px_rgba(0,0,0,0.4)] ${TOAST_TONES[toast.tone]}`}
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
}

/** Bocadillo de texto sobre la cabeza de la mascota («¡Estoy llena!», «Zzz…»). */
export function SpeechBubble() {
  const [bubble, setBubble] = useState<{ key: number; text: string; x: number; y: number } | null>(
    null,
  );

  useEffect(() => {
    let timer = 0;
    const unsubscribe = petEvents.subscribe((event) => {
      if (event.type !== 'say' || !petPose.ready) return;
      window.clearTimeout(timer);
      setBubble({ key: performance.now(), text: event.text, x: petPose.head.x, y: petPose.head.y });
      timer = window.setTimeout(() => setBubble(null), 1900);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  if (!bubble) return null;
  return (
    <div
      key={bubble.key}
      aria-live="polite"
      className="bubble-in font-rounded pointer-events-none fixed z-[65] rounded-2xl bg-white px-3.5 py-2 text-[15px] font-black whitespace-nowrap text-stone-700 shadow-[0_4px_0_rgba(120,96,140,0.18),0_10px_20px_-8px_rgba(70,50,90,0.4)]"
      style={{ left: bubble.x, top: bubble.y - 6, transform: 'translate(-50%, -100%)' }}
    >
      {bubble.text}
      <span className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white" />
    </div>
  );
}

/** Celebración al subir de nivel: confeti, monedas ganadas y artículos desbloqueados. */
export function LevelUpCelebration() {
  const [shown, setShown] = useState<{ level: number; coins: number } | null>(null);
  const { items } = useCatalog();

  useEffect(
    () =>
      petEvents.subscribe((event) => {
        if (event.type !== 'level-up') return;
        setShown({ level: event.level, coins: event.coins });
        sfx.play('level');
        const x = window.innerWidth / 2;
        const y = window.innerHeight * 0.38;
        burst(x, y, {
          html: confetti,
          count: 36,
          size: 14,
          spread: 300,
          distance: [80, 220],
          duration: [1200, 1900],
          gravity: 160,
          className: 'fx-fall',
        });
        burst(x, y, {
          html: star('#FFC94D'),
          count: 10,
          size: 22,
          spread: 360,
          distance: [60, 140],
        });
      }),
    [],
  );

  if (!shown) return null;
  const unlocked = items.filter((item) => item.minLevel === shown.level);

  return (
    <div className="fixed inset-0 z-[76] grid place-items-center bg-[rgba(60,40,70,0.35)] p-6">
      <div
        role="alertdialog"
        aria-labelledby="level-up-title"
        className="animate-pop-in w-full max-w-xs rounded-[32px] bg-white p-6 text-center shadow-[0_8px_0_rgba(120,96,140,0.2),0_30px_60px_-20px_rgba(70,45,80,0.6)] motion-reduce:animate-none"
      >
        <div className="relative mx-auto -mt-16 grid size-24 place-items-center drop-shadow-[0_5px_0_rgba(200,130,0,0.45)]">
          <StarIcon className="absolute inset-0 size-24 text-amber-300" />
          <span className="font-rounded relative mt-2 text-3xl font-black text-amber-900">
            {shown.level}
          </span>
        </div>
        <h2 id="level-up-title" className="font-rounded mt-2 text-2xl font-black text-stone-800">
          ¡Nivel {shown.level}!
        </h2>
        {shown.coins > 0 && (
          <p className="font-rounded mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-base font-black text-amber-700">
            <CoinIcon className="size-6 text-amber-400" />+{shown.coins} monedas
          </p>
        )}
        {unlocked.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold tracking-wide text-stone-400 uppercase">
              Nuevo en la tienda
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {unlocked.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="grid size-14 place-items-center rounded-2xl bg-stone-50"
                  title={item.name}
                >
                  <ItemArt item={item} className="size-11" />
                </div>
              ))}
            </div>
          </div>
        )}
        <GameButton tone="green" size="lg" className="mt-5 w-full" onClick={() => setShown(null)}>
          ¡Genial!
        </GameButton>
      </div>
    </div>
  );
}
