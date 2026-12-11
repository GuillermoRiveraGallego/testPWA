import type { CSSProperties } from 'react';
import { getRoom, type RoomId } from '../game/rooms';

/** Cartel con el nombre de la habitación; aparece con un pequeño rebote al cambiar. */
export function RoomTitle({ room }: { room: RoomId }) {
  const { name, Icon, color, dark } = getRoom(room);
  return (
    <div className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2">
      <div
        key={room}
        className="animate-pop-in font-rounded flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-black text-white shadow-[0_3px_0_var(--room-dark)] motion-reduce:animate-none"
        style={{ background: color, '--room-dark': dark } as CSSProperties}
      >
        <Icon className="size-[18px]" />
        {name}
      </div>
    </div>
  );
}
