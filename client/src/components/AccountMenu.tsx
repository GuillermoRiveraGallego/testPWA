import { useState } from 'react';
import { useAuth } from '../auth';

/** Nombre visible del jugador. De momento es su correo (todavía no hay perfiles). */
function displayName(metadata: Record<string, unknown> | undefined, email: string | undefined) {
  const name = metadata?.full_name ?? metadata?.name;
  return typeof name === 'string' && name.trim() ? name.trim() : (email ?? 'Jugador');
}

/** Botón discreto de la cuenta (esquina superior derecha) con el cierre de sesión. */
export function AccountMenu() {
  const { user, online, verified, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const name = user ? displayName(user.user_metadata, user.email) : 'Jugador';
  const initial = name.charAt(0).toUpperCase();
  const status = !online ? 'Sin conexión' : verified ? 'Conectado' : 'Comprobando la sesión…';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="absolute top-3 right-3 z-20">
      <button
        type="button"
        aria-label="Cuenta"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="font-rounded flex size-11 items-center justify-center rounded-full border border-white/70 bg-white/70 text-lg font-black text-stone-700 shadow-md backdrop-blur-sm active:scale-95"
      >
        {initial}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Cerrar menú"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Cuenta"
            className="absolute top-13 right-0 z-20 w-64 rounded-3xl border border-white/80 bg-white/95 p-4 text-left shadow-xl backdrop-blur"
          >
            <p className="font-rounded truncate text-base font-bold text-stone-800">{name}</p>
            {user?.email && name !== user.email && (
              <p className="truncate text-sm text-stone-500">{user.email}</p>
            )}
            <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-stone-500">
              <span
                className={`size-2 rounded-full ${!online ? 'bg-amber-500' : verified ? 'bg-emerald-500' : 'bg-stone-400'}`}
              />
              {status}
            </p>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="font-rounded mt-4 h-11 w-full rounded-full bg-stone-800 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60"
            >
              {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
