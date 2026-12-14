/**
 * Artículo que se está probando en la tienda (sin comprarlo): la mascota lo lleva puesto o la
 * habitación se ve con él mientras dura la vista previa. Solo es visual; no se guarda.
 */
let previewId: string | null = null;
const listeners = new Set<() => void>();

export const shopPreview = {
  get: () => previewId,
  set(id: string | null) {
    if (id === previewId) return;
    previewId = id;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
