import { useEffect } from 'react';
import { petEvents } from '../../character/petEvents';
import { moodFromNeeds } from './petMath';
import { usePetNeeds } from './usePet';

/** Redondeo del ánimo: evita enviar cambios imperceptibles a la escena 3D. */
const quantize = (value: number) => Math.round(value * 20) / 20;

/**
 * Traduce las necesidades a ánimo (triste, cansada, alegre) y se lo pasa a la escena 3D por el
 * canal de eventos, sin re-renderizar el lienzo. No pinta nada.
 */
export function PetMoodSync() {
  const needs = usePetNeeds();
  const mood = needs ? moodFromNeeds(needs) : null;
  const sad = mood ? quantize(mood.sad) : 0;
  const tired = mood ? quantize(mood.tired) : 0;
  const cheer = mood ? quantize(mood.cheer) : 0;

  useEffect(() => {
    petEvents.emit({ type: 'mood', mood: { sad, tired, cheer } });
  }, [sad, tired, cheer]);

  return null;
}
