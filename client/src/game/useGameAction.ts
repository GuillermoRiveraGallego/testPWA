import { useCallback } from 'react';
import { toastStore } from '../ui/toasts';
import { actionMessage } from './actionMessages';
import type { ActionOutcome, GameAction } from './pet/PetStore';
import { usePetStore } from './pet/usePet';

/**
 * Ejecuta una acción del juego y avisa al jugador si no se ha podido (sin conexión, sin monedas…).
 * Los motivos listados en `quiet` no muestran aviso (la interfaz los representa de otra forma).
 */
export function useGameAction() {
  const store = usePetStore();
  return useCallback(
    async (action: GameAction, quiet: readonly string[] = []): Promise<ActionOutcome> => {
      const outcome = await store.perform(action);
      if (!outcome.ok && !quiet.includes(outcome.reason)) {
        const message = actionMessage(outcome.reason);
        if (message) toastStore.show(message, outcome.reason === 'offline' ? 'warning' : 'info');
      }
      return outcome;
    },
    [store],
  );
}
