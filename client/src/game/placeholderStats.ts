import type { ComponentType } from 'react';
import {
  EnergyIcon,
  HappinessIcon,
  HungerIcon,
  HygieneIcon,
  type IconProps,
} from '../components/icons/GameIcons';

/**
 * Valores PROVISIONALES de la barra superior. Todavía no hay lógica ni persistencia: cuando existan
 * las necesidades y la economía, estos datos vendrán de Supabase.
 */
export const PLACEHOLDER_PROGRESS = {
  level: 7,
  xp: 340,
  xpForNextLevel: 500,
  coins: 1250,
};

export type NeedId = 'hunger' | 'hygiene' | 'happiness' | 'energy';

export interface Need {
  id: NeedId;
  label: string;
  Icon: ComponentType<IconProps>;
  color: string;
  soft: string;
  /** 0–100. */
  value: number;
}

/** Por debajo de este valor la necesidad se marca como baja. */
export const LOW_NEED_THRESHOLD = 30;

export const PLACEHOLDER_NEEDS: readonly Need[] = [
  { id: 'hunger', label: 'Hambre', Icon: HungerIcon, color: '#FF9A3D', soft: '#FFEBD6', value: 72 },
  {
    id: 'hygiene',
    label: 'Higiene',
    Icon: HygieneIcon,
    color: '#3DB6EE',
    soft: '#DCF3FD',
    value: 58,
  },
  {
    id: 'happiness',
    label: 'Felicidad',
    Icon: HappinessIcon,
    color: '#FF6FA8',
    soft: '#FFE1EE',
    value: 86,
  },
  {
    id: 'energy',
    label: 'Energía',
    Icon: EnergyIcon,
    color: '#F5B414',
    soft: '#FFF3CF',
    value: 26,
  },
];
