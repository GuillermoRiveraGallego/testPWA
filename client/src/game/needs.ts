import type { ComponentType } from 'react';
import {
  EnergyIcon,
  HappinessIcon,
  HungerIcon,
  HygieneIcon,
  type IconProps,
} from '../components/icons/GameIcons';
import type { NeedId } from './pet/petTypes';

/** Presentación de cada necesidad en la barra superior (los valores vienen del servidor). */
export interface NeedInfo {
  id: NeedId;
  label: string;
  Icon: ComponentType<IconProps>;
  color: string;
  soft: string;
}

/** Por debajo de este valor (en %) la necesidad se marca como baja. */
export const LOW_NEED_THRESHOLD = 30;

export const NEEDS: readonly NeedInfo[] = [
  { id: 'hunger', label: 'Hambre', Icon: HungerIcon, color: '#FF9A3D', soft: '#FFEBD6' },
  { id: 'hygiene', label: 'Higiene', Icon: HygieneIcon, color: '#3DB6EE', soft: '#DCF3FD' },
  { id: 'happiness', label: 'Felicidad', Icon: HappinessIcon, color: '#FF6FA8', soft: '#FFE1EE' },
  { id: 'energy', label: 'Energía', Icon: EnergyIcon, color: '#F5B414', soft: '#FFF3CF' },
];
