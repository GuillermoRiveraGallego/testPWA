import type { ButtonHTMLAttributes, CSSProperties } from 'react';

/** Colores de los botones «con volumen»: arriba, abajo y sombra inferior. */
const TONES = {
  green: ['#5FDCA6', '#25B57B', '#1C9D69'],
  orange: ['#FFB083', '#FF8F66', '#D9643B'],
  blue: ['#7CD3F7', '#3DB6EE', '#1E8FBF'],
  purple: ['#B8A2FF', '#8C6DF0', '#6B4FD0'],
  pink: ['#FF9EC4', '#FF6FA8', '#D94C86'],
  indigo: ['#93A2F4', '#6F82E6', '#4A5CC4'],
  white: ['#FFFFFF', '#F6F1F8', '#D8CFE0'],
} as const;

export type ButtonTone = keyof typeof TONES;

interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ButtonTone;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: 'h-9 rounded-xl px-3 text-[13px]',
  md: 'h-11 rounded-2xl px-4 text-sm',
  lg: 'h-14 rounded-[20px] px-6 text-base',
};

/** Botón del juego: degradado, sombra inferior que se «hunde» al pulsar. */
export function GameButton({
  tone = 'green',
  size = 'md',
  className = '',
  style,
  type = 'button',
  ...props
}: GameButtonProps) {
  const [top, bottom, shadow] = TONES[tone];
  const light = tone === 'white';
  return (
    <button
      type={type}
      {...props}
      style={
        {
          '--btn-top': top,
          '--btn-bottom': bottom,
          '--btn-shadow': shadow,
          ...style,
        } as CSSProperties
      }
      className={`font-rounded inline-flex items-center justify-center gap-1.5 font-black whitespace-nowrap transition select-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZES[size]} ${
        light ? 'text-stone-700' : 'text-white'
      } bg-[linear-gradient(180deg,var(--btn-top),var(--btn-bottom))] shadow-[0_4px_0_var(--btn-shadow)] enabled:active:translate-y-[3px] enabled:active:shadow-[0_1px_0_var(--btn-shadow)] ${className}`}
    />
  );
}
