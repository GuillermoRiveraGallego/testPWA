import { memo, type CSSProperties } from 'react';
import {
  LOW_NEED_THRESHOLD,
  PLACEHOLDER_NEEDS,
  PLACEHOLDER_PROGRESS,
  type Need,
} from '../../game/placeholderStats';
import { AccountMenu } from '../AccountMenu';
import { CoinIcon, PlusIcon, StarIcon } from '../icons/GameIcons';

/** Tarjeta blanca «con volumen» del HUD. */
const CARD =
  'bg-white/90 shadow-[0_4px_0_rgba(120,96,140,0.16),0_12px_24px_-14px_rgba(70,50,90,0.45)]';

const numberFormat = new Intl.NumberFormat('es-ES');

function LevelBadge({ level, xp, max }: { level: number; xp: number; max: number }) {
  const progress = Math.min(1, Math.max(0, xp / max));
  return (
    <div
      className="flex min-w-0 flex-1 items-center"
      aria-label={`Nivel ${level}, ${xp} de ${max} puntos de experiencia`}
    >
      <div className="relative z-10 grid size-12 shrink-0 place-items-center drop-shadow-[0_3px_0_rgba(200,130,0,0.45)]">
        <StarIcon className="absolute inset-0 size-12 text-amber-300" />
        <span className="font-rounded relative mt-1 text-[15px] font-black text-amber-900">
          {level}
        </span>
      </div>
      <div
        className={`-ml-4 flex h-10 min-w-0 flex-1 flex-col justify-center rounded-full pr-3 pl-5 ${CARD}`}
      >
        <div className="font-rounded flex items-baseline justify-between gap-2 text-[11px] leading-none font-extrabold">
          <span className="truncate text-stone-700">Nivel {level}</span>
          <span className="shrink-0 text-stone-400">
            {xp}/{max}
          </span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-lime-100">
          <div
            className="h-full rounded-full bg-[linear-gradient(180deg,#B8F06A,#6BCB3D)] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function CoinCounter({ coins, onAdd }: { coins: number; onAdd: () => void }) {
  return (
    <div className={`flex h-10 shrink-0 items-center rounded-full pr-1 pl-1 ${CARD}`}>
      <CoinIcon className="size-8 text-amber-400 drop-shadow-[0_2px_0_rgba(200,130,0,0.45)]" />
      <span className="font-rounded px-1.5 text-[15px] font-black text-stone-700 tabular-nums">
        {numberFormat.format(coins)}
      </span>
      <button
        type="button"
        onClick={onAdd}
        aria-label="Conseguir monedas en la tienda"
        className="grid size-8 place-items-center rounded-full bg-[linear-gradient(180deg,#5FDCA6,#25B57B)] text-white shadow-[0_3px_0_#1C9D69] transition active:translate-y-0.5 active:shadow-[0_1px_0_#1C9D69]"
      >
        <PlusIcon className="size-4" />
      </button>
    </div>
  );
}

/** Indicador circular de una necesidad (anillo de progreso + icono). */
function NeedGauge({ need }: { need: Need }) {
  const { label, value, color, soft, Icon } = need;
  const low = value < LOW_NEED_THRESHOLD;
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const ringColor = low ? '#FF5A6A' : color;

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={`${value} %${low ? ', bajo' : ''}`}
      className="flex flex-col items-center gap-1"
    >
      <div
        className={`relative size-12 ${low ? 'animate-soft-pulse motion-reduce:animate-none' : ''}`}
      >
        <svg
          viewBox="0 0 48 48"
          className="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle cx="24" cy="24" r={radius} fill="none" stroke={soft} strokeWidth="6" />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - value / 100)}
            className="transition-[stroke-dashoffset] duration-700"
          />
        </svg>
        <span
          className="absolute inset-[8px] grid place-items-center rounded-full bg-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.06)]"
          style={{ color } as CSSProperties}
        >
          <Icon className="size-[22px]" />
        </span>
      </div>
      <span
        className={`font-rounded text-[11px] leading-none font-extrabold ${low ? 'text-rose-500' : 'text-stone-500'}`}
      >
        {label}
      </span>
    </div>
  );
}

interface TopHudProps {
  onCoinsClick: () => void;
}

/**
 * Barra superior: nivel y experiencia, monedas, cuenta y necesidades de la mascota.
 * Valores provisionales (ver `game/placeholderStats.ts`).
 */
export const TopHud = memo(function TopHud({ onCoinsClick }: TopHudProps) {
  const { level, xp, xpForNextLevel, coins } = PLACEHOLDER_PROGRESS;

  return (
    <header className="relative z-40 mx-auto flex w-full max-w-2xl flex-col gap-2 px-3 pt-2 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center">
      <div className="flex min-w-0 items-center gap-2 [@media(max-height:520px)]:flex-1">
        <LevelBadge level={level} xp={xp} max={xpForNextLevel} />
        <CoinCounter coins={coins} onAdd={onCoinsClick} />
        <AccountMenu />
      </div>
      <div
        className={`grid grid-cols-4 gap-1 rounded-[24px] px-2 pt-2 pb-1.5 [@media(max-height:520px)]:order-first [@media(max-height:520px)]:w-72 [@media(max-height:520px)]:shrink-0 ${CARD}`}
      >
        {PLACEHOLDER_NEEDS.map((need) => (
          <NeedGauge key={need.id} need={need} />
        ))}
      </div>
    </header>
  );
});
