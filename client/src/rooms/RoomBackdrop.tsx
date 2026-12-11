import { memo, useState, type AnimationEvent, type ComponentType } from 'react';
import type { RoomId } from '../game/rooms';
import { BathroomScene } from './scenes/BathroomScene';
import { BedroomScene } from './scenes/BedroomScene';
import { GamesScene } from './scenes/GamesScene';
import { KitchenScene } from './scenes/KitchenScene';
import { ShopScene } from './scenes/ShopScene';

const SCENES: Record<RoomId, ComponentType> = {
  kitchen: KitchenScene,
  bathroom: BathroomScene,
  games: GamesScene,
  bedroom: BedroomScene,
  shop: ShopScene,
};

/**
 * Fondo de la habitación actual. Al cambiar, la nueva aparece encima con un fundido y la anterior
 * se desmonta al terminar: nunca hay más de dos habitaciones montadas.
 */
export const RoomBackdrop = memo(function RoomBackdrop({ room }: { room: RoomId }) {
  const [current, setCurrent] = useState(room);
  const [previous, setPrevious] = useState<RoomId | null>(null);

  // Estado derivado de la prop (patrón recomendado por React, sin efectos).
  if (room !== current) {
    setPrevious(current);
    setCurrent(room);
  }

  const handleEntered = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setPrevious(null);
  };

  const layers = previous && previous !== current ? [previous, current] : [current];

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {layers.map((id) => {
        const Scene = SCENES[id];
        const entering = id === current && layers.length > 1;
        return (
          <div
            key={id}
            className={`absolute inset-0 ${entering ? 'animate-room-in motion-reduce:animate-none' : ''}`}
            onAnimationEnd={entering ? handleEntered : undefined}
          >
            <Scene />
          </div>
        );
      })}
    </div>
  );
});
