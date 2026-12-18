/** Recursos de los personajes (servidos desde public/assets/character/). */
const CHARACTER_DIR = `${import.meta.env.BASE_URL}assets/character/`;

export type CharacterVariantId = 'gatito' | 'barbudo';

export interface CharacterVariant {
  id: CharacterVariantId;
  /** Nombre en el selector. */
  label: string;
  modelUrl: string;
  /** Imagen 2D (respaldo sin WebGL, pantallas de acceso y selector). */
  imageUrl: string;
}

/**
 * Figuras disponibles. Todas siguen el mismo contrato de nombres del GLB (`Gatito`, `Cuerpo`,
 * `Ojo_D/I`, `Iris_D/I`, `Pupila_D/I`, `Parpado_D/I`, `Boca` con morphs `Abierta`/`O`/`Triste` y
 * los clips `Respirar`, `Parpadeo`, `Comer`…); las piezas opcionales (orejas, bigotes, pelo,
 * barba, cejas, pendiente) se usan si existen.
 */
export const CHARACTER_VARIANTS: readonly CharacterVariant[] = [
  {
    id: 'gatito',
    label: 'Gatito',
    modelUrl: `${CHARACTER_DIR}personaje.glb`,
    imageUrl: `${CHARACTER_DIR}personaje.png`,
  },
  {
    id: 'barbudo',
    label: 'Barbudo',
    modelUrl: `${CHARACTER_DIR}barbudo.glb`,
    imageUrl: `${CHARACTER_DIR}barbudo.webp`,
  },
];

export const DEFAULT_CHARACTER_VARIANT: CharacterVariant = CHARACTER_VARIANTS[0];

export function getCharacterVariant(id: string | null | undefined): CharacterVariant {
  return CHARACTER_VARIANTS.find((variant) => variant.id === id) ?? DEFAULT_CHARACTER_VARIANT;
}

/**
 * Decodificador Draco servido por la propia app (copiado por scripts/copy-draco.mjs) y precacheado
 * por el service worker: el modelo comprimido carga también sin conexión.
 */
export const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;
