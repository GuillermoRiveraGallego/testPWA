/**
 * Partículas ligeras en el DOM (migas, burbujas, estrellas, confeti…). Se crean en una capa fija,
 * se animan con CSS (clase `.fx`) y se borran solas al acabar. Hay un máximo a la vez para no
 * cargar los móviles; con «reducir movimiento» no se crean.
 */

const MAX_PARTICLES = 60;
let layer: HTMLElement | null = null;
const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** La capa la registra `ParticleLayer` al montarse. */
export function setParticleLayer(element: HTMLElement | null) {
  layer = element;
}

export interface BurstOptions {
  /** Contenido de cada partícula: texto (emoji/símbolo) o HTML (SVG). */
  html: string | (() => string);
  count?: number;
  /** Tamaño en px. */
  size?: number;
  /** Distancia y dirección: ángulo central (grados, 0 = derecha, -90 = arriba) y apertura. */
  angle?: number;
  spread?: number;
  distance?: [number, number];
  duration?: [number, number];
  /** Caída (las migas y el confeti caen). */
  gravity?: number;
  color?: string | (() => string);
  className?: string;
  /** Giro máximo (grados) durante el vuelo. */
  spin?: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function burst(x: number, y: number, options: BurstOptions) {
  if (!layer || reducedMotion) return;
  const {
    count = 8,
    size = 16,
    angle = -90,
    spread = 120,
    distance = [30, 70],
    duration = [600, 1000],
    gravity = 0,
    spin = 160,
  } = options;
  const bounds = layer.getBoundingClientRect();
  for (let i = 0; i < count && layer.childElementCount < MAX_PARTICLES; i++) {
    const element = document.createElement('span');
    element.className = `fx ${options.className ?? ''}`;
    const html = typeof options.html === 'function' ? options.html() : options.html;
    element.innerHTML = html;
    const direction = ((angle + rand(-spread / 2, spread / 2)) * Math.PI) / 180;
    const travel = rand(distance[0], distance[1]);
    const color = typeof options.color === 'function' ? options.color() : options.color;
    Object.assign(element.style, {
      left: `${x - bounds.left}px`,
      top: `${y - bounds.top}px`,
      width: `${size}px`,
      height: `${size}px`,
      fontSize: `${size}px`,
      lineHeight: '1',
      color: color ?? '',
    });
    element.style.setProperty('--dx', `${Math.cos(direction) * travel}px`);
    element.style.setProperty('--dy', `${Math.sin(direction) * travel + gravity}px`);
    element.style.setProperty('--rot', `${rand(-spin, spin)}deg`);
    element.style.setProperty('--dur', `${rand(duration[0], duration[1])}ms`);
    element.addEventListener('animationend', () => element.remove(), { once: true });
    layer.appendChild(element);
  }
}

/** Forma redonda simple (miga, burbuja, punto de confeti). */
export const dot = (fill: string, ring = false) =>
  `<svg viewBox="0 0 10 10" width="100%" height="100%"><circle cx="5" cy="5" r="${ring ? 4 : 5}" fill="${ring ? 'rgba(255,255,255,0.35)' : fill}" ${ring ? `stroke="${fill}" stroke-width="1"` : ''}/></svg>`;

export const star = (fill: string) =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="${fill}" d="M12 1.8l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9l7.1-.6z"/></svg>`;

const CONFETTI_COLORS = ['#FF6FA8', '#FFC94D', '#7BD66A', '#6FB8FF', '#B8A2FF', '#FF8F66'];
export const confettiColor = () =>
  CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
export const confetti = () =>
  `<svg viewBox="0 0 10 6" width="100%" height="60%"><rect width="10" height="6" rx="1.5" fill="${confettiColor()}"/></svg>`;
