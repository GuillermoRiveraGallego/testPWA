/**
 * Bloquea el zoom accidental en iOS Safari, que ignora `user-scalable=no` y `touch-action` en
 * algunos casos (pellizco y doble toque). En Android basta con el meta viewport y el CSS.
 */
const FORM_CONTROLS = 'input, textarea, select, button, label, a';

export function preventBrowserGestures() {
  const preventDefault = (event: Event) => event.preventDefault();

  // Gestos de pellizco propios de WebKit.
  document.addEventListener('gesturestart', preventDefault, { passive: false });
  document.addEventListener('gesturechange', preventDefault, { passive: false });

  // Doble toque para hacer zoom. Los controles de formulario quedan fuera (usan
  // `touch-action: manipulation`, que ya evita el zoom) para no anular toques rápidos en ellos.
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (event) => {
      if (event.target instanceof Element && event.target.closest(FORM_CONTROLS)) return;
      const now = event.timeStamp;
      if (now - lastTouchEnd < 300) event.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false },
  );
}
