/**
 * Canal de eventos de la mascota entre la interfaz (React DOM) y la escena 3D, sin pasar por el
 * estado de React: así un cambio de habitación o un corazón no vuelve a renderizar el Canvas.
 */
export type PetEvent =
  /** El jugador ha cambiado de habitación: la mascota reacciona. */
  | { type: 'room-change' }
  /** Corazón al tocar o acariciar a la mascota (coordenadas de pantalla). */
  | { type: 'heart'; x: number; y: number };

type Listener = (event: PetEvent) => void;

const listeners = new Set<Listener>();

export const petEvents = {
  emit(event: PetEvent) {
    for (const listener of listeners) listener(event);
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
