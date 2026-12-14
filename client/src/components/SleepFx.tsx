import { useEffect } from 'react';
import { petPose } from '../character/petPose';
import { usePetVitals } from '../game/pet/usePet';
import type { RoomId } from '../game/rooms';
import { burst } from '../ui/particles';
import { BedroomIcon } from './icons/GameIcons';

/** Cada cuánto sale una «Z» mientras duerme. */
const ZZZ_EVERY_MS = 1400;

/**
 * Mientras duerme: «Zzz» que flotan desde la cabeza (en cualquier habitación).
 */
export function SleepFx() {
  const sleeping = usePetVitals()?.sleeping ?? false;

  useEffect(() => {
    if (!sleeping) return;
    let count = 0;
    const timer = window.setInterval(() => {
      if (!petPose.ready || document.visibilityState !== 'visible') return;
      const size = 16 + (count++ % 3) * 6;
      burst(petPose.head.x + petPose.rx * 0.35, petPose.head.y + petPose.ry * 0.2, {
        html: 'Z',
        count: 1,
        size,
        angle: -65,
        spread: 20,
        distance: [70, 110],
        duration: [2200, 2800],
        color: '#C9D2FF',
        spin: 14,
        className: 'font-rounded font-black [text-shadow:0_2px_0_rgba(60,70,160,0.45)]',
      });
    }, ZZZ_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [sleeping]);

  return null;
}

/** Fuera del dormitorio, aviso de que está durmiendo. */
export function SleepBadge({ room }: { room: RoomId }) {
  const sleeping = usePetVitals()?.sleeping ?? false;
  if (!sleeping || room === 'bedroom') return null;
  return (
    <p
      data-sleep-badge
      className="font-rounded flex items-center gap-1.5 rounded-full bg-[#4A5CC4] py-1 pr-3 pl-1.5 text-xs font-extrabold text-white shadow-[0_3px_0_#33408F]"
    >
      <BedroomIcon className="size-5" />
      Durmiendo
    </p>
  );
}
