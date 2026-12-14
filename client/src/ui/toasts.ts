/** Avisos breves en la parte alta de la pantalla (sin conexión, sin monedas, compras…). */

export type ToastTone = 'info' | 'success' | 'warning';

export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

const DURATION_MS = 2600;
const MAX_TOASTS = 3;

let toasts: readonly Toast[] = [];
let nextId = 1;
const timers = new Map<number, number>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function scheduleRemoval(id: number) {
  window.clearTimeout(timers.get(id));
  timers.set(
    id,
    window.setTimeout(() => {
      timers.delete(id);
      toasts = toasts.filter((item) => item.id !== id);
      emit();
    }, DURATION_MS),
  );
}

export const toastStore = {
  show(text: string, tone: ToastTone = 'info') {
    // El mismo aviso repetido no se apila: el que ya se ve vuelve a aparecer (con su animación),
    // así cada toque del jugador tiene respuesta visible.
    const existing = toasts.find((toast) => toast.text === text);
    if (existing) {
      window.clearTimeout(timers.get(existing.id));
      timers.delete(existing.id);
      toasts = toasts.filter((item) => item.id !== existing.id);
    }
    const toast = { id: nextId++, text, tone };
    const dropped = toasts.slice(0, Math.max(0, toasts.length - (MAX_TOASTS - 1)));
    for (const old of dropped) {
      window.clearTimeout(timers.get(old.id));
      timers.delete(old.id);
    }
    toasts = [...toasts.slice(-(MAX_TOASTS - 1)), toast];
    emit();
    scheduleRemoval(toast.id);
  },
  getToasts: () => toasts,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
