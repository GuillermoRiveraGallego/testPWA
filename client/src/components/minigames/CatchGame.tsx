import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../audio/sfx';
import { FoodArt } from '../../game/items/foodArt';
import { FOOD_IDS } from '../../game/items/itemIds';
import { useLatest, type MinigameProps } from './engine';
import { Lives, MiniPet } from './MiniPet';

/**
 * Atrapa la comida: la mascota se mueve abajo (dedo, ratón o flechas) y atrapa lo que cae.
 * Comida: +1 (las chucherías +2) · estrella dorada: +5 · bomba: pierde una vida (hay 3).
 * Con el tiempo cae todo más rápido, más a menudo y con más bombas.
 */
const LIVES = 3;
const JUNK = new Set(['burger', 'pizza', 'cake', 'ice_cream', 'fries', 'cookie']);
const MAX_ITEMS = 16;

const BOMB_SVG =
  '<svg viewBox="0 0 64 64" width="100%" height="100%"><circle cx="30" cy="38" r="20" fill="#3A3442"/><circle cx="23" cy="31" r="5" fill="#fff" opacity=".35"/><rect x="26" y="12" width="10" height="9" rx="2" fill="#6B6478"/><path d="M36 14c6-6 12-4 14-10" fill="none" stroke="#B48A5A" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="5" r="5" fill="#FFC94D"/><circle cx="50" cy="5" r="2.5" fill="#FF6B3D"/></svg>';
const STAR_SVG =
  '<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M32 4l8.2 17.3 18.8 2.2-13.9 12.9 3.8 18.6L32 45.6 15.1 55l3.8-18.6L5 23.5l18.8-2.2z" fill="#FFD84D" stroke="#E0A400" stroke-width="3" stroke-linejoin="round"/><circle cx="25" cy="24" r="4" fill="#fff" opacity=".6"/></svg>';

type Kind = 'food' | 'junk' | 'star' | 'bomb';

interface Item {
  el: HTMLDivElement;
  kind: Kind;
  x: number;
  y: number;
  vy: number;
  rotation: number;
  spin: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function CatchGame({ onScore, onGameOver }: MinigameProps) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const spritesRef = useRef<HTMLDivElement>(null);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [hurt, setHurt] = useState(false);
  const callbacks = useLatest({ onScore, onGameOver });

