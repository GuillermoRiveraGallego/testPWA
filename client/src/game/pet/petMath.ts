import {
  NEED_IDS,
  type Clock,
  type NeedValues,
  type PetMood,
  type PetRules,
  type PetSnapshot,
  type WeightRules,
} from './petTypes.ts';

/**
 * Cálculos de la mascota en el cliente. Replican las fórmulas del servidor (deterioro lineal y
 * recortado, sueño por tramos, metabolismo) con las MISMAS reglas que devuelve el servidor, solo
 * para mostrar la evolución entre sincronizaciones. El servidor sigue siendo la única fuente de
 * verdad.
 */

const MS_PER_HOUR = 3_600_000;

export function clampNeed(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/**
 * Tiempo transcurrido desde que se recibió el estado.
 *
 * - En la misma sesión se usa el reloj monotónico (cambiar la hora del móvil no le afecta) y, si
 *   el reloj del dispositivo indica más tiempo (p. ej. el móvil estuvo dormido y el monotónico se
 *   pausó), el mayor de los dos.
 * - Restaurado de la copia local (otra sesión) solo queda el reloj del dispositivo.
 *
 * Nunca es negativo. Mover la hora del móvil solo cambia lo que se ve sin conexión; en cuanto hay
 * conexión manda el valor del servidor.
 */
export function elapsedSinceSnapshotMs(snapshot: PetSnapshot, clock: Clock): number {
  const wall = clock.wallNow() - snapshot.receivedAtWallMs;
  if (snapshot.receivedAtMonotonicMs === null) return Math.max(0, wall);
  const monotonic = clock.monotonicNow() - snapshot.receivedAtMonotonicMs;
  return Math.max(0, monotonic, wall);
}

/** Hora estimada del servidor ahora mismo. */
export function estimateServerNowMs(snapshot: PetSnapshot, clock: Clock): number {
  return snapshot.serverNowMs + elapsedSinceSnapshotMs(snapshot, clock);
}

/** Necesidades tras `elapsedMs` de deterioro despierta (`factor` lo frena, p. ej. al dormir). */
export function decayNeeds(
  needs: NeedValues,
  decayPerHour: NeedValues,
  elapsedMs: number,
  factor = 1,
): NeedValues {
  const hours = Math.max(0, elapsedMs) / MS_PER_HOUR;
  const result = {} as NeedValues;
  for (const id of NEED_IDS) result[id] = clampNeed(needs[id] - decayPerHour[id] * factor * hours);
  return result;
}

/** Peso tras `elapsedMs` de metabolismo (nunca sube, nunca baja del mínimo). */
export function decayWeight(weight: number, rules: WeightRules, elapsedMs: number): number {
  const hours = Math.max(0, elapsedMs) / MS_PER_HOUR;
  return Math.max(Math.min(weight, rules.min), weight - rules.lossPerHour * hours);
}

export interface PetVitals {
  needs: NeedValues;
  weight: number;
  sleeping: boolean;
}

/**
 * Estado tras `elapsedMs` (misma fórmula que `private.decayed_pet`):
 * - Despierta: todas las necesidades bajan a su ritmo.
 * - Dormida: la energía sube y el resto baja más despacio; al llenarse la energía se despierta sola
 *   y desde ese momento sigue como despierta.
 */
export function advanceVitals(
  start: PetVitals,
  rules: Pick<PetRules, 'decayPerHour' | 'weight' | 'sleep'>,
  elapsedMs: number,
): PetVitals {
  const elapsed = Math.max(0, elapsedMs);
  const weight = decayWeight(start.weight, rules.weight, elapsed);
  if (!start.sleeping) {
    return { needs: decayNeeds(start.needs, rules.decayPerHour, elapsed), weight, sleeping: false };
  }

  const { energyPerHour, decayFactor } = rules.sleep;
  const hoursToFull =
    energyPerHour > 0 ? Math.max(0, 100 - start.needs.energy) / energyPerHour : Infinity;
  const asleepMs = Math.min(elapsed, hoursToFull * MS_PER_HOUR);
  const asleep = decayNeeds(start.needs, rules.decayPerHour, asleepMs, decayFactor);
  asleep.energy = clampNeed(start.needs.energy + (energyPerHour * asleepMs) / MS_PER_HOUR);
  if (elapsed <= asleepMs) return { needs: asleep, weight, sleeping: true };
  // Se ha despertado sola con la energía llena.
  return {
    needs: decayNeeds(asleep, rules.decayPerHour, elapsed - asleepMs),
    weight,
    sleeping: false,
  };
}

/** Estado actual estimado a partir del último estado del servidor. */
export function projectVitals(snapshot: PetSnapshot, clock: Clock): PetVitals {
  return advanceVitals(
    {
      needs: snapshot.pet.needs,
      weight: snapshot.pet.weight,
      sleeping: snapshot.pet.sleepingSinceMs !== null,
    },
    snapshot.rules,
    elapsedSinceSnapshotMs(snapshot, clock),
  );
}

/** Necesidades actuales estimadas a partir del último estado del servidor. */
export function projectNeeds(snapshot: PetSnapshot, clock: Clock): NeedValues {
  return projectVitals(snapshot, clock).needs;
}

/**
 * ¿Es `next` más reciente que `current`? Las respuestas pueden llegar desordenadas (varias
 * peticiones, pestañas o dispositivos): la revisión manda y, a igual revisión, la hora del servidor.
 */
export function isSnapshotNewer(
  next: Pick<PetSnapshot, 'pet' | 'serverNowMs'>,
  current: Pick<PetSnapshot, 'pet' | 'serverNowMs'>,
): boolean {
  if (next.pet.id !== current.pet.id) return true;
  if (next.pet.revision !== current.pet.revision) return next.pet.revision > current.pet.revision;
  return next.serverNowMs >= current.serverNowMs;
}

/** Milisegundos (hora del servidor) hasta que acariciar vuelva a dar recompensa. */
export function petRewardRemainingMs(snapshot: PetSnapshot, clock: Clock): number {
  const availableAt = snapshot.petRewardAvailableAtMs;
  if (availableAt === null) return 0;
  return Math.max(0, availableAt - estimateServerNowMs(snapshot, clock));
}

// ---------------------------------------------------------------------------------------------
// Peso
// ---------------------------------------------------------------------------------------------

export type WeightStatus = 'thin' | 'fit' | 'chubby' | 'fat';

/** Márgenes (kg) respecto al peso de referencia para cada aspecto. */
export const WEIGHT_STATUS_MARGINS = { thinBelow: 1, chubbyAbove: 1.5, fatAbove: 4 } as const;

export function weightStatus(weight: number, rules: WeightRules): WeightStatus {
  const m = WEIGHT_STATUS_MARGINS;
  if (weight < rules.ideal - m.thinBelow) return 'thin';
  if (weight <= rules.ideal + m.chubbyAbove) return 'fit';
  if (weight <= rules.ideal + m.fatAbove) return 'chubby';
  return 'fat';
}

/**
 * Forma del cuerpo según el peso, de -1 (en el mínimo) a 1 (en el máximo); 0 en el peso de
 * referencia. La escena 3D la usa para ensanchar o estrechar el cuerpo.
 */
export function bodyShapeFromWeight(weight: number, rules: WeightRules): number {
  if (weight >= rules.ideal) {
    const range = rules.max - rules.ideal;
    return range > 0 ? Math.min(1, (weight - rules.ideal) / range) : 0;
  }
  const range = rules.ideal - rules.min;
  return range > 0 ? -Math.min(1, (rules.ideal - weight) / range) : 0;
}

// ---------------------------------------------------------------------------------------------
// Suciedad
// ---------------------------------------------------------------------------------------------

/** Higiene a la que empiezan a verse manchas y a la que la suciedad es máxima. */
export const DIRT_THRESHOLDS = { start: 60, full: 10 } as const;

/** Suciedad visible (0–1) según la higiene. */
export function dirtFromHygiene(hygiene: number): number {
  const { start, full } = DIRT_THRESHOLDS;
  return Math.min(1, Math.max(0, (start - hygiene) / (start - full)));
}

// ---------------------------------------------------------------------------------------------
// Ánimo
// ---------------------------------------------------------------------------------------------

/**
 * Umbrales de ánimo (necesidades de 0 a 100). Solo afectan a las expresiones de la mascota.
 * - Triste: la felicidad baja de `sadStart`; tristeza máxima en `sadFull`.
 * - Cansada: la energía baja de `tiredStart`; cansancio máximo en `tiredFull`.
 * - Alegre: todas las necesidades por encima de `cheerStart`; máxima con media `cheerFull`.
 */
export const MOOD_THRESHOLDS = {
  sadStart: 40,
  sadFull: 15,
  tiredStart: 35,
  tiredFull: 10,
  cheerStart: 70,
  cheerFull: 90,
} as const;

const ramp = (value: number, start: number, full: number) =>
  Math.min(1, Math.max(0, (start - value) / (start - full)));

export function moodFromNeeds(needs: NeedValues): PetMood {
  const t = MOOD_THRESHOLDS;
  const sad = ramp(needs.happiness, t.sadStart, t.sadFull);
  const tired = ramp(needs.energy, t.tiredStart, t.tiredFull);
  const lowest = Math.min(...NEED_IDS.map((id) => needs[id]));
  const average = NEED_IDS.reduce((sum, id) => sum + needs[id], 0) / NEED_IDS.length;
  const cheer =
    lowest >= t.cheerStart && sad === 0 && tired === 0
      ? Math.min(1, Math.max(0, (average - t.cheerStart) / (t.cheerFull - t.cheerStart)))
      : 0;
  return { sad, tired, cheer };
}
