/**
 * Bloquea el zoom accidental en iOS Safari, que ignora `user-scalable=no` y `touch-action` en
 * algunos casos (pellizco y doble toque). En Android basta con el meta viewport y el CSS.
 */
export function preventBrowserGestures() {
  const preventDefault = (event: Event) => event.preventDefault();

  // Gestos de pellizco propios de WebKit.
  document.addEventListener('gesturestart', preventDefault, { passive: false });
  document.addEventListener('gesturechange', preventDefault, { passive: false });

  // Doble toque para hacer zoom.
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (event) => {
      const now = event.timeStamp;
      if (now - lastTouchEnd < 300) event.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false },
  );
}
