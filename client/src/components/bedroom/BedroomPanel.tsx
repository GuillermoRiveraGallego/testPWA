import { useCallback, useState } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { actionMessage } from '../../game/actionMessages';
import { usePetState, usePetStore, usePetVitals } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { toastStore } from '../../ui/toasts';
import { BedroomIcon, EnergyIcon, SunIcon } from '../icons/GameIcons';

/** Tiempo como «2 h 15 min». */
function formatDuration(hours: number) {
  const minutes = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/**
 * Dormitorio: interruptor de la luz. Apagarla la acuesta (si tiene sueño) y la habitación se
 * oscurece poco a poco; encenderla la despierta. Mientras duerme recupera energía, también con la
 * app cerrada (lo calcula el servidor con su hora).
 */
export function BedroomPanel() {
  const store = usePetStore();
  const { snapshot, pending } = usePetState();
  const vitals = usePetVitals(5_000);
  const act = useGameAction();
  /** Luz apagada a la espera de que el servidor confirme que se ha dormido. */
  const [dimming, setDimming] = useState(false);
  const sleeping = vitals?.sleeping ?? false;
  const dark = sleeping || dimming;
  const busy = pending.includes('sleep') || pending.includes('wake');
  const rules = snapshot?.rules.sleep;
  const energy = Math.round(vitals?.needs.energy ?? 0);
  const name = snapshot?.pet.name ?? 'Tu mascota';

  const refuse = useCallback(() => {
    petEvents.emit({ type: 'refuse' });
    petEvents.emit({ type: 'say', text: '¡No tengo sueño!' });
    sfx.play('refuse');
  }, []);

  const toggleLight = useCallback(async () => {
    if (!vitals || !rules || busy) return;
    if (!sleeping) {
      if (vitals.needs.energy >= rules.maxEnergyToSleep) return refuse();
      if (!store.isOnline()) {
        toastStore.show(actionMessage('offline') ?? '', 'warning');
        return;
      }
      setDimming(true);
      sfx.play('sleep');
      const outcome = await act({ type: 'sleep' }, ['not_tired', 'already_sleeping']);
      setDimming(false);
      if (!outcome.ok && outcome.reason === 'not_tired') refuse();
      return;
    }
    const outcome = await act({ type: 'wake' }, ['not_sleeping']);
    if (outcome.ok || outcome.reason === 'not_sleeping') {
      sfx.play('wake');
      window.setTimeout(() => {
        petEvents.emit({ type: 'say', text: '¡Buenos días!' });
        petEvents.emit({ type: 'celebrate' });
      }, 900);
    }
  }, [vitals, rules, busy, sleeping, store, act, refuse]);

  let status: string;
  if (sleeping && rules && rules.energyPerHour > 0) {
    const toFull = (100 - (vitals?.needs.energy ?? 0)) / rules.energyPerHour;
    status = `Durmiendo · energía ${energy} % · llena en ${formatDuration(toFull)}`;
  } else if (dimming) {
    status = 'Apagando la luz…';
  } else if (rules && energy >= rules.maxEnergyToSleep) {
    status = `${name} no tiene sueño (energía ${energy} %)`;
  } else {
    status = `Energía ${energy} % · Apaga la luz para que duerma`;
  }

  return (
    <>
      {/* La habitación se oscurece poco a poco (la mascota también). */}
      <div
        aria-hidden="true"
        data-night={dark ? 'on' : 'off'}
        className="pointer-events-none fixed inset-0 z-[25] bg-[radial-gradient(circle_at_50%_55%,rgba(24,30,80,0.45),rgba(10,12,45,0.78))] transition-opacity duration-[2500ms] ease-in-out motion-reduce:duration-150"
        style={{ opacity: dark ? 1 : 0 }}
      />

      <div className="pointer-events-none absolute top-11 left-3 z-[35] max-w-[60%]">
        <p
          data-sleep-status={sleeping ? 'sleeping' : 'awake'}
          className={`font-rounded flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-extrabold shadow-[0_3px_0_rgba(0,0,0,0.12)] transition-colors duration-700 ${
            dark ? 'bg-[#2B3170]/90 text-indigo-100' : 'bg-white/90 text-stone-600'
          }`}
        >
          <EnergyIcon className="size-4 shrink-0 text-amber-400" />
          {status}
        </p>
      </div>

      <div className="absolute inset-x-0 bottom-2 z-[35] flex justify-center">
        <button
          type="button"
          onClick={() => void toggleLight()}
          disabled={busy || !vitals}
          aria-pressed={dark}
          aria-label={sleeping ? 'Encender la luz y despertarla' : 'Apagar la luz para que duerma'}
          className={`font-rounded flex h-16 items-center gap-3 rounded-full pr-6 pl-2 text-base font-black shadow-[0_5px_0_var(--switch-shadow)] transition active:translate-y-[3px] active:shadow-[0_2px_0_var(--switch-shadow)] disabled:opacity-60 ${
            dark
              ? 'bg-[linear-gradient(180deg,#FFE58A,#FFC94D)] text-amber-900 [--switch-shadow:#D99A1E]'
              : 'bg-[linear-gradient(180deg,#93A2F4,#6F82E6)] text-white [--switch-shadow:#4A5CC4]'
          }`}
        >
          <span
            className={`grid size-12 place-items-center rounded-full ${dark ? 'bg-white/70 text-amber-500' : 'bg-white/25 text-white'}`}
          >
            {dark ? <SunIcon className="size-8" /> : <BedroomIcon className="size-8" />}
          </span>
          {sleeping ? 'Encender la luz' : 'Apagar la luz'}
        </button>
      </div>
    </>
  );
}
