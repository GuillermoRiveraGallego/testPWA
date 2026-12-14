import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { distanceToMouth, petPose } from '../../character/petPose';
import { FoodArt } from '../../game/items/foodArt';
import { FOOD_IDS } from '../../game/items/itemIds';
import { useCatalog, usePetState, usePetStore } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { burst, dot } from '../../ui/particles';
import { toastStore } from '../../ui/toasts';
import { actionMessage } from '../../game/actionMessages';
import { BasketIcon } from '../icons/GameIcons';
import { PantrySheet } from './PantrySheet';
import { WeightBadge } from './WeightBadge';

/** Soltar la comida a menos de esta distancia de la boca (en altos de mascota) la da de comer. */
const DROP_DISTANCE = 0.34;
/** Desde esta distancia la mascota empieza a abrir la boca. */
const NEAR_DISTANCE = 0.95;
/** Movimiento mínimo (px) para empezar a arrastrar. */
const DRAG_THRESHOLD = 8;

type FeedOutcome = 'eaten' | 'back';

interface ChipProps {
  id: string;
  name: string;
  count: number;
  onDragStart: (id: string, x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number, cancelled: boolean) => void;
  onTap: (id: string, element: HTMLElement) => void;
}

/** Alimento de la bandeja: se arrastra hacia arriba hasta la boca o se toca para dárselo. */
function FoodChip({ id, name, count, onDragStart, onDragMove, onDragEnd, onTap }: ChipProps) {
  const gesture = useRef<{ pointerId: number; x: number; y: number; active: boolean } | null>(null);
  const dragged = useRef(false);

  const handleDown = (event: PointerEvent<HTMLButtonElement>) => {
    gesture.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
  };
  const handleMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.active) {
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      const mouse = event.pointerType === 'mouse';
      const vertical = Math.abs(dy) > DRAG_THRESHOLD && Math.abs(dy) > Math.abs(dx);
      if (!vertical && !(mouse && Math.hypot(dx, dy) > DRAG_THRESHOLD)) return;
      current.active = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      onDragStart(id, event.clientX, event.clientY);
    }
    onDragMove(event.clientX, event.clientY);
  };
  const finish = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (current.active) onDragEnd(event.clientX, event.clientY, cancelled);
  };

  return (
    <li className="shrink-0">
      <button
        type="button"
        data-food={id}
        aria-label={`Dar ${name} (tienes ${count})`}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(event) => finish(event, false)}
        onPointerCancel={(event) => finish(event, true)}
        onClick={(event) => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onTap(id, event.currentTarget);
        }}
        className="relative grid size-[62px] cursor-grab touch-pan-x place-items-center rounded-[20px] bg-white shadow-[0_4px_0_rgba(120,96,140,0.14)] transition select-none active:scale-95 active:cursor-grabbing"
      >
        <FoodArt id={id} className="pointer-events-none size-11" />
        <span className="font-rounded absolute -top-1.5 -right-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-[#FF8F66] px-1 text-xs font-black text-white shadow-[0_2px_0_#D9643B] tabular-nums">
          {count}
        </span>
      </button>
    </li>
  );
}

