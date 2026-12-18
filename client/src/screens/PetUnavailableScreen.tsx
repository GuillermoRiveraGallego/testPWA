import { useState } from 'react';
import { useAuth } from '../auth';
import { useCharacterVariant } from '../character/characterChoice';
import { AppShell } from '../components/AppShell';

interface PetUnavailableScreenProps {
  message?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
}

/**
 * No hay copia local de la mascota y no se puede consultar el servidor (p. ej. primera vez en este
 * dispositivo y sin conexión). Se reintenta solo al volver la conexión; también a mano.
 */
export function PetUnavailableScreen({
  message,
  onRetry,
  retrying = false,
}: PetUnavailableScreenProps) {
  const characterImage = useCharacterVariant().imageUrl;
  const { signOut, online } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <AppShell>
      <div
        data-screen="pet-unavailable"
        className="flex h-full flex-col items-center justify-center px-6 text-center text-stone-800"
      >
        <img
          src={characterImage}
          alt=""
          draggable={false}
          className="pointer-events-none h-[clamp(6rem,22vh,11rem)] w-auto object-contain opacity-80 grayscale-[35%]"
        />
        <h1 className="font-rounded mt-4 text-2xl font-black">No hemos podido cargar tu mascota</h1>
        <p className="mt-2 max-w-xs text-base font-medium text-stone-500">
          {message ?? 'Conéctate a internet para cargarla.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying || !online}
            className="font-rounded mt-6 h-13 w-full max-w-xs rounded-2xl bg-amber-400 text-lg font-black text-stone-900 shadow-[0_6px_0_0_rgb(217,119,6)] transition active:translate-y-1 active:shadow-[0_2px_0_0_rgb(217,119,6)] disabled:translate-y-0 disabled:opacity-55"
          >
            {retrying ? 'Cargando…' : 'Reintentar'}
          </button>
        )}
        <button
          type="button"
          disabled={signingOut}
          onClick={() => {
            setSigningOut(true);
            void signOut().finally(() => setSigningOut(false));
          }}
          className="font-rounded mt-4 text-sm font-bold text-stone-500 underline underline-offset-4"
        >
          Cerrar sesión
        </button>
      </div>
    </AppShell>
  );
}
