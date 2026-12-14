import type { ReactNode } from 'react';
import type { ItemCategory } from '../../game/catalog/CatalogStore';
import { AccessoryArt } from '../../game/items/accessoryArt';
import { DecorArt } from '../../rooms/RoomDecor';
import { BasketIcon, BedroomIcon } from '../icons/GameIcons';

/** Secciones de la tienda. */
export const SHOP_TABS: { id: ItemCategory; label: string; icon: ReactNode }[] = [
  { id: 'food', label: 'Comida', icon: <BasketIcon className="size-6" /> },
  {
    id: 'accessory',
    label: 'Accesorios',
    icon: <AccessoryArt id="crown_gold" className="size-7" />,
  },
  { id: 'decoration', label: 'Decoración', icon: <DecorArt id="deco_plant" className="size-6" /> },
  { id: 'room_style', label: 'Habitaciones', icon: <BedroomIcon className="size-6" /> },
];
