import type { ReactNode } from 'react';
import type { CatalogItem, FoodEffects } from '../../game/catalog/CatalogStore';
import { ItemArt } from '../../game/items/ItemArt';
import { NEEDS } from '../../game/needs';
import { CoinIcon, LockIcon, StarIcon, WeightIcon } from '../icons/GameIcons';

const signed = (value: number, digits = 0) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('es-ES', {
    maximumFractionDigits: digits,
  })}`;

/** Efectos de un alimento en chips pequeños (hambre, felicidad, energía, peso, experiencia). */
export function FoodEffectsList({ food }: { food: FoodEffects }) {
  const chips: { key: string; icon: ReactNode; text: string; color: string }[] = [];
  for (const need of NEEDS) {
    if (need.id === 'hygiene') continue;
    const value = food[need.id];
    if (!value) continue;
    chips.push({
      key: need.id,
      icon: <need.Icon className="size-3.5" />,
      text: signed(value),
      color: value > 0 ? need.color : '#A8A29E',
    });
  }
  if (food.weight) {
    chips.push({
      key: 'weight',
      icon: <WeightIcon className="size-3.5" />,
      text: `${signed(food.weight, 2)} kg`,
      color: food.weight >= 0.2 ? '#FF5A6A' : '#78716C',
    });
  }
  if (food.experience) {
    chips.push({
      key: 'xp',
      icon: <StarIcon className="size-3.5" />,
      text: signed(food.experience),
      color: '#E0A400',
    });
  }
  return (
    <ul className="flex flex-wrap justify-center gap-1">
      {chips.map((chip) => (
        <li
          key={chip.key}
          className="font-rounded flex items-center gap-0.5 rounded-full bg-stone-50 px-1.5 py-0.5 text-[11px] font-extrabold"
          style={{ color: chip.color }}
        >
          {chip.icon}
          {chip.text}
        </li>
      ))}
    </ul>
  );
}

export function Price({ price, affordable }: { price: number; affordable: boolean }) {
  return (
    <span
      className={`font-rounded inline-flex items-center gap-0.5 text-sm font-black tabular-nums ${affordable ? 'text-stone-700' : 'text-rose-500'}`}
    >
      <CoinIcon className="size-5 text-amber-400" />
      {price.toLocaleString('es-ES')}
    </span>
  );
}

interface ItemCardProps {
  item: CatalogItem;
  /** Nivel actual del jugador. */
  level: number;
  /** Etiqueta superior (p. ej. «Tienes 3» o «Equipado»). */
  badge?: string;
  /** Contenido bajo el nombre (efectos, descripción). */
  details?: ReactNode;
  /** Botones de acción. */
  actions: ReactNode;
  highlighted?: boolean;
  onPreview?: () => void;
}

/** Tarjeta de un artículo (despensa y tienda). Bloqueada si el nivel no llega. */
export function ItemCard({
  item,
  level,
  badge,
  details,
  actions,
  highlighted,
  onPreview,
}: ItemCardProps) {
  const locked = level < item.minLevel;
  const art = (
    <span className="relative grid size-16 place-items-center">
      <ItemArt item={item} className={`size-14 ${locked ? 'opacity-40 grayscale' : ''}`} />
      {locked && (
        <span className="absolute inset-0 grid place-items-center">
          <LockIcon className="size-6 text-stone-500" />
        </span>
      )}
    </span>
  );
  return (
    <li
      data-item={item.id}
      className={`relative flex flex-col items-center gap-1.5 rounded-3xl bg-white p-2.5 pt-3 text-center shadow-[0_4px_0_rgba(120,96,140,0.12)] transition ${
        highlighted ? 'ring-4 ring-[#FFC94D]' : ''
      }`}
    >
      {badge && (
        <span className="font-rounded absolute top-2 right-2 rounded-full bg-stone-800/80 px-1.5 py-0.5 text-[10px] font-black text-white">
          {badge}
        </span>
      )}
      {onPreview && !locked ? (
        <button
          type="button"
          onClick={onPreview}
          aria-label={`Probar ${item.name}`}
          className="rounded-2xl transition active:scale-95"
        >
          {art}
        </button>
      ) : (
        art
      )}
      <p className="font-rounded line-clamp-1 text-[13px] font-black text-stone-800">{item.name}</p>
      {locked ? (
        <p className="font-rounded rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-extrabold text-stone-500">
          Nivel {item.minLevel}
        </p>
      ) : (
        details
      )}
      <div className="mt-auto flex w-full flex-col items-stretch gap-1.5 pt-1">{actions}</div>
    </li>
  );
}
