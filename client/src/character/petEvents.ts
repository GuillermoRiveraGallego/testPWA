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
  /** Cambio de monedas o experiencia concedido por el servidor (para los «+N» del HUD). */
  | { type: 'gain'; kind: 'coins' | 'experience'; amount: number }
  /** Ha subido de nivel. */
  | { type: 'level-up'; level: number; coins: number }
  /** Nuevo ánimo de la mascota según sus necesidades. */
  | { type: 'mood'; mood: PetMood }
  /** Forma del cuerpo según el peso (-1 delgada … 0 normal … 1 muy gordita). */
  | { type: 'shape'; shape: number }
  /** Comida arrastrada: cercanía a la boca (0–1) o null al soltarla. */
  | { type: 'food-near'; proximity: number | null }
  /** Se come la comida (clip «Comer»). */
  | { type: 'eat' }
  /** Rechaza algo (niega con la cabeza). */
  | { type: 'refuse' }
  /** Bocadillo de texto sobre la cabeza. */
  | { type: 'say'; text: string }
  /** Jabón frotando en un punto de la pantalla. */
  | { type: 'soap'; x: number; y: number }
  /** Agua de la ducha en un punto de la pantalla (columna de `radius` px). */
  | { type: 'rinse'; x: number; y: number; radius: number }
  /** Quitar toda la espuma (al salir del baño). */
  | { type: 'foam-clear' }
  /** La escena informa de cuánta espuma hay (bolitas). */
  | { type: 'foam'; count: number }
  /** Suciedad visible (0 limpia … 1 muy sucia). */
  | { type: 'dirt'; amount: number }
  /** Celebración (saltito de alegría). */
  | { type: 'celebrate' }
  /** Duerme o está despierta. */
  | { type: 'sleep'; sleeping: boolean }
  /** Pausar el dibujo 3D (p. ej. mientras se juega a un minijuego a pantalla completa). */
  | { type: 'scene-pause'; paused: boolean }
  /** Accesorios que lleva (o que se está probando en la tienda): ranura → id. */
  | { type: 'equipment'; equipment: Readonly<Record<string, string>> };

type Listener = (event: PetEvent) => void;

const listeners = new Set<Listener>();
const NEUTRAL_MOOD: PetMood = { sad: 0, tired: 0, cheer: 0 };
let currentMood: PetMood = NEUTRAL_MOOD;
let currentShape = 0;
let currentDirt = 0;
let currentSleeping = false;
let scenePaused = false;
let currentEquipment: Readonly<Record<string, string>> = {};

export const petEvents = {
  emit(event: PetEvent) {
    if (event.type === 'mood') currentMood = event.mood;
    if (event.type === 'shape') currentShape = event.shape;
    if (event.type === 'dirt') currentDirt = event.amount;
    if (event.type === 'sleep') currentSleeping = event.sleeping;
    if (event.type === 'scene-pause') scenePaused = event.paused;
    if (event.type === 'equipment') currentEquipment = event.equipment;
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
  /** Última forma del cuerpo publicada. */
  getShape: (): number => currentShape,
  /** Última suciedad publicada. */
  getDirt: (): number => currentDirt,
  /** ¿Duerme? (último estado publicado). */
  getSleeping: (): boolean => currentSleeping,
  /** ¿Está pausada la escena 3D? */
  isScenePaused: (): boolean => scenePaused,
  /** Últimos accesorios publicados. */
  getEquipment: (): Readonly<Record<string, string>> => currentEquipment,
};
