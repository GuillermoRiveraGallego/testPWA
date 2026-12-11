/** Rutas de los recursos del personaje (servidos desde public/assets/character/). */
const CHARACTER_DIR = `${import.meta.env.BASE_URL}assets/character/`;

export const CHARACTER_MODEL_URL = `${CHARACTER_DIR}personaje.glb`;
export const CHARACTER_IMAGE_URL = `${CHARACTER_DIR}personaje.png`;

/**
 * Decodificador Draco servido por la propia app (copiado por scripts/copy-draco.mjs) y precacheado
 * por el service worker: el modelo comprimido carga también sin conexión.
 */
export const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;
