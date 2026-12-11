import { useAuth } from '../auth';

/** Aviso discreto cuando no hay conexión: el juego sigue, pero sin operaciones remotas. */
export function ConnectionBadge() {
  const { online } = useAuth();
  if (online) return null;

  return (
    <div
      role="status"
      className="font-rounded absolute top-12 left-1/2 z-20 flex h-8 -translate-x-1/2 items-center gap-2 rounded-full bg-stone-800/85 px-3.5 text-xs font-bold text-white shadow-[0_3px_0_rgba(0,0,0,0.2)]"
    >
      <span className="size-2 rounded-full bg-amber-400" />
      Sin conexión
    </div>
  );
}
