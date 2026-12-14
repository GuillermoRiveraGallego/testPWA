import type { RoomId } from '../game/rooms';
import { BathroomPanel } from './bathroom/BathroomPanel';
import { BedroomPanel } from './bedroom/BedroomPanel';
import { GamesPanel } from './games/GamesPanel';
import { KitchenPanel } from './kitchen/KitchenPanel';
import { ShopPanel } from './shop/ShopPanel';

/** Herramientas de cada habitación, sobre el escenario de la mascota. */
export function RoomPanel({ room }: { room: RoomId }) {
  switch (room) {
    case 'kitchen':
      return <KitchenPanel />;
    case 'bathroom':
      return <BathroomPanel />;
    case 'bedroom':
      return <BedroomPanel />;
    case 'games':
      return <GamesPanel />;
    case 'shop':
      return <ShopPanel />;
  }
}
