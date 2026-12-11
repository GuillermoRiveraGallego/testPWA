import type { ComponentType } from 'react';
import {
  BathIcon,
  BedroomIcon,
  GamesIcon,
  KitchenIcon,
  ShopIcon,
  type IconProps,
} from '../components/icons/GameIcons';

export type RoomId = 'kitchen' | 'bathroom' | 'games' | 'bedroom' | 'shop';

/** Identidad visual de cada habitación (navegación, título y fondo). */
export interface Room {
  id: RoomId;
  name: string;
  Icon: ComponentType<IconProps>;
  /** Color principal (botón activo, iconos). */
  color: string;
  /** Tono oscuro (sombras con volumen, texto). */
  dark: string;
  /** Tono suave (fondos de botón inactivo). */
  soft: string;
}

export const ROOMS: readonly Room[] = [
  {
    id: 'kitchen',
    name: 'Cocina',
    Icon: KitchenIcon,
    color: '#FF8F66',
    dark: '#D9643B',
    soft: '#FFE6DA',
  },
  {
    id: 'bathroom',
    name: 'Baño',
    Icon: BathIcon,
    color: '#45BBE8',
    dark: '#1E8FBF',
    soft: '#DDF4FD',
  },
  {
    id: 'games',
    name: 'Juegos',
    Icon: GamesIcon,
    color: '#A07CF2',
    dark: '#7553D1',
    soft: '#EEE6FF',
  },
  {
    id: 'bedroom',
    name: 'Dormitorio',
    Icon: BedroomIcon,
    color: '#6F82E6',
    dark: '#4A5CC4',
    soft: '#E2E6FF',
  },
  {
    id: 'shop',
    name: 'Tienda',
    Icon: ShopIcon,
    color: '#36C48C',
    dark: '#1C9D69',
    soft: '#DBF7EA',
  },
];

export const DEFAULT_ROOM: RoomId = 'kitchen';

export const getRoom = (id: RoomId): Room => ROOMS.find((room) => room.id === id) ?? ROOMS[0];
