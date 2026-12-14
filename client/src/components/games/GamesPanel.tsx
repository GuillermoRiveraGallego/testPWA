import { useCallback, useState, type CSSProperties } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { usePetState, usePetVitals } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { CoinIcon, EnergyIcon } from '../icons/GameIcons';
import { GAME_IDS, GAMES, type GameId } from '../minigames/games';
import { MinigameOverlay } from '../minigames/MinigameOverlay';

/** Sala de juegos: los tres minijuegos con su récord, lo que cuestan y lo ganado hoy. */
export function GamesPanel() {
  const { snapshot, pending } = usePetState();
  const vitals = usePetVitals();
  const act = useGameAction();
  const [playing, setPlaying] = useState<{ game: GameId; sessionId: string } | null>(null);
  const sleeping = vitals?.sleeping ?? false;
  const energy = vitals?.needs.energy ?? 0;
  const today = snapshot?.minigameToday;
  const starting = pending.includes('start-minigame');

  /** Pide al servidor una sesión nueva (gasta energía). Devuelve su id o null. */
  const start = useCallback(
    async (game: GameId): Promise<string | null> => {
      const outcome = await act({ type: 'start-minigame', game }, ['too_tired', 'sleeping']);
      if (outcome.ok) {
        const id = outcome.result.data.session_id;
        return typeof id === 'string' ? id : null;
      }
      if (outcome.reason === 'too_tired' || outcome.reason === 'sleeping') {
        petEvents.emit({
          type: 'say',
          text: outcome.reason === 'sleeping' ? 'Zzz…' : 'Estoy muy cansada…',
        });
        sfx.play('refuse');
      }
      return null;
    },
    [act],
  );

  const play = async (game: GameId) => {
    sfx.play('tap');
    const sessionId = await start(game);
    if (sessionId) setPlaying({ game, sessionId });
  };

  const close = useCallback(() => setPlaying(null), []);

  return (
    <>
      <div className="pointer-events-none absolute top-11 left-3 z-20 max-w-[60%]">
        <p className="font-rounded flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-2xl bg-white/90 px-3 py-1.5 text-xs font-extrabold text-stone-600 shadow-[0_3px_0_rgba(120,96,140,0.14)]">
          {sleeping ? (
            'Está durmiendo. Despiértala para jugar.'
          ) : (
            <>
              <span className="flex items-center gap-0.5">
                <EnergyIcon className="size-4 text-amber-400" />
                Energía {Math.round(energy)} %
              </span>
              {today && today.coinCap > 0 && (
                <span data-today-coins className="flex items-center gap-0.5">
                  <CoinIcon className="size-4 text-amber-400" />
                  Hoy {today.coins}/{today.coinCap}
                </span>
              )}
            </>
          )}
        </p>
      </div>

      <div className="absolute inset-x-2 bottom-1 z-20 grid grid-cols-3 gap-2 rounded-[26px] bg-white/80 p-2 shadow-[0_4px_0_rgba(120,96,140,0.12)] backdrop-blur-sm">
        {GAME_IDS.map((id) => {
          const game = GAMES[id];
          const cost = snapshot?.minigames[id]?.energyCost ?? 0;
          const best = snapshot?.records[id]?.best ?? 0;
          const tired = energy < cost;
          return (
            <button
              key={id}
              type="button"
              data-game={id}
              disabled={starting || sleeping}
              onClick={() => void play(id)}
              aria-label={`Jugar a ${game.title}${best ? `, récord ${best}` : ''}, gasta ${cost} de energía`}
              className="font-rounded flex flex-col items-center gap-0.5 rounded-[20px] bg-white px-1 pt-2 pb-1.5 text-center shadow-[0_4px_0_var(--shadow)] transition active:translate-y-[3px] active:shadow-[0_1px_0_var(--shadow)] disabled:opacity-50"
              style={{ '--shadow': game.dark } as CSSProperties}
            >
              <game.Art className="size-11" />
              <span className="line-clamp-1 text-[12px] leading-tight font-black text-stone-800">
                {game.title}
              </span>
              <span className="text-[10px] font-extrabold text-stone-400">
                {best ? `Récord ${best}` : '¡Estrénalo!'}
              </span>
              <span
                className={`mt-0.5 flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-black text-white ${tired ? 'bg-stone-400' : ''}`}
                style={tired ? undefined : { background: game.color }}
              >
                <EnergyIcon className="size-3" />−{cost}
              </span>
            </button>
          );
        })}
      </div>

      {playing && (
        <MinigameOverlay
          key={playing.sessionId}
          game={playing.game}
          sessionId={playing.sessionId}
          onPlayAgain={() => start(playing.game)}
          onClose={close}
        />
      )}
    </>
  );
}
