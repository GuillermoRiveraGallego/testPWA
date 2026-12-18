import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { useCharacterVariant } from '../character/characterChoice';
import { AppShell } from '../components/AppShell';
import { TextField } from '../components/TextField';
import { PET_NAME_MAX_LENGTH, validatePetName } from '../game/pet/petName';
import { usePetState, usePetStore } from '../game/pet/usePet';

const SUGGESTIONS = ['Michi', 'Pelusa', 'Bigotes', 'Mysti', 'Nube'];

/** Primera entrada: el jugador adopta a su mascota y elige su nombre. */
export function PetNamingScreen() {
  const characterImage = useCharacterVariant().imageUrl;
  const store = usePetStore();
  const { creating } = usePetState();
  const { online } = useAuth();
  const [name, setName] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const validation = validatePetName(name);
  const length = [...name.trim()].length;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    setServerError(null);
    if (validation || creating) return;
    const result = await store.create(name);
    // Si va bien, la app pasa al juego y esta pantalla se desmonta.
    if (!result.ok) setServerError(result.error);
  };

  return (
    <AppShell>
      <div
        data-screen="naming"
        className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center px-5 py-6 text-stone-800">
          <header className="flex flex-col items-center text-center">
            <img
              src={characterImage}
              alt=""
              draggable={false}
              decoding="async"
              className="animate-float pointer-events-none h-[clamp(6rem,24vh,12rem)] w-auto object-contain motion-reduce:animate-none"
            />
            <h1 className="font-rounded mt-2 text-[clamp(1.9rem,8vw,2.5rem)] leading-none font-black tracking-tight">
              ¡Hola!
            </h1>
            <p className="font-rounded mt-2 text-base font-semibold text-stone-500">
              Soy tu nueva mascota. ¿Cómo me vas a llamar?
            </p>
          </header>

          <form
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
            className="mt-5 rounded-[2rem] border border-white/80 bg-white/75 p-4 shadow-[0_18px_40px_-18px_rgba(59,50,44,0.35)] backdrop-blur-sm"
          >
            <TextField
              label="Nombre"
              name="pet-name"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="done"
              maxLength={PET_NAME_MAX_LENGTH + 10}
              placeholder="Por ejemplo, Michi"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={attempted ? validation : null}
              trailing={
                <span className="pr-3 text-xs font-bold text-stone-400 tabular-nums">
                  {length}/{PET_NAME_MAX_LENGTH}
                </span>
              }
            />

            <div className="mt-3 flex flex-wrap gap-2" aria-label="Sugerencias">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setName(suggestion)}
                  className="font-rounded h-9 rounded-full bg-amber-100 px-3.5 text-sm font-extrabold text-amber-800 shadow-[0_3px_0_#F5D58A] transition active:translate-y-0.5 active:shadow-[0_1px_0_#F5D58A]"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            {serverError && (
              <p
                role="alert"
                className="mt-3 rounded-2xl bg-rose-100 px-4 py-3 text-sm font-semibold text-rose-800"
              >
                {serverError}
              </p>
            )}

            <button
              type="submit"
              disabled={creating || !online}
              className="font-rounded mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-amber-400 text-lg font-black text-stone-900 shadow-[0_6px_0_0_rgb(217,119,6)] transition active:translate-y-1 active:shadow-[0_2px_0_0_rgb(217,119,6)] disabled:translate-y-0 disabled:opacity-55"
            >
              {creating && (
                <span className="size-5 animate-spin rounded-full border-[3px] border-stone-900/25 border-t-stone-900" />
              )}
              {creating ? 'Adoptando…' : '¡Adoptar!'}
            </button>

            <p className="mt-4 text-center text-sm leading-snug font-medium text-stone-500">
              {online
                ? 'Tu mascota se guarda en tu cuenta: podrás cuidarla desde cualquier dispositivo.'
                : 'Sin conexión. Conéctate a internet para adoptar a tu mascota.'}
            </p>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
