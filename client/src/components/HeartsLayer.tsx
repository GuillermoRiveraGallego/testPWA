import { useEffect, useRef } from 'react';
import { petEvents } from '../character/petEvents';

const HEART_SVG =
  '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16 27.6S3.6 20.4 3.6 11.9C3.6 7.6 6.9 4.4 10.9 4.4c2.2 0 4 1 5.1 2.7 1.1-1.7 2.9-2.7 5.1-2.7 4 0 7.3 3.2 7.3 7.5 0 8.5-12.4 15.7-12.4 15.7z"/></svg>';

/** Máximo de corazones a la vez (evita acumular nodos si se acaricia sin parar). */
const MAX_HEARTS = 10;

/**
 * Corazones que flotan al tocar o acariciar a la mascota. Se crean directamente en el DOM (sin
 * estado de React) y se eliminan solos al terminar su animación.
 */
export function HeartsLayer() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      petEvents.subscribe((event) => {
        const layer = layerRef.current;
        if (event.type !== 'heart' || !layer || layer.childElementCount >= MAX_HEARTS) return;
        const bounds = layer.getBoundingClientRect();
        const heart = document.createElement('span');
        heart.className = 'pet-heart';
        heart.innerHTML = HEART_SVG;
        heart.style.left = `${event.x - bounds.left}px`;
        heart.style.top = `${event.y - bounds.top}px`;
        heart.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 50)}px`);
        heart.addEventListener('animationend', () => heart.remove(), { once: true });
        layer.appendChild(heart);
      }),
    [],
  );

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
    />
  );
}