  useEffect(() => {
    const field = fieldRef.current;
    const player = playerRef.current;
    const sprites = spritesRef.current;
    if (!field || !player || !sprites) return;

    const art = new Map<string, string>();
    sprites.querySelectorAll<HTMLElement>('[data-sprite]').forEach((el) => {
      art.set(el.dataset.sprite ?? '', el.innerHTML);
    });
    const foods = FOOD_IDS.filter((id) => !JUNK.has(id));
    const junk = FOOD_IDS.filter((id) => JUNK.has(id));

    let width = field.clientWidth;
    let height = field.clientHeight;
    const resize = new ResizeObserver(() => {
      width = field.clientWidth;
      height = field.clientHeight;
    });
    resize.observe(field);

    const items: Item[] = [];
    let elapsed = 0;
    let spawnIn = 0.6;
    let x = width / 2;
    let target = x;
    let keys = 0;
    let points = 0;
    let lifeCount = LIVES;
    let running = true;
    let frame = 0;
    let last = performance.now();

    const playerSize = () => Math.min(110, Math.max(70, width * 0.22));
    const itemSize = () => Math.min(56, Math.max(38, width * 0.11));

    const spawn = () => {
      if (items.length >= MAX_ITEMS) return;
      const bombChance = Math.min(0.34, 0.1 + elapsed * 0.004);
      const roll = Math.random();
      const kind: Kind =
        roll < bombChance
          ? 'bomb'
          : roll < bombChance + 0.05
            ? 'star'
            : Math.random() < 0.35
              ? 'junk'
              : 'food';
      const el = document.createElement('div');
      el.className =
        'absolute top-0 left-0 drop-shadow-[0_4px_3px_rgba(60,40,70,0.2)] will-change-transform';
      const size = itemSize();
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.dataset.kind = kind;
      if (kind === 'bomb') el.innerHTML = BOMB_SVG;
      else if (kind === 'star') el.innerHTML = STAR_SVG;
      else {
        const pool = kind === 'junk' ? junk : foods;
        el.innerHTML = art.get(pool[Math.floor(Math.random() * pool.length)]) ?? '';
      }
      field.appendChild(el);
      const speed = Math.min(560, 170 + elapsed * 6) * (height / 640);
      items.push({
        el,
        kind,
        x: rand(size / 2, width - size / 2),
        y: -size,
        vy: speed * rand(0.85, 1.15),
        rotation: rand(-30, 30),
        spin: rand(-90, 90),
      });
    };

    const remove = (index: number) => {
      items[index].el.remove();
      items.splice(index, 1);
    };

    const step = (dt: number) => {
      elapsed += dt;
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawn();
        spawnIn = Math.max(0.32, 0.95 - elapsed * 0.012) * rand(0.75, 1.25);
      }

      // Movimiento de la mascota: hacia el dedo o con las flechas.
      const size = playerSize();
      if (keys !== 0) target = x + keys * 560 * dt;
      target = Math.min(width - size / 2, Math.max(size / 2, target));
      x += (target - x) * Math.min(1, dt * 14);
      const playerTop = height - size * 0.95;
      player.style.width = `${size}px`;
      player.style.transform = `translate3d(${x - size / 2}px, ${playerTop}px, 0)`;

      const half = itemSize() / 2;
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        item.y += item.vy * dt;
        item.rotation += item.spin * dt;
        item.el.style.transform = `translate3d(${item.x - half}px, ${item.y - half}px, 0) rotate(${item.rotation}deg)`;
        const caught =
          item.y + half >= playerTop + size * 0.2 &&
          item.y - half <= playerTop + size * 0.6 &&
          Math.abs(item.x - x) < size * 0.5;
        if (caught) {
          if (item.kind === 'bomb') {
            lifeCount -= 1;
            setLives(lifeCount);
            setHurt(true);
            window.setTimeout(() => setHurt(false), 450);
            sfx.play('fail');
            field.classList.remove('wiggle');
            void field.offsetWidth;
            field.classList.add('wiggle');
          } else {
            points += item.kind === 'star' ? 5 : item.kind === 'junk' ? 2 : 1;
            setScore(points);
            callbacks.current.onScore(points);
            sfx.play(item.kind === 'star' ? 'coin' : 'catch');
          }
          remove(i);
        } else if (item.y - half > height) {
          remove(i);
        }
      }

      if (lifeCount <= 0) {
        running = false;
        callbacks.current.onGameOver(points);
      }
    };

    const tick = (now: number) => {
      if (!running) return;
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (document.visibilityState === 'visible') step(dt);
    };
    frame = requestAnimationFrame(tick);

    const point = (event: PointerEvent) => {
      target = event.clientX - field.getBoundingClientRect().left;
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'a') keys = -1;
      if (event.key === 'ArrowRight' || event.key === 'd') keys = 1;
    };
    const keyUp = (event: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) keys = 0;
    };
    field.addEventListener('pointerdown', point);
    field.addEventListener('pointermove', point);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      field.removeEventListener('pointerdown', point);
      field.removeEventListener('pointermove', point);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      for (const item of items) item.el.remove();
    };
  }, [callbacks]);

  return (
    <div className="flex h-full flex-col">
      <div className="font-rounded flex items-center justify-between px-4 pt-1 pb-2 text-sm font-black text-stone-600">
        <Lives lives={lives} max={LIVES} />
        <span data-catch-score className="tabular-nums">
          {score} puntos
        </span>
      </div>
      <div
        ref={fieldRef}
        data-catch-field
        className="relative mx-3 mb-4 flex-1 touch-none overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#CFEFFF_0%,#FFF3E0_70%,#FFE1C7_100%)] shadow-[inset_0_-12px_0_rgba(255,180,130,0.35)] select-none"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[16%] bg-[repeating-linear-gradient(90deg,#9BDB7A_0_22px,#8ACF68_22px_44px)]" />
        <div
          ref={playerRef}
          className="absolute top-0 left-0 will-change-transform"
          style={{ width: 90 }}
        >
          <MiniPet className="w-full" mood={hurt ? 'hurt' : 'happy'} />
        </div>
      </div>
      <div ref={spritesRef} hidden>
        {FOOD_IDS.map((id) => (
          <span key={id} data-sprite={id}>
            <FoodArt id={id} className="size-full" />
          </span>
        ))}
      </div>
    </div>
  );
}
