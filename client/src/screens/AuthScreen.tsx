import { useState, type FormEvent } from 'react';
import {
  AUTH_NOTICE_MESSAGES,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  useAuth,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
} from '../auth';
import { useCharacterVariant } from '../character/characterChoice';
import { APP_NAME } from '../config/app';
import { AppShell } from '../components/AppShell';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';

type Mode = 'sign-in' | 'sign-up';

const COPY: Record<Mode, { subtitle: string; submit: string; pending: string }> = {
  'sign-in': { subtitle: '¡Tu mascota te echa de menos!', submit: 'Entrar', pending: 'Entrando…' },
  'sign-up': {
    subtitle: 'Crea tu cuenta y adopta a tu mascota',
    submit: 'Crear cuenta',
    pending: 'Creando cuenta…',
  },
};

/** Pantalla de acceso: iniciar sesión o crear cuenta con correo y contraseña. */
export function AuthScreen() {
  const characterImage = useCharacterVariant().imageUrl;
  const { signIn, signUp, online, notice } = useAuth();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  // Los errores de campo se muestran tras el primer intento de envío y se actualizan al escribir.
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const isSignUp = mode === 'sign-up';
  const errors = {
    email: validateEmail(email),
    password: isSignUp ? validatePassword(password) : password ? null : 'Escribe tu contraseña.',
    confirmation: isSignUp ? validatePasswordConfirmation(password, confirmation) : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const unavailable = notice === 'not-configured';

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirmation('');
    setAttempted(false);
    setServerError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setAttempted(true);
    setServerError(null);
    if (hasErrors) return;

    setPending(true);
    const result = await (isSignUp ? signUp : signIn)({ email, password });
    // Si ha ido bien, la app pasa al juego y esta pantalla se desmonta.
    if (!result.ok) {
      setServerError(result.error);
      setPending(false);
    }
  };

  const fieldError = (error: string | null) => (attempted ? error : null);
  const copy = COPY[mode];

  return (
    <AppShell>
      <div
        data-screen="auth"
        className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center px-5 py-6 text-stone-800">
          <header className="flex flex-col items-center text-center">
            <img
              src={characterImage}
              alt=""
              draggable={false}
              decoding="async"
              className="animate-float pointer-events-none h-[clamp(5.5rem,20vh,10rem)] w-auto object-contain motion-reduce:animate-none"
            />
            <h1 className="font-rounded mt-2 text-[clamp(2rem,8vw,2.75rem)] leading-none font-black tracking-tight">
              {APP_NAME}
            </h1>
            <p className="font-rounded mt-2 text-base font-semibold text-stone-500">
              {copy.subtitle}
            </p>
          </header>

          <div className="mt-5 rounded-[2rem] border border-white/80 bg-white/75 p-4 shadow-[0_18px_40px_-18px_rgba(59,50,44,0.35)] backdrop-blur-sm">
            <div
              role="tablist"
              aria-label="Tipo de acceso"
              className="font-rounded grid grid-cols-2 rounded-2xl bg-stone-200/70 p-1 text-sm font-extrabold"
            >
              {(['sign-in', 'sign-up'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab}
                  onClick={() => switchMode(tab)}
                  className={`h-10 rounded-xl transition ${mode === tab ? 'bg-white text-stone-800 shadow-sm' : 'text-stone-500'}`}
                >
                  {tab === 'sign-in' ? 'Entrar' : 'Crear cuenta'}
                </button>
              ))}
            </div>

            {notice && (
              <p
                role="alert"
                className="mt-4 rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900"
              >
                {AUTH_NOTICE_MESSAGES[notice]}
              </p>
            )}

            <form
              noValidate
              onSubmit={(event) => void handleSubmit(event)}
              className="mt-4 space-y-3"
            >
              <TextField
                label="Correo"
                type="email"
                name="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="tu@correo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={fieldError(errors.email)}
              />
              <PasswordField
                label="Contraseña"
                name="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                enterKeyHint={isSignUp ? 'next' : 'go'}
                maxLength={MAX_PASSWORD_LENGTH}
                placeholder={
                  isSignUp ? `Mínimo ${MIN_PASSWORD_LENGTH} caracteres` : 'Tu contraseña'
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                error={fieldError(errors.password)}
              />
              {isSignUp && (
                <PasswordField
                  label="Repite la contraseña"
                  name="password-confirmation"
                  autoComplete="new-password"
                  enterKeyHint="go"
                  maxLength={MAX_PASSWORD_LENGTH}
                  placeholder="La misma otra vez"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  error={fieldError(errors.confirmation)}
                />
              )}

              {serverError && (
                <p
                  role="alert"
                  className="rounded-2xl bg-rose-100 px-4 py-3 text-sm font-semibold text-rose-800"
                >
                  {serverError}
                </p>
              )}

              <button
                type="submit"
                disabled={pending || !online || unavailable}
                className="font-rounded mt-1 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-amber-400 text-lg font-black text-stone-900 shadow-[0_6px_0_0_rgb(217,119,6)] transition active:translate-y-1 active:shadow-[0_2px_0_0_rgb(217,119,6)] disabled:translate-y-0 disabled:opacity-55"
              >
                {pending && (
                  <span className="size-5 animate-spin rounded-full border-[3px] border-stone-900/25 border-t-stone-900" />
                )}
                {pending ? copy.pending : copy.submit}
              </button>
            </form>

            <p className="mt-4 text-center text-sm leading-snug font-medium text-stone-500">
              {!online
                ? 'Sin conexión. Conéctate a internet para entrar.'
                : isSignUp
                  ? 'Guarda bien tu contraseña: de momento no se puede recuperar.'
                  : 'Solo tendrás que entrar una vez en este dispositivo.'}
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
