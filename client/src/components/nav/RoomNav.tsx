import { memo, type CSSProperties } from 'react';
import { ROOMS, type RoomId } from '../../game/rooms';

interface RoomNavProps {
  active: RoomId;
  onChange: (room: RoomId) => void;
}

/**
 * Navegación inferior: cinco botones grandes, cada habitación con su color. El activo se eleva,
 * se rellena con su color y resalta su nombre.
 */
export const RoomNav = memo(function RoomNav({ active, onChange }: RoomNavProps) {
  return (
    <nav aria-label="Habitaciones" className="relative z-30 px-3 pt-1 pb-2">
      <ul className="mx-auto flex max-w-xl items-end justify-between rounded-[30px] bg-white/90 px-1.5 pt-3 pb-2 shadow-[0_-3px_0_rgba(255,255,255,0.7)_inset,0_6px_0_rgba(120,96,140,0.14),0_16px_30px_-14px_rgba(70,50,90,0.5)]">
        {ROOMS.map((room) => {
          const isActive = room.id === active;
          const colors = {
            '--room': room.color,
            '--room-dark': room.dark,
            '--room-soft': room.soft,
          } as CSSProperties;
          return (
            <li key={room.id} className="flex min-w-0 flex-1 justify-center">
              <button
                type="button"
                onClick={() => onChange(room.id)}
                aria-current={isActive ? 'page' : undefined}
                style={colors}
                className="group flex w-full max-w-20 flex-col items-center gap-1.5 rounded-2xl outline-none"
              >
                <span
                  className={`grid size-[52px] place-items-center rounded-[18px] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-focus-visible:ring-4 group-focus-visible:ring-[var(--room-soft)] group-active:scale-90 ${
                    isActive
                      ? '-translate-y-2 bg-[linear-gradient(180deg,var(--room),var(--room-dark))] shadow-[0_5px_0_var(--room-dark),0_14px_18px_-8px_var(--room)]'
                      : 'bg-[var(--room-soft)] shadow-[0_3px_0_rgba(80,60,100,0.10)]'
                  }`}
                >
                  <room.Icon
                    className={`size-7 transition-transform duration-300 ${isActive ? 'scale-110 text-white [--icon-detail:var(--room-dark)]' : 'text-[var(--room)]'}`}
                  />
                </span>
                <span
                  className={`font-rounded max-w-full truncate text-[11px] leading-none font-extrabold transition-colors ${
                    isActive ? 'text-[var(--room-dark)]' : 'text-stone-500'
                  }`}
                >
                  {room.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
});
