import { ItemArt } from '../../game/items/ItemArt';
import { useCatalog, usePetState } from '../../game/pet/usePet';
import { CoinIcon, StarIcon } from '../icons/GameIcons';
import { BottomSheet } from '../ui/BottomSheet';

/** Cómo se gana experiencia (los valores exactos los decide el servidor). */
const SOURCES = [
  { label: 'Dar de comer', detail: '+1 a +6 según el alimento' },
  { label: 'Bañarla cuando está sucia', detail: '+4' },
  { label: 'Minijuegos', detail: 'hasta +25 por partida' },
];

/** Progreso hasta el siguiente nivel, recompensa y lo que se desbloquea. */
export function LevelSheet({ onClose }: { onClose: () => void }) {
  const { snapshot } = usePetState();
  const { items } = useCatalog();
  if (!snapshot) return null;
  const { level, experience } = snapshot.pet;
  const { nextLevelExperience, levelUpCoinsNext, maxLevel } = snapshot.rules;
  const atMax = level >= maxLevel;
  const progress = Math.min(1, experience / Math.max(1, nextLevelExperience));
  const upcoming = items
    .filter((item) => item.minLevel > level && item.minLevel <= level + 3)
    .sort((a, b) => a.minLevel - b.minLevel);

  return (
    <BottomSheet
      title={`Nivel ${level}`}
      color="#E0A400"
      icon={<StarIcon className="size-8 text-amber-300" />}
      onClose={onClose}
    >
      <div className="space-y-5 pt-1">
        <section aria-label="Progreso">
          <div className="font-rounded flex items-baseline justify-between text-sm font-extrabold text-stone-500">
            <span>{atMax ? '¡Nivel máximo!' : `Hacia el nivel ${level + 1}`}</span>
            <span className="text-stone-800 tabular-nums">
              {experience}/{nextLevelExperience} XP
            </span>
          </div>
          <div className="mt-2 h-4 overflow-hidden rounded-full bg-lime-100">
            <div
              className="h-full rounded-full bg-[linear-gradient(180deg,#B8F06A,#6BCB3D)] transition-[width] duration-700"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          {!atMax && (
            <p className="font-rounded mt-3 flex items-center gap-1.5 text-sm font-extrabold text-stone-600">
              Premio al subir:
              <span className="flex items-center gap-0.5 text-amber-600">
                <CoinIcon className="size-5 text-amber-400" />+{levelUpCoinsNext}
              </span>
            </p>
          )}
        </section>

        {upcoming.length > 0 && (
          <section>
            <h3 className="font-rounded text-xs font-black tracking-wide text-stone-400 uppercase">
              Próximos desbloqueos
            </h3>
            <ul className="mt-2 grid grid-cols-4 gap-2 min-[420px]:grid-cols-6">
              {upcoming.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col items-center gap-0.5 rounded-2xl bg-stone-50 p-2"
                  title={item.name}
                >
                  <ItemArt item={item} className="size-10" />
                  <span className="font-rounded text-[10px] font-black text-stone-500">
                    Nivel {item.minLevel}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="font-rounded text-xs font-black tracking-wide text-stone-400 uppercase">
            Cómo ganar experiencia
          </h3>
          <ul className="mt-2 space-y-1.5">
            {SOURCES.map((source) => (
              <li
                key={source.label}
                className="font-rounded flex justify-between rounded-2xl bg-white px-3 py-2 text-sm font-bold text-stone-700 shadow-[0_3px_0_rgba(120,96,140,0.08)]"
              >
                {source.label}
                <span className="text-lime-600">{source.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </BottomSheet>
  );
}
