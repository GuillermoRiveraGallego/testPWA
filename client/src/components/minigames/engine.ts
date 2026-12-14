import { useEffect, useRef } from 'react';

/** Lo que recibe cada minijuego. La puntuación la valida y recompensa el servidor al terminar. */
export interface MinigameProps {
  /** Puntuación actual (marcador y para terminar antes de tiempo). */
  onScore: (score: number) => void;
  /** Fin de la partida con la puntuación final. */
  onGameOver: (score: number) => void;
}

/** Último valor de una función en un ref (para usarla dentro de efectos sin re-suscribirse). */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
