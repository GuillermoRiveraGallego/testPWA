import type { VitePWAOptions } from 'vite-plugin-pwa';
import { APP_COLORS, APP_DESCRIPTION, APP_LANG, APP_NAME, APP_SHORT_NAME } from './app.ts';

/** Tamaño máximo de un fichero precacheado (el modelo GLB con Draco ocupa ~85 KB; el PNG, ~2,3 MB). */
const MAX_PRECACHE_FILE_SIZE = 8 * 1024 * 1024;

/**
 * Configuración de vite-plugin-pwa (manifest + service worker generado con Workbox).
 *
 * Estrategia de actualización: `autoUpdate`. El nuevo service worker se activa en cuanto se descarga
 * (skipWaiting + clientsClaim) y la página se recarga sola. Es seguro mientras la app no tenga
 * estado en memoria que se pueda perder; cuando lo tenga, conviene pasar a `prompt`.
 */
export function createPwaOptions(base: string): Partial<VitePWAOptions> {
  return {
    registerType: 'autoUpdate',
    // El registro se hace a mano en src/pwa/registerServiceWorker.ts para comprobar actualizaciones.
    injectRegister: false,
    // Todo lo que hay en dist ya entra por globPatterns; así no se duplican entradas en la precache.
    includeAssets: [],
    includeManifestIcons: false,
    manifest: {
      id: base,
      name: APP_NAME,
      short_name: APP_SHORT_NAME,
      description: APP_DESCRIPTION,
      lang: APP_LANG,
      dir: 'ltr',
      start_url: base,
      scope: base,
      display: 'standalone',
      orientation: 'portrait',
      background_color: APP_COLORS.background,
      theme_color: APP_COLORS.theme,
      categories: ['games', 'entertainment'],
      icons: [
        { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // Precache completo: tras la primera carga la app (incluidos GLB, PNG y el decodificador
      // Draco en draco/*.js + draco/*.wasm) funciona offline.
      // (el manifest lo añade el propio plugin).
      globPatterns: ['**/*.{js,css,html,png,svg,webp,woff2,glb,wasm}'],
      // Solo los ficheros que Vite genera con hash en el nombre se tratan como inmutables. El resto
      // (p. ej. assets/character/personaje.glb) se versiona por contenido: si cambia el
      // modelo, el service worker descarga la versión nueva en el siguiente despliegue.
      dontCacheBustURLsMatching: /^assets\/[^/]+-[\w-]{8}\.(?:js|css)$/,
      maximumFileSizeToCacheInBytes: MAX_PRECACHE_FILE_SIZE,
      navigateFallback: `${base}index.html`,
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
      // Supabase (API, Auth, Storage…) va SIEMPRE a la red: nunca se cachean datos del jugador
      // ni sesiones. Tampoco se aplica el fallback de navegación a sus URLs.
      runtimeCaching: [
        {
          urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'),
          handler: 'NetworkOnly',
        },
      ],
    },
    devOptions: { enabled: false },
  };
}
