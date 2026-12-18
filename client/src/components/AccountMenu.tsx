import { useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio/sfx';
import { useAuth } from '../auth';
import { CHARACTER_VARIANTS } from '../character/characterAssets';
import { characterChoice, useCharacterVariant } from '../character/characterChoice';
import { SoundIcon } from './icons/GameIcons';

/** Nombre visible del jugador. De momento es su correo (todavía no hay perfiles). */
function displayName(metadata: Record<string, unknown> | undefined, email: string | undefined) {
  const name = metadata?.full_name ?? metadata?.name;
  return typeof name === 'string' && name.trim() ? name.trim() : (email ?? 'Jugador');
}

/** Botón de la cuenta (en la barra superior): sonido, figura de la mascota y cierre de sesión. */
export function AccountMenu() {
  const { user, online, verified, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const muted = useSyncExternalStore(sfx.subscribe, sfx.isMuted);
  const variant = useCharacterVariant();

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
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label="Cuenta"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="font-rounded relative z-20 grid size-10 place-items-center rounded-full bg-[linear-gradient(180deg,#B8A2FF,#8C6DF0)] text-[17px] font-black text-white shadow-[0_3px_0_#6B4FD0,0_10px_20px_-10px_rgba(70,50,90,0.6)] transition active:translate-y-0.5 active:shadow-[0_1px_0_#6B4FD0]"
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
            className="animate-pop-in absolute top-12 right-0 z-20 w-64 rounded-3xl bg-white p-4 text-left shadow-[0_6px_0_rgba(120,96,140,0.16),0_20px_40px_-16px_rgba(70,50,90,0.55)] motion-reduce:animate-none"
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
              role="switch"
              aria-checked={!muted}
              onClick={() => {
                sfx.setMuted(!muted);
                if (muted) sfx.play('tap');
              }}
              className="font-rounded mt-4 flex h-11 w-full items-center gap-2 rounded-2xl bg-stone-100 px-3 text-sm font-bold text-stone-700 transition active:scale-[0.98]"
            >
              <SoundIcon muted={muted} className="size-5 text-[#8C6DF0]" />
              <span className="flex-1 text-left">Sonido</span>
              <span
                className={`relative h-6 w-10 rounded-full transition-colors ${muted ? 'bg-stone-300' : 'bg-[#8C6DF0]'}`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${muted ? 'left-0.5' : 'left-[18px]'}`}
                />
              </span>
            </button>
            <div className="mt-4">
              <p id="account-figure" className="font-rounded mb-2 text-xs font-bold text-stone-500">
                Figura
              </p>
              <div
                role="radiogroup"
                aria-labelledby="account-figure"
                className="grid grid-cols-2 gap-2"
              >
                {CHARACTER_VARIANTS.map((option) => {
                  const selected = option.id === variant.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        if (selected) return;
                        characterChoice.set(option.id);
                        sfx.play('tap');
                      }}
                      className={`font-rounded flex flex-col items-center gap-1 rounded-2xl px-2 pt-2 pb-1.5 text-sm font-bold transition active:scale-[0.97] ${selected ? 'bg-[#F1ECFF] text-[#6B4FD0] ring-2 ring-[#8C6DF0]' : 'bg-stone-100 text-stone-700'}`}
                    >
                      <img
                        src={option.imageUrl}
                        alt=""
                        draggable={false}
                        decoding="async"
                        className="pointer-events-none size-12 object-contain"
                      />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="font-rounded mt-4 h-11 w-full rounded-2xl bg-stone-800 text-sm font-bold text-white shadow-[0_4px_0_#1c1917] transition active:translate-y-0.5 active:shadow-[0_2px_0_#1c1917] disabled:opacity-60"
            >
              {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
