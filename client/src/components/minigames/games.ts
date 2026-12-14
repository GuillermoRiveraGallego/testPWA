import type { ComponentType } from 'react';
import { CatchGame } from './CatchGame';
import type { MinigameProps } from './engine';
import { JumpGame } from './JumpGame';
import { MemoryGame } from './MemoryGame';
import { CatchArt, JumpArt, MemoryArt } from './GameArt';

export type GameId = 'memory' | 'catch' | 'jump';

export interface GameInfo {
  id: GameId;
  title: string;
  /** Cómo se juega (pantalla de inicio). */
  howTo: string[];
  color: string;
  dark: string;
  Component: ComponentType<MinigameProps>;
  Art: ComponentType<{ className?: string }>;
}

export const GAMES: Record<GameId, GameInfo> = {
  memory: {
    id: 'memory',
    title: 'Memoria',
    howTo: [
      'Da la vuelta a las cartas y encuentra las parejas.',
      'Cuantas más parejas seguidas, más puntos.',
      'Cada ronda tiene más cartas. ¡Que no se acabe el tiempo!',
    ],
    color: '#A07CF2',
    dark: '#7553D1',
    Component: MemoryGame,
    Art: MemoryArt,
  },
  catch: {
    id: 'catch',
    title: 'Atrapa la comida',
    howTo: [
      'Mueve a tu mascota con el dedo, el ratón o las flechas.',
      'Atrapa la comida: las chucherías valen doble y las estrellas, 5.',
      '¡Cuidado con las bombas! Solo tienes 3 vidas.',
    ],
    color: '#FF8F66',
    dark: '#D9643B',
    Component: CatchGame,
    Art: CatchArt,
  },
  jump: {
    id: 'jump',
    title: 'Saltos',
    howTo: [
      'Toca la pantalla (o pulsa espacio) para saltar.',
      'Mantén pulsado para saltar más alto.',
      'Coge estrellas y aguanta todo lo que puedas: cada vez va más rápido.',
    ],
    color: '#45BBE8',
    dark: '#1E8FBF',
    Component: JumpGame,
    Art: JumpArt,
  },
};

export const GAME_IDS: readonly GameId[] = ['memory', 'catch', 'jump'];
