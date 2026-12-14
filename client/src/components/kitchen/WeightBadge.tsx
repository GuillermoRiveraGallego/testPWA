import { weightStatus, type WeightStatus } from '../../game/pet/petMath';
import { usePetState, usePetVitals } from '../../game/pet/usePet';
import { WeightIcon } from '../icons/GameIcons';

const STATUS: Record<WeightStatus, { label: string; color: string }> = {
  thin: { label: 'Delgada', color: '#3DB6EE' },
  fit: { label: 'En forma', color: '#25B57B' },
  chubby: { label: 'Rellenita', color: '#F5A623' },
  fat: { label: 'Muy gordita', color: '#FF5A6A' },
};

const kg = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Peso actual y aspecto (delgada, en forma, rellenita…). */
export function WeightBadge() {
  const vitals = usePetVitals();
  const rules = usePetState().snapshot?.rules.weight;
  if (!vitals || !rules) return null;
  const status = STATUS[weightStatus(vitals.weight, rules)];

  return (
    <div
      data-weight={vitals.weight.toFixed(2)}
      className="font-rounded pointer-events-none flex items-center gap-1.5 rounded-full bg-white/90 py-1 pr-3 pl-1.5 text-xs font-extrabold text-stone-600 shadow-[0_3px_0_rgba(120,96,140,0.14)]"
    >
      <span
        className="grid size-6 place-items-center rounded-full text-white"
        style={{ background: status.color }}
      >
        <WeightIcon className="size-4" />
      </span>
      <span className="text-stone-800 tabular-nums">{kg.format(vitals.weight)} kg</span>
      <span style={{ color: status.color }}>· {status.label}</span>
    </div>
  );
}
