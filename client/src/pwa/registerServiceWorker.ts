import { registerSW } from 'virtual:pwa-register';

/** Cada cuánto se comprueba si hay un despliegue nuevo mientras la app sigue abierta. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registra el service worker (solo en producción).
 *
 * Con `registerType: 'autoUpdate'` el nuevo service worker se instala, toma el control y la página
 * se recarga sola. Para que la app instalada se entere de un despliegue nuevo se comprueba:
 * - al abrirla (registro),
 * - al volver a primer plano (en iOS una PWA puede pasar días "abierta" en segundo plano),
 * - y periódicamente mientras está visible.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  registerSW({
    immediate: true,
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = async () => {
        if (registration.installing || !navigator.onLine) return;
        try {
          // Evita la caché HTTP de GitHub Pages al consultar si sw.js ha cambiado.
          const response = await fetch(swUrl, { cache: 'no-store' });
          if (response.ok) await registration.update();
        } catch {
          // Sin conexión o servidor no disponible: se reintentará más tarde.
        }
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkForUpdate();
      });
      window.setInterval(() => {
        if (document.visibilityState === 'visible') void checkForUpdate();
      }, UPDATE_CHECK_INTERVAL_MS);
    },
    onRegisterError(error) {
      console.error('No se pudo registrar el service worker.', error);
    },
  });
}
