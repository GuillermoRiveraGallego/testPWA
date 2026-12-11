import { useAuth } from '../auth';

/** Aviso discreto cuando no hay conexión: el juego sigue, pero sin operaciones remotas. */
export function ConnectionBadge() {
  const { online } = useAuth();
  if (online) return null;

  return (
    <div
      role="status"
      className="font-rounded absolute top-3 left-3 z-20 flex h-9 items-center gap-2 rounded-full bg-stone-800/80 px-3.5 text-xs font-bold text-white shadow-md backdrop-blur-sm"
    >
      <span className="size-2 rounded-full bg-amber-400" />
      Sin conexión
    </div>
  );
}
