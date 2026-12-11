/** Indicador discreto mientras se descarga el modelo 3D. */
export function LoadingIndicator() {
  return (
    <div className="absolute inset-0 flex items-center justify-center" role="status">
      <span className="sr-only">Cargando…</span>
      <span className="size-10 animate-spin rounded-full border-4 border-stone-400/30 border-t-stone-500/70 motion-reduce:animate-none" />
    </div>
  );
}
