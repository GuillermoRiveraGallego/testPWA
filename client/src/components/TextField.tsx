import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  /** Mensaje de error del campo (se muestra debajo y se anuncia a lectores de pantalla). */
  error?: string | null;
  /** Elemento a la derecha dentro del campo (p. ej. mostrar contraseña). */
  trailing?: ReactNode;
}

/**
 * Campo de texto con etiqueta y error. Texto de 16 px para que iOS no haga zoom al enfocarlo.
 */
export function TextField({ label, error, trailing, className, ...inputProps }: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="font-rounded mb-1.5 block pl-1 text-sm font-bold text-stone-600"
      >
        {label}
      </label>
      <div
        className={`flex items-center rounded-2xl border-2 bg-white pr-1 transition focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-200/60 ${error ? 'border-rose-300' : 'border-stone-200'}`}
      >
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="font-rounded h-13 min-w-0 flex-1 rounded-2xl bg-transparent px-4 text-base font-semibold text-stone-800 outline-none placeholder:font-medium placeholder:text-stone-400"
          {...inputProps}
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 pl-1 text-sm font-semibold text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