/** Cocina: bandeja con la comida del jugador, despensa para comprar y peso de la mascota. */
export function KitchenPanel() {
  const store = usePetStore();
  const { snapshot } = usePetState();
  const { byId } = useCatalog();
  const act = useGameAction();
  const [pantryOpen, setPantryOpen] = useState(false);
  const closePantry = useCallback(() => setPantryOpen(false), []);
  const [ghostFood, setGhostFood] = useState<string | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const origin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const busy = useRef(false);

  const foods = useMemo(() => {
    const inventory = snapshot?.inventory ?? {};
    return Object.entries(inventory)
      .filter(([id, count]) => {
        if (count <= 0) return false;
        const item = byId.get(id);
        return item ? item.category === 'food' : FOOD_IDS.includes(id);
      })
      .map(([id, count]) => ({ id, count, item: byId.get(id) }))
      .sort((a, b) => (a.item?.sortOrder ?? 999) - (b.item?.sortOrder ?? 999));
  }, [snapshot?.inventory, byId]);

  const placeGhost = useCallback((x: number, y: number, scale = 1.25, opacity = 1) => {
    const ghost = ghostRef.current;
    if (!ghost) return;
    ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
    ghost.style.opacity = String(opacity);
  }, []);

  const animateGhost = useCallback(
    (x: number, y: number, scale: number, opacity: number, ms: number) =>
      new Promise<void>((resolve) => {
        const ghost = ghostRef.current;
        if (!ghost) return resolve();
        ghost.style.transition = `transform ${ms}ms cubic-bezier(0.3, 0.7, 0.4, 1), opacity ${ms}ms ease-out`;
        placeGhost(x, y, scale, opacity);
        window.setTimeout(() => {
          ghost.style.transition = '';
          resolve();
        }, ms);
      }),
    [placeGhost],
  );

  const refuse = useCallback((text: string) => {
    petEvents.emit({ type: 'refuse' });
    petEvents.emit({ type: 'say', text });
    sfx.play('refuse');
  }, []);

  /** Decide si come (según el último estado; el servidor lo vuelve a comprobar) y lo pide. */
  const feed = useCallback(
    async (itemId: string): Promise<FeedOutcome> => {
      const vitals = store.vitals();
      const rules = store.getState().snapshot?.rules;
      if (!store.isOnline()) {
        toastStore.show(actionMessage('offline') ?? '', 'warning');
        return 'back';
      }
      if (vitals?.sleeping) {
        petEvents.emit({ type: 'say', text: 'Zzz…' });
        return 'back';
      }
      if (vitals && rules && vitals.needs.hunger >= rules.feedFullThreshold) {
        refuse('¡Estoy llena!');
        return 'back';
      }
      petEvents.emit({ type: 'eat' });
      sfx.play('eat');
      burst(petPose.mouth.x, petPose.mouth.y + 6, {
        html: dot('#E8B36A'),
        count: 9,
        size: 7,
        angle: 90,
        spread: 150,
        distance: [14, 46],
        gravity: 24,
        duration: [500, 800],
      });
      const outcome = await act({ type: 'feed', itemId }, ['full']);
      if (!outcome.ok && outcome.reason === 'full') refuse('¡Estoy llena!');
      return 'eaten';
    },
    [store, act, refuse],
  );

  const startDrag = useCallback(
    (id: string, x: number, y: number) => {
      origin.current = { x, y };
      setGhostFood(id);
      placeGhost(x, y);
    },
    [placeGhost],
  );

  const moveDrag = useCallback(
    (x: number, y: number) => {
      placeGhost(x, y);
      const distance = distanceToMouth(x, y);
      const proximity = Math.max(0, 1 - distance / NEAR_DISTANCE);
      petEvents.emit({ type: 'food-near', proximity });
    },
    [placeGhost],
  );

  const endDrag = useCallback(
    async (x: number, y: number, cancelled: boolean) => {
      petEvents.emit({ type: 'food-near', proximity: null });
      const id = ghostFood;
      const nearMouth = !cancelled && distanceToMouth(x, y) <= DROP_DISTANCE;
      if (id && nearMouth && !busy.current) {
        busy.current = true;
        const outcome = await feed(id);
        if (outcome === 'eaten') {
          await animateGhost(petPose.mouth.x, petPose.mouth.y, 0.2, 0, 200);
        } else {
          await animateGhost(origin.current.x, origin.current.y, 1, 0, 320);
        }
        busy.current = false;
      } else {
        await animateGhost(origin.current.x, origin.current.y, 1, 0, 320);
      }
      setGhostFood(null);
    },
    [ghostFood, feed, animateGhost],
  );

  /** Tocar un alimento: vuela solo hasta la boca. */
  const tapFood = useCallback(
    async (id: string, element: HTMLElement) => {
      if (busy.current || !petPose.ready) return;
      busy.current = true;
      const rect = element.getBoundingClientRect();
      const start = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      origin.current = start;
      setGhostFood(id);
      placeGhost(start.x, start.y, 1, 1);
      petEvents.emit({ type: 'food-near', proximity: 1 });
      await animateGhost(petPose.mouth.x, petPose.mouth.y + 4, 1.1, 1, 420);
      petEvents.emit({ type: 'food-near', proximity: null });
      const outcome = await feed(id);
      if (outcome === 'eaten') await animateGhost(petPose.mouth.x, petPose.mouth.y, 0.2, 0, 200);
      else await animateGhost(start.x, start.y, 1, 0, 360);
      setGhostFood(null);
      busy.current = false;
    },
    [feed, placeGhost, animateGhost],
  );

  return (
    <>
      <div className="pointer-events-none absolute top-11 left-3 z-20">
        <WeightBadge />
      </div>

      <div className="absolute inset-x-2 bottom-1 z-20 flex items-center gap-2 rounded-[26px] bg-white/80 p-2 shadow-[0_4px_0_rgba(120,96,140,0.12)] backdrop-blur-sm">
        <button
          type="button"
          onClick={() => {
            sfx.play('tap');
            setPantryOpen(true);
          }}
          aria-label="Abrir la despensa para comprar comida"
          className="font-rounded flex h-[62px] w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[20px] bg-[linear-gradient(180deg,#FFB083,#FF8F66)] text-[10px] font-black text-white shadow-[0_4px_0_#D9643B] transition active:translate-y-[3px] active:shadow-[0_1px_0_#D9643B]"
        >
          <BasketIcon className="size-7" />
          Comprar
        </button>
        {foods.length === 0 ? (
          <p className="font-rounded flex-1 px-1 text-[13px] leading-tight font-extrabold text-stone-500">
            ¡No queda comida! Compra en la despensa.
          </p>
        ) : (
          <ul
            aria-label="Comida (arrástrala hasta su boca o tócala)"
            className="flex min-w-0 flex-1 touch-pan-x gap-2.5 overflow-x-auto overscroll-x-contain px-1 pt-2 pb-1 [scrollbar-width:none]"
          >
            {foods.map(({ id, count, item }) => (
              <FoodChip
                key={id}
                id={id}
                name={item?.name ?? 'comida'}
                count={count}
                onDragStart={startDrag}
                onDragMove={moveDrag}
                onDragEnd={(x, y, cancelled) => void endDrag(x, y, cancelled)}
                onTap={(foodId, element) => void tapFood(foodId, element)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Comida que sigue al dedo. */}
      <div
        ref={ghostRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-[66] size-16 drop-shadow-[0_8px_8px_rgba(70,45,80,0.25)]"
        style={{ visibility: ghostFood ? 'visible' : 'hidden' }}
      >
        {ghostFood && <FoodArt id={ghostFood} className="size-16" />}
      </div>

      {pantryOpen && <PantrySheet onClose={closePantry} />}
    </>
  );
}
