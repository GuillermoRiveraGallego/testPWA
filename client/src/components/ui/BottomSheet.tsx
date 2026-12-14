import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CloseIcon } from '../icons/GameIcons';

interface BottomSheetProps {
  title: string;
  /** Icono o adorno junto al título. */
  icon?: ReactNode;
  /** Color del título y del borde superior. */
  color?: string;
  onClose: () => void;
  children: ReactNode;
  /** Pie fijo (por ejemplo, las monedas disponibles). */
  footer?: ReactNode;
}

/**
 * Hoja que sube desde abajo (despensa, tienda…). Se cierra tocando fuera, con el botón o con
 * Escape. Respeta las zonas seguras de iOS y Android.
 */
export function BottomSheet({
  title,
  icon,
  color = '#FF8F66',
  onClose,
  children,
  footer,
}: BottomSheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end">
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        onClick={onClose}
        className="backdrop-in absolute inset-0 cursor-default bg-[rgba(60,40,70,0.38)]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="sheet-in relative mx-auto flex max-h-[82dvh] w-full max-w-2xl flex-col rounded-t-[30px] bg-[#FFFDFB] pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_40px_-12px_rgba(70,45,80,0.45)] outline-none"
        style={{ borderTop: `6px solid ${color}` }}
      >
        <div className="flex items-center gap-2 px-5 pt-4 pb-2">
          {icon}
          <h2 id={titleId} className="font-rounded flex-1 text-xl font-black" style={{ color }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid size-10 place-items-center rounded-full bg-stone-100 text-stone-500 transition active:scale-90"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          {children}
        </div>
        {footer && <div className="border-t border-stone-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
