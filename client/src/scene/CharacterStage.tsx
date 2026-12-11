import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ContactShadows, PerspectiveCamera } from '@react-three/drei';
import { Character } from '../character/Character';
import { useCharacterModel } from '../character/useCharacterModel';
import { getFitDistance } from './fitCamera';
import { Lighting } from './Lighting';
import { SCENE_CONFIG } from './sceneConfig';

interface CharacterStageProps {
  onReady?: () => void;
}

/**
 * Escenario del personaje: cámara frontal fija encuadrada automáticamente según el tamaño del
 * modelo y de la pantalla, iluminación y sombra de contacto.
 */
export function CharacterStage({ onReady }: CharacterStageProps) {
  const model = useCharacterModel();
  const { width, height } = useThree((state) => state.size);
  const { fovDeg } = SCENE_CONFIG.camera;

  const distance = useMemo(
    () => getFitDistance(model.dimensions, width / height, SCENE_CONFIG.camera),
    [model.dimensions, width, height],
  );

  useEffect(() => onReady?.(), [onReady]);

  const shadowY = -model.dimensions.height / 2 + 0.002;
  const { shadow } = SCENE_CONFIG;

  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={fovDeg}
        position={[0, 0, distance]}
        near={distance / 20}
        far={distance * 4}
      />
      <Lighting />
      <Character scene={model.scene} scale={model.scale} offset={model.offset} />
      <ContactShadows
        frames={1}
        position={[0, shadowY, 0]}
        opacity={shadow.opacity}
        blur={shadow.blur}
        scale={shadow.scale}
        far={shadow.far}
        resolution={shadow.resolution}
        color="#3b322c"
      />
    </>
  );
}
