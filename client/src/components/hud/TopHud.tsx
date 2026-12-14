import { memo, useCallback, useEffect, useState, type CSSProperties } from 'react';
import { petEvents } from '../../character/petEvents';
import { LOW_NEED_THRESHOLD, NEEDS, type NeedInfo } from '../../game/needs';
import { usePetNeeds, usePetState } from '../../game/pet/usePet';
import { AccountMenu } from '../AccountMenu';
import { LevelSheet } from './LevelSheet';
import { CoinIcon, PlusIcon, StarIcon } from '../icons/GameIcons';

/** Tarjeta blanca «con volumen» del HUD. */
const CARD =
  'bg-white/90 shadow-[0_4px_0_rgba(120,96,140,0.16),0_12px_24px_-14px_rgba(70,50,90,0.45)]';

const numberFormat = new Intl.NumberFormat('es-ES');

interface LevelBadgeProps {
  name: string;
  level: number;
  xp: number;
  max: number;
  onOpen: () => void;
}

/** «+N» que sube sobre el HUD cuando el servidor concede monedas o experiencia. */
function useGainPops(kind: 'coins' | 'experience') {
  const [pops, setPops] = useState<{ key: number; amount: number }[]>([]);
  useEffect(
    () =>
      petEvents.subscribe((event) => {
        if (event.type !== 'gain' || event.kind !== kind) return;
        const key = performance.now() + Math.random();
        setPops((current) => [...current.slice(-2), { key, amount: event.amount }]);
        window.setTimeout(
          () => setPops((current) => current.filter((pop) => pop.key !== key)),
          1400,
        );
      }),
    [kind],
  );
  return pops;
}

function GainPops({ kind, color }: { kind: 'coins' | 'experience'; color: string }) {
  const pops = useGainPops(kind);
  return pops.map((pop) => (
    <span
      key={pop.key}
      aria-hidden="true"
      className="animate-reward-pop font-rounded pointer-events-none absolute top-6 left-1/2 z-50 rounded-full px-2 py-0.5 text-xs font-black whitespace-nowrap text-white shadow-[0_2px_0_rgba(0,0,0,0.15)] motion-reduce:animate-none"
      style={{ background: pop.amount < 0 ? '#A8A29E' : color }}
    >
      {pop.amount > 0 ? '+' : '−'}
      {Math.abs(Math.round(pop.amount))}
      {kind === 'experience' ? ' XP' : ''}
    </span>
  ));
}

function LevelBadge({ name, level, xp, max, onOpen }: LevelBadgeProps) {
  const progress = Math.min(1, Math.max(0, xp / max));
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative flex min-w-0 flex-1 items-center text-left transition active:scale-[0.98]"
      aria-label={`${name}: nivel ${level}, ${xp} de ${max} puntos de experiencia`}
    >
      <span className="relative z-10 grid size-12 shrink-0 place-items-center drop-shadow-[0_3px_0_rgba(200,130,0,0.45)]">
        <StarIcon className="absolute inset-0 size-12 text-amber-300" />
        <span className="font-rounded relative mt-1 text-[15px] font-black text-amber-900">
          {level}
        </span>
      </span>
      <GainPops kind="experience" color="#6BCB3D" />
      <span
        className={`-ml-4 flex h-10 min-w-0 flex-1 flex-col justify-center rounded-full pr-3 pl-5 ${CARD}`}
      >
        <span className="font-rounded flex items-baseline justify-between gap-2 text-[11px] leading-none font-extrabold">
          <span data-pet-name className="truncate text-[13px] text-stone-800">
            {name}
          </span>
          <span className="shrink-0 text-stone-400">
            {xp}/{max}
          </span>
        </span>
        <span className="mt-1 h-2.5 overflow-hidden rounded-full bg-lime-100">
          <span
            className="block h-full rounded-full bg-[linear-gradient(180deg,#B8F06A,#6BCB3D)] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] transition-[width] duration-700"
            style={{ width: `${progress * 100}%` }}
          />
        </span>
      </span>
    </button>
  );
}

function CoinCounter({ coins, onAdd }: { coins: number; onAdd: () => void }) {
  return (
    <div className={`relative flex h-10 shrink-0 items-center rounded-full pr-1 pl-1 ${CARD}`}>
      <GainPops kind="coins" color="#F5A623" />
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

/** «+5» que aparece sobre una necesidad cuando el servidor concede una recompensa. */
function useRewardPops(needId: NeedInfo['id']) {
  const [pops, setPops] = useState<{ key: number; amount: number }[]>([]);
  useEffect(
    () =>
      petEvents.subscribe((event) => {
        if (event.type !== 'reward' || event.need !== needId) return;
        const key = performance.now();
        setPops((current) => [...current.slice(-2), { key, amount: event.amount }]);
        window.setTimeout(
          () => setPops((current) => current.filter((pop) => pop.key !== key)),
          1400,
        );
      }),
    [needId],
  );
  return pops;
}

/** Indicador circular de una necesidad (anillo de progreso + icono). */
function NeedGauge({ need, value }: { need: NeedInfo; value: number }) {
  const { id, label, color, soft, Icon } = need;
  const low = value < LOW_NEED_THRESHOLD;
  const pops = useRewardPops(id);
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
      data-need={id}
      className="relative flex flex-col items-center gap-1"
    >
      {pops.map((pop) => (
        <span
          key={pop.key}
          aria-hidden="true"
          className="animate-reward-pop font-rounded pointer-events-none absolute -top-1 left-1/2 z-10 rounded-full px-2 py-0.5 text-xs font-black text-white shadow-[0_2px_0_rgba(0,0,0,0.15)] motion-reduce:animate-none"
          style={{ background: color }}
        >
          +{Math.round(pop.amount)}
        </span>
      ))}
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
 * Barra superior: nombre, nivel y experiencia, monedas, cuenta y necesidades de la mascota.
 * Los datos vienen del servidor; las necesidades se recalculan en el cliente entre sincronizaciones.
 */
export const TopHud = memo(function TopHud({ onCoinsClick }: TopHudProps) {
  const { snapshot } = usePetState();
  const needs = usePetNeeds();
  const [levelOpen, setLevelOpen] = useState(false);
  const closeLevel = useCallback(() => setLevelOpen(false), []);
  if (!snapshot || !needs) return null;
  const { name, level, experience, coins } = snapshot.pet;

  return (
    <header className="relative z-40 mx-auto flex w-full max-w-2xl flex-col gap-2 px-3 pt-2 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center">
      <div className="flex min-w-0 items-center gap-2 [@media(max-height:520px)]:flex-1">
        <LevelBadge
          name={name}
          level={level}
          xp={experience}
          max={snapshot.rules.nextLevelExperience}
          onOpen={() => setLevelOpen(true)}
        />
        <CoinCounter coins={coins} onAdd={onCoinsClick} />
        <AccountMenu />
      </div>
      <div
        className={`grid grid-cols-4 gap-1 rounded-[24px] px-2 pt-2 pb-1.5 [@media(max-height:520px)]:order-first [@media(max-height:520px)]:w-72 [@media(max-height:520px)]:shrink-0 ${CARD}`}
      >
        {NEEDS.map((need) => (
          <NeedGauge key={need.id} need={need} value={Math.round(needs[need.id])} />
        ))}
      </div>
      {levelOpen && <LevelSheet onClose={closeLevel} />}
    </header>
  );
});
