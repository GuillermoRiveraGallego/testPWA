import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { actionMessage } from '../../game/actionMessages';
import type { ActionResult } from '../../game/pet/petTypes';
import { usePetState } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { burst, confetti } from '../../ui/particles';
import { CloseIcon, CoinIcon, EnergyIcon, HappinessIcon, StarIcon } from '../icons/GameIcons';
import { GameButton } from '../ui/GameButton';
import { GAMES, type GameId } from './games';

type Phase = 'intro' | 'playing' | 'finishing' | 'result';

interface MinigameOverlayProps {
  game: GameId;
  sessionId: string;
  /** Empieza otra partida (nueva sesión en el servidor). Devuelve su id o null. */
  onPlayAgain: () => Promise<string | null>;
  onClose: () => void;
}

/**
 * Partida a pantalla completa: instrucciones → juego → resultado. Al terminar, se envía SOLO la
 * puntuación; las monedas, la experiencia y el récord los decide el servidor. Mientras se juega,
 * la escena 3D se pausa para ahorrar batería.
 */
export function MinigameOverlay({ game, sessionId, onPlayAgain, onClose }: MinigameOverlayProps) {
  const info = GAMES[game];
  const { snapshot } = usePetState();
  const act = useGameAction();
  const [session, setSession] = useState(sessionId);
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scoreRef = useRef(0);
  const finishing = useRef(false);
  const record = snapshot?.records[game]?.best ?? 0;
  const energyCost = snapshot?.minigames[game]?.energyCost ?? 0;

  useEffect(() => {
    petEvents.emit({ type: 'scene-pause', paused: true });
    return () => petEvents.emit({ type: 'scene-pause', paused: false });
  }, []);

  const finish = useCallback(
    async (finalScore: number) => {
      if (finishing.current) return;
      finishing.current = true;
      scoreRef.current = finalScore;
      setScore(finalScore);
      setPhase('finishing');
      setError(null);
      const outcome = await act(
        { type: 'finish-minigame', sessionId: session, score: finalScore },
        ['offline', 'invalid_session', 'implausible_score', 'expired', 'error'],
      );
      if (outcome.ok) {
        setResult(outcome.result);
        if (outcome.result.data.new_record === true) {
          sfx.play('win');
          burst(window.innerWidth / 2, window.innerHeight * 0.3, {
            html: confetti,
            count: 28,
            size: 12,
            spread: 300,
            distance: [70, 200],
            gravity: 140,
            className: 'fx-fall',
          });
        } else {
          sfx.play('coin');
        }
      } else {
        setResult(outcome.result ?? null);
        setError(actionMessage(outcome.reason));
      }
      setPhase('result');
      finishing.current = false;
    },
    [act, session],
  );

  const retry = () => void finish(scoreRef.current);

  const again = async () => {
    const next = await onPlayAgain();
    if (!next) return;
    setSession(next);
    setResult(null);
    setError(null);
    scoreRef.current = 0;
    setScore(0);
    setRound((value) => value + 1);
    setPhase('playing');
  };

  const close = () => {
    if (phase === 'playing') void finish(scoreRef.current);
    else if (phase !== 'finishing') onClose();
  };

  const Game = info.Component;
  const coins = result?.effects.coins ?? 0;
  const experience = result?.effects.experience ?? 0;
  const happiness = result?.effects.happiness ?? 0;
  const failed = phase === 'result' && error !== null;
  const unsaved = failed && (result === null || result.reason === 'offline');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={info.title}
      data-minigame={game}
      data-phase={phase}
      className="fixed inset-0 z-[72] flex flex-col bg-[#FFF8F2] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
      style={{ '--game': info.color, '--game-dark': info.dark } as CSSProperties}
    >
      <header className="flex items-center gap-2 px-3 py-2">
        <info.Art className="size-10" />
        <h2 className="font-rounded flex-1 text-xl font-black text-[var(--game-dark)]">
          {info.title}
        </h2>
        {phase === 'playing' && (
          <span className="font-rounded rounded-full bg-white px-3 py-1 text-sm font-black text-stone-700 shadow-[0_3px_0_rgba(120,96,140,0.12)] tabular-nums">
            {score}
          </span>
        )}
        <button
          type="button"
          onClick={close}
          aria-label={phase === 'playing' ? 'Terminar la partida' : 'Salir'}
          className="grid size-10 place-items-center rounded-full bg-white text-stone-500 shadow-[0_3px_0_rgba(120,96,140,0.12)] transition active:scale-90"
        >
          <CloseIcon className="size-4" />
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        {phase === 'intro' && (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
            <info.Art className="animate-pop-in size-28" />
            <ul className="font-rounded max-w-sm space-y-2 text-base font-bold text-stone-600">
              {info.howTo.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {record > 0 && (
              <p className="font-rounded text-sm font-extrabold text-stone-400">
                Tu récord: <span className="text-stone-700">{record}</span>
              </p>
            )}
            <GameButton
              size="lg"
              className="w-56"
              style={
                {
                  '--btn-top': info.color,
                  '--btn-bottom': info.color,
                  '--btn-shadow': info.dark,
                } as CSSProperties
              }
              onClick={() => {
                sfx.play('tap');
                setPhase('playing');
              }}
            >
              ¡Empezar!
            </GameButton>
          </div>
        )}

        {(phase === 'playing' || phase === 'finishing') && (
          <Game
            key={`${session}-${round}`}
            onScore={(value) => {
              scoreRef.current = value;
              setScore(value);
            }}
            onGameOver={(value) => void finish(value)}
          />
        )}

        {phase === 'finishing' && (
          <div className="absolute inset-0 grid place-items-center bg-white/60">
            <span className="size-10 animate-spin rounded-full border-4 border-stone-300 border-t-[var(--game)]" />
          </div>
        )}

        {phase === 'result' && (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-rounded text-sm font-extrabold tracking-wide text-stone-400 uppercase">
              Puntuación
            </p>
            <p
              data-final-score
              className="font-rounded -mt-3 text-6xl font-black text-stone-800 tabular-nums"
            >
              {score}
            </p>
            {result?.data.new_record === true ? (
              <p className="font-rounded animate-pop-in rounded-full bg-amber-100 px-4 py-1.5 text-base font-black text-amber-700">
                ¡Nuevo récord!
              </p>
            ) : (
              <p className="font-rounded text-sm font-extrabold text-stone-400">
                Récord: {Math.max(record, Number(result?.data.best ?? 0))}
              </p>
            )}

            {failed ? (
              <p
                role="alert"
                className="max-w-xs rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800"
              >
                {error}
              </p>
            ) : (
              <ul data-rewards className="flex flex-wrap justify-center gap-2">
                <li className="font-rounded flex items-center gap-1 rounded-2xl bg-white px-3 py-2 text-lg font-black text-amber-600 shadow-[0_3px_0_rgba(120,96,140,0.12)]">
                  <CoinIcon className="size-6 text-amber-400" />+{coins}
                </li>
                <li className="font-rounded flex items-center gap-1 rounded-2xl bg-white px-3 py-2 text-lg font-black text-lime-600 shadow-[0_3px_0_rgba(120,96,140,0.12)]">
                  <StarIcon className="size-6 text-amber-300" />+{experience} XP
                </li>
                {Math.round(happiness) >= 1 && (
                  <li className="font-rounded flex items-center gap-1 rounded-2xl bg-white px-3 py-2 text-lg font-black text-[#FF6FA8] shadow-[0_3px_0_rgba(120,96,140,0.12)]">
                    <HappinessIcon className="size-6" />+{Math.round(happiness)}
                  </li>
                )}
              </ul>
            )}
            {result?.data.rewarded === false && !failed && (
              <p className="text-xs font-bold text-stone-400">
                La partida ha sido muy corta para ganar premios.
              </p>
            )}
            {result?.data.daily_capped === true && (
              <p className="max-w-xs text-xs font-bold text-stone-500">
                Has llegado al máximo de premios por jugar de hoy. ¡Mañana más!
              </p>
            )}

            <div className="mt-2 flex w-full max-w-xs flex-col gap-2">
              {unsaved ? (
                <GameButton size="lg" tone="orange" onClick={retry}>
                  Reintentar guardar
                </GameButton>
              ) : (
                <GameButton
                  size="lg"
                  onClick={() => void again()}
                  style={
                    {
                      '--btn-top': info.color,
                      '--btn-bottom': info.color,
                      '--btn-shadow': info.dark,
                    } as CSSProperties
                  }
                >
                  Otra vez
                  <span className="flex items-center text-sm opacity-90">
                    (<EnergyIcon className="size-4" />−{energyCost})
                  </span>
                </GameButton>
              )}
              <GameButton size="lg" tone="white" onClick={onClose}>
                Salir
              </GameButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
