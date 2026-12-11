import type { NeedId, PetMood } from '../game/pet/petTypes';

/**
 * Canal de eventos de la mascota entre la interfaz (React DOM), la lógica del juego y la escena 3D,
 * sin pasar por el estado de React: así un cambio de habitación, un corazón o un cambio de ánimo
 * no vuelven a renderizar el Canvas.
 */
export type PetEvent =
  /** El jugador ha cambiado de habitación: la mascota reacciona. */
  | { type: 'room-change' }
  /** Corazón al tocar o acariciar a la mascota (coordenadas de pantalla). */
  | { type: 'heart'; x: number; y: number }
  /** El jugador ha acariciado a la mascota un rato (la escena lo detecta). */
  | { type: 'petted' }
  /** El servidor ha concedido una recompensa en una necesidad. */
  | { type: 'reward'; need: NeedId; amount: number }
  /** Nuevo ánimo de la mascota según sus necesidades. */
  | { type: 'mood'; mood: PetMood };

type Listener = (event: PetEvent) => void;

const listeners = new Set<Listener>();
const NEUTRAL_MOOD: PetMood = { sad: 0, tired: 0, cheer: 0 };
let currentMood: PetMood = NEUTRAL_MOOD;

export const petEvents = {
  emit(event: PetEvent) {
    if (event.type === 'mood') currentMood = event.mood;
    for (const listener of listeners) listener(event);
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Último ánimo publicado (la escena lo lee al montarse). */
  getMood: (): PetMood => currentMood,
};
