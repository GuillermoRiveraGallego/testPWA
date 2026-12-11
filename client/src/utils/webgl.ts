/** Comprueba si el navegador puede crear un contexto WebGL (WebGL2 o WebGL1). */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return false;
    // Libera el contexto de prueba: los móviles limitan cuántos contextos puede haber a la vez.
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
