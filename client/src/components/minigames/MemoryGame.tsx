import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../../audio/sfx';
import { FoodArt } from '../../game/items/foodArt';
import { FOOD_IDS } from '../../game/items/itemIds';
import { useLatest, type MinigameProps } from './engine';

/**
 * Memoria: encontrar parejas antes de que se acabe el tiempo. Cada ronda tiene más cartas y,
 * a partir de la cuarta, menos tiempo.
 *
 * Puntos: 10 por pareja + 5 por cada pareja seguida (racha, hasta +20) y, al acabar la ronda,
 * 1,5 puntos por segundo que sobre.
 */
const ROUNDS = [
  { pairs: 6, cols: 3, time: 40 },
  { pairs: 8, cols: 4, time: 55 },
  { pairs: 10, cols: 4, time: 70 },
  { pairs: 12, cols: 4, time: 85 },
];
const MISMATCH_MS = 700;

function roundConfig(round: number) {
  if (round < ROUNDS.length) return ROUNDS[round];
  const last = ROUNDS[ROUNDS.length - 1];
  return { ...last, time: Math.max(45, last.time - (round - ROUNDS.length + 1) * 8) };
}

interface Card {
  key: number;
  face: string;
  matched: boolean;
}

function deal(pairs: number): Card[] {
  const faces = [...FOOD_IDS].sort(() => Math.random() - 0.5).slice(0, pairs);
  const cards = [...faces, ...faces].map((face, key) => ({ key, face, matched: false }));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function MemoryGame({ onScore, onGameOver }: MinigameProps) {
  const [round, setRound] = useState(0);
  const [cards, setCards] = useState(() => deal(ROUNDS[0].pairs));
  const [open, setOpen] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState(ROUNDS[0].time);
  const [combo, setCombo] = useState(0);
  const [over, setOver] = useState(false);
  const [cleared, setCleared] = useState(false);
  const busy = useRef(false);
  const scoreRef = useRef(0);
  const callbacks = useLatest({ onScore, onGameOver });
  const config = roundConfig(round);

  const addScore = useCallback(
    (points: number) => {
      scoreRef.current += points;
      callbacks.current.onScore(scoreRef.current);
    },
    [callbacks],
  );

  // Reloj de la ronda.
  useEffect(() => {
    if (over || cleared) return;
    const timer = window.setInterval(() => {
      setTimeLeft((current) => Math.max(0, current - 0.1));
    }, 100);
    return () => window.clearInterval(timer);
  }, [over, cleared]);

  useEffect(() => {
    if (timeLeft > 0 || over || cleared) return;
    const timer = window.setTimeout(() => {
      setOver(true);
      sfx.play('fail');
      callbacks.current.onGameOver(scoreRef.current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [timeLeft, over, cleared, callbacks]);

  const nextRound = useCallback(() => {
    const next = round + 1;
    const nextConfig = roundConfig(next);
    setRound(next);
    setCards(deal(nextConfig.pairs));
    setOpen([]);
    setTimeLeft(nextConfig.time);
    setCleared(false);
    busy.current = false;
  }, [round]);

  const flip = (index: number) => {
    const card = cards[index];
    if (busy.current || over || cleared || card.matched || open.includes(index)) return;
    sfx.play('flip');
    const nowOpen = [...open, index];
    setOpen(nowOpen);
    if (nowOpen.length < 2) return;

    busy.current = true;
    const [a, b] = nowOpen;
    if (cards[a].face === cards[b].face) {
      window.setTimeout(() => {
        const next = cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setCards(next);
        setOpen([]);
        sfx.play('match');
        addScore(10 + Math.min(20, combo * 5));
        setCombo((value) => value + 1);
        busy.current = false;
        if (next.every((c) => c.matched)) {
          setCleared(true);
          sfx.play('win');
          addScore(Math.ceil(timeLeft * 1.5));
          window.setTimeout(nextRound, 1100);
        }
      }, 260);
    } else {
      setCombo(0);
      window.setTimeout(() => {
        setOpen([]);
        busy.current = false;
      }, MISMATCH_MS);
    }
  };

  const timeRatio = timeLeft / config.time;

  return (
    <div className="flex h-full flex-col items-center gap-3 px-3 pt-2 pb-4">
      <div className="font-rounded flex w-full max-w-md items-center gap-3 text-sm font-black text-stone-600">
        <span className="rounded-full bg-white px-3 py-1 shadow-[0_3px_0_rgba(120,96,140,0.12)]">
          Ronda {round + 1}
        </span>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white shadow-inner">
          <div
            data-memory-time
            className={`h-full rounded-full transition-[width] duration-100 ${timeRatio < 0.25 ? 'bg-[#FF5A6A]' : 'bg-[linear-gradient(90deg,#B8A2FF,#8C6DF0)]'}`}
            style={{ width: `${timeRatio * 100}%` }}
          />
        </div>
        <span className="w-10 text-right tabular-nums">{Math.ceil(timeLeft)}s</span>
      </div>
      {combo > 1 && !cleared && (
        <p key={combo} className="font-rounded animate-pop-in text-sm font-black text-[#8C6DF0]">
          ¡Racha ×{combo}!
        </p>
      )}
      {cleared && (
        <p className="font-rounded animate-pop-in text-lg font-black text-emerald-500">
          ¡Ronda completada!
        </p>
      )}
      <div
        className="grid w-full flex-1 content-center gap-2"
        style={{
          gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
          maxWidth: `min(100%, calc((100dvh - 260px) / ${cards.length / config.cols} * ${config.cols}))`,
        }}
      >
        {cards.map((card, index) => {
          const shown = card.matched || open.includes(index);
          return (
            <button
              key={`${round}-${card.key}`}
              type="button"
              data-card={card.face}
              data-shown={shown}
              aria-label={shown ? `Carta: ${card.face}` : 'Carta tapada'}
              onClick={() => flip(index)}
              className="aspect-square [perspective:600px]"
              disabled={card.matched}
            >
              <span
                className={`relative block size-full transition-transform duration-300 [transform-style:preserve-3d] ${shown ? '[transform:rotateY(180deg)]' : ''}`}
              >
                <span className="absolute inset-0 grid place-items-center rounded-2xl bg-[linear-gradient(160deg,#B8A2FF,#8C6DF0)] shadow-[0_4px_0_#6B4FD0] [backface-visibility:hidden]">
                  <svg viewBox="0 0 32 32" className="size-1/2 text-white/80" aria-hidden="true">
                    <circle cx="16" cy="19" r="6" fill="currentColor" />
                    <circle cx="9" cy="12" r="3" fill="currentColor" />
                    <circle cx="16" cy="9" r="3" fill="currentColor" />
                    <circle cx="23" cy="12" r="3" fill="currentColor" />
                  </svg>
                </span>
                <span
                  className={`absolute inset-0 grid place-items-center rounded-2xl bg-white shadow-[0_4px_0_rgba(120,96,140,0.18)] [backface-visibility:hidden] [transform:rotateY(180deg)] ${card.matched ? 'ring-4 ring-emerald-300' : ''}`}
                >
                  <FoodArt id={card.face} className="size-3/4" />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
