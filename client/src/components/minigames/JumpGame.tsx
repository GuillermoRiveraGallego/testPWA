import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../audio/sfx';
import { useLatest, type MinigameProps } from './engine';
import { MiniPet } from './MiniPet';

/**
 * Saltos: la mascota corre y hay que saltar los obstáculos (tocar la pantalla, espacio o flecha
 * arriba; mantener pulsado salta más alto). Cada vez va más rápido.
 * Puntos: 10 por segundo corriendo y +20 por estrella.
 */
const STAR_POINTS = 20;
const STAR_CHANCE = 0.2;

const OBSTACLES = [
  {
    kind: 'crate',
    w: 0.075,
    h: 0.075,
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%" preserveAspectRatio="none"><rect x="1.5" y="1.5" width="37" height="37" rx="5" fill="#F2B866" stroke="#B9783A" stroke-width="3"/><path d="M4 4l32 32M36 4 4 36" stroke="#B9783A" stroke-width="3"/></svg>',
  },
  {
    kind: 'tower',
    w: 0.075,
    h: 0.14,
    svg: '<svg viewBox="0 0 40 76" width="100%" height="100%" preserveAspectRatio="none"><rect x="1.5" y="1.5" width="37" height="35" rx="5" fill="#F2B866" stroke="#B9783A" stroke-width="3"/><rect x="1.5" y="39.5" width="37" height="35" rx="5" fill="#E9A955" stroke="#B9783A" stroke-width="3"/><path d="M8 19h24M8 57h24" stroke="#B9783A" stroke-width="3" stroke-linecap="round"/></svg>',
  },
  {
    kind: 'pot',
    w: 0.07,
    h: 0.11,
    svg: '<svg viewBox="0 0 40 62" width="100%" height="100%" preserveAspectRatio="none"><ellipse cx="13" cy="14" rx="8" ry="13" fill="#6FCB98" transform="rotate(-20 13 14)"/><ellipse cx="27" cy="13" rx="8" ry="13" fill="#8FD3A8" transform="rotate(18 27 13)"/><path d="M5 30h30l-4 30H9z" fill="#FF8F66" stroke="#D9643B" stroke-width="3" stroke-linejoin="round"/><rect x="3" y="27" width="34" height="8" rx="4" fill="#FF9E7A" stroke="#D9643B" stroke-width="3"/></svg>',
  },
  {
    kind: 'fence',
    w: 0.14,
    h: 0.055,
    svg: '<svg viewBox="0 0 76 30" width="100%" height="100%" preserveAspectRatio="none"><rect x="2" y="9" width="72" height="7" rx="3" fill="#FFF3E2" stroke="#C99A6B" stroke-width="2.5"/><rect x="2" y="20" width="72" height="7" rx="3" fill="#FFF3E2" stroke="#C99A6B" stroke-width="2.5"/><path d="M10 28V4l4-3 4 3v24M36 28V4l4-3 4 3v24M62 28V4l4-3 4 3v24" fill="#FFFBF5" stroke="#C99A6B" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  },
];
const STAR_SVG =
  '<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M32 4l8.2 17.3 18.8 2.2-13.9 12.9 3.8 18.6L32 45.6 15.1 55l3.8-18.6L5 23.5l18.8-2.2z" fill="#FFD84D" stroke="#E0A400" stroke-width="3" stroke-linejoin="round"/></svg>';

interface Thing {
  el: HTMLDivElement;
  star: boolean;
  x: number;
  /** Altura de la base sobre el suelo (px). */
  bottom: number;
  w: number;
  h: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function JumpGame({ onScore, onGameOver }: MinigameProps) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const petRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const groundRef = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const callbacks = useLatest({ onScore, onGameOver });

  useEffect(() => {
    const field = fieldRef.current;
    const pet = petRef.current;
    const sky = skyRef.current;
    const ground = groundRef.current;
    if (!field || !pet || !sky || !ground) return;

    let W = field.clientWidth;
    let H = field.clientHeight;
    const resize = new ResizeObserver(() => {
      W = field.clientWidth;
      H = field.clientHeight;
    });
    resize.observe(field);

    const things: Thing[] = [];
    let elapsed = 0;
    let distance = 0;
    let points = 0;
    let bonus = 0;
    let shown = 0;
    let y = 0;
    let vy = 0;
    let holding = false;
    let holdTime = 0;
    let nextIn = 1.2;
    let running = true;
    let frame = 0;
    let last = performance.now();

    const groundY = () => H * 0.82;
    const petSize = () => Math.min(92, Math.max(54, H * 0.13));

    const jump = () => {
      if (!running) return;
      holding = true;
      if (y <= 0.5) {
        vy = H * 1.5;
        holdTime = 0;
        sfx.play('jump');
      }
    };
    const release = () => {
      holding = false;
    };

    const add = (star: boolean, x: number, bottom: number, w: number, h: number, svg: string) => {
      const el = document.createElement('div');
      el.className = 'absolute top-0 left-0 will-change-transform';
      el.dataset.kind = star ? 'star' : 'obstacle';
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.innerHTML = svg;
      field.appendChild(el);
      things.push({ el, star, x, bottom, w, h });
    };

    const step = (dt: number) => {
      elapsed += dt;
      const speed = Math.min(H * 1.15, H * 0.42 + elapsed * H * 0.012);
      distance += speed * dt;

      // Física del salto (mantener pulsado = más alto).
      const gravity = H * 4.2 * (holding && vy > 0 && holdTime < 0.22 ? 0.45 : 1);
      if (y > 0 || vy > 0) {
        holdTime += dt;
        vy -= gravity * dt;
        y = Math.max(0, y + vy * dt);
        if (y === 0) vy = 0;
      }

      // Obstáculos y estrellas.
      nextIn -= dt;
      if (nextIn <= 0) {
        const type = OBSTACLES[Math.floor(Math.random() * OBSTACLES.length)];
        add(false, W + 20, 0, type.w * H, type.h * H, type.svg);
        const gap = rand(0.95, 1.7);
        nextIn = gap + (W * 0.1) / speed;
        if (Math.random() < STAR_CHANCE) {
          const size = H * 0.07;
          add(true, W + 20 + speed * gap * 0.5, H * rand(0.17, 0.3), size, size, STAR_SVG);
        }
      }

      const size = petSize();
      const petX = W * 0.16;
      const base = groundY();
      const box = {
        left: petX + size * 0.18,
        right: petX + size * 0.82,
        bottom: y + 2,
        top: y + size * 0.78,
      };
      for (let i = things.length - 1; i >= 0; i--) {
        const thing = things[i];
        thing.x -= speed * dt;
        thing.el.style.transform = `translate3d(${thing.x}px, ${base - thing.bottom - thing.h}px, 0)`;
        const overlap =
          thing.x < box.right &&
          thing.x + thing.w > box.left &&
          thing.bottom < box.top &&
          thing.bottom + thing.h * (thing.star ? 1 : 0.9) > box.bottom;
        if (overlap && thing.star) {
          bonus += STAR_POINTS;
          sfx.play('coin');
          thing.el.remove();
          things.splice(i, 1);
        } else if (overlap) {
          running = false;
          setCrashed(true);
          sfx.play('fail');
        } else if (thing.x + thing.w < -20) {
          thing.el.remove();
          things.splice(i, 1);
        }
      }

      pet.style.width = `${size}px`;
      const tilt = y > 0 ? Math.max(-14, Math.min(14, -vy / (H * 0.12))) : 0;
      const bob = y > 0 ? 0 : Math.abs(Math.sin(elapsed * 14)) * size * 0.05;
      pet.style.transform = `translate3d(${petX}px, ${base - size * 0.95 - y - bob}px, 0) rotate(${tilt}deg)`;
      sky.style.backgroundPositionX = `${-distance * 0.15}px`;
      ground.style.backgroundPositionX = `${-distance}px`;

      points = Math.floor(elapsed * 10) + bonus;
      if (points !== shown) {
        shown = points;
        setScore(points);
        callbacks.current.onScore(points);
      }
      if (!running) window.setTimeout(() => callbacks.current.onGameOver(points), 700);
    };

    const tick = (now: number) => {
      if (!running) return;
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (document.visibilityState === 'visible') step(dt);
    };
    frame = requestAnimationFrame(tick);

    const keyDown = (event: KeyboardEvent) => {
      if ([' ', 'ArrowUp', 'w'].includes(event.key)) {
        event.preventDefault();
        if (!event.repeat) jump();
      }
    };
    const keyUp = (event: KeyboardEvent) => {
      if ([' ', 'ArrowUp', 'w'].includes(event.key)) release();
    };
    field.addEventListener('pointerdown', jump);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      field.removeEventListener('pointerdown', jump);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      for (const thing of things) thing.el.remove();
    };
  }, [callbacks]);

  return (
    <div className="flex h-full flex-col">
      <div className="font-rounded flex items-center justify-between px-4 pt-1 pb-2 text-sm font-black text-stone-600">
        <span className="truncate">Toca para saltar (mantén: más alto)</span>
        <span data-jump-score className="shrink-0 pl-2 tabular-nums">
          {score} puntos
        </span>
      </div>
      <div
        ref={fieldRef}
        data-jump-field
        className="relative mx-3 mb-4 flex-1 cursor-pointer touch-none overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#BFE7FF_0%,#E8F6FF_60%,#FFF6E8_100%)] select-none"
      >
        <div
          ref={skyRef}
          className="pointer-events-none absolute inset-x-0 top-[8%] h-[40%] opacity-90"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 60px 22px at 80px 40px, #fff 98%, transparent), radial-gradient(ellipse 44px 16px at 250px 90px, #fff 98%, transparent), radial-gradient(ellipse 70px 24px at 420px 30px, #fff 98%, transparent)',
            backgroundSize: '520px 100%',
            backgroundRepeat: 'repeat-x',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-[62%] h-[22%] bg-[radial-gradient(ellipse_at_20%_100%,#B8E6A0_40%,transparent_41%),radial-gradient(ellipse_at_75%_100%,#A6DD8C_45%,transparent_46%)]" />
        <div
          ref={groundRef}
          className="pointer-events-none absolute inset-x-0 top-[82%] bottom-0 border-t-4 border-[#7CC45E]"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg,#9BDB7A 0 30px,#8ACF68 30px 60px)',
          }}
        />
        <div
          ref={petRef}
          className="absolute top-0 left-0 will-change-transform"
          style={{ width: 70 }}
        >
          <MiniPet className="w-full" mood={crashed ? 'hurt' : 'happy'} />
        </div>
      </div>
    </div>
  );
}
