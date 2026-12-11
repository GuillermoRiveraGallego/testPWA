/**
 * Configuración general de la aplicación.
 *
 * Este módulo no depende del DOM: lo importan tanto la app (navegador) como `vite.config.ts` (Node)
 * para que nombre, colores y base path tengan una única fuente de verdad.
 */

/** Ruta pública bajo la que se sirve la app. GitHub Pages: https://<usuario>.github.io/testPWA/ */
export const DEFAULT_BASE_PATH = '/testPWA/';

/** Nombre visible de la app (manifest, pantalla de inicio y pantalla de acceso). */
export const APP_NAME = 'mysterPou';
export const APP_SHORT_NAME = 'mysterPou';
export const APP_DESCRIPTION = 'Mascota virtual 3D.';
export const APP_LANG = 'es';

/** Colores de la interfaz. `background` debe coincidir con el fondo de la escena (styles/index.css). */
export const APP_COLORS = {
  background: '#efebe6',
  theme: '#efebe6',
} as const;
