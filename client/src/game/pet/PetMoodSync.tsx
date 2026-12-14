import { useEffect } from 'react';
import { petEvents } from '../../character/petEvents';
import { bodyShapeFromWeight, dirtFromHygiene, moodFromNeeds } from './petMath';
import { usePetState, usePetVitals } from './usePet';

/** Redondeo: evita enviar cambios imperceptibles a la escena 3D. */
const quantize = (value: number, steps = 20) => Math.round(value * steps) / steps;

/**
 * Traduce el estado a lo que muestra la escena 3D (ánimo, forma del cuerpo y suciedad) y se lo
 * pasa por el canal de eventos, sin re-renderizar el lienzo. No pinta nada.
 */
export function PetMoodSync() {
  const vitals = usePetVitals();
  const rules = usePetState().snapshot?.rules.weight;
  const mood = vitals ? moodFromNeeds(vitals.needs) : null;
  const sad = mood ? quantize(mood.sad) : 0;
  const tired = mood ? quantize(mood.tired) : 0;
  const cheer = mood ? quantize(mood.cheer) : 0;
  const shape = vitals && rules ? quantize(bodyShapeFromWeight(vitals.weight, rules), 50) : 0;
  const dirt = vitals ? quantize(dirtFromHygiene(vitals.needs.hygiene)) : 0;
  const sleeping = vitals?.sleeping ?? false;

  useEffect(() => {
    petEvents.emit({ type: 'mood', mood: { sad, tired, cheer } });
  }, [sad, tired, cheer]);

  useEffect(() => {
    petEvents.emit({ type: 'shape', shape });
  }, [shape]);

  useEffect(() => {
    petEvents.emit({ type: 'dirt', amount: dirt });
  }, [dirt]);

  useEffect(() => {
    petEvents.emit({ type: 'sleep', sleeping });
  }, [sleeping]);

  return null;
}
