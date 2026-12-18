import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { Character } from '../character/Character';
import { useCharacterVariant } from '../character/characterChoice';
import { preloadOtherCharacters, useCharacterModel } from '../character/useCharacterModel';
import { getFitDistance } from './fitCamera';
import { Lighting } from './Lighting';
import { SCENE_CONFIG } from './sceneConfig';

/** Posición de la mascota en el lienzo (px), para alinear el suelo de la habitación (CSS). */
export interface StageLayout {
  /** Distancia desde arriba del lienzo hasta los pies de la mascota. */
  feetY: number;
  /** Alto de la mascota en pantalla. */
  petHeight: number;
}

interface CharacterStageProps {
  onReady?: () => void;
  onLayout?: (layout: StageLayout) => void;
}

/**
 * Escenario del personaje: cámara frontal fija encuadrada automáticamente según el tamaño del
 * modelo y del escenario, iluminación, y la mascota con su sombra. La figura es la que el jugador
 * ha elegido (`characterChoice`); al cambiarla se sustituye el modelo y se vuelve a encuadrar.
 */
export function CharacterStage({ onReady, onLayout }: CharacterStageProps) {
  const variant = useCharacterVariant();
  const model = useCharacterModel(variant.modelUrl);
  const { width, height } = useThree((state) => state.size);
  const { fovDeg } = SCENE_CONFIG.camera;

  const distance = useMemo(
    () => getFitDistance(model.dimensions, width / height, SCENE_CONFIG.camera),
    [model.dimensions, width, height],
  );

  useEffect(() => onReady?.(), [onReady]);

  // Con la figura ya en pantalla, se precargan las demás: cambiar de figura no deja el escenario
  // vacío mientras se descarga.
  useEffect(() => {
    const timer = window.setTimeout(() => preloadOtherCharacters(variant.modelUrl), 1500);
    return () => window.clearTimeout(timer);
  }, [variant.modelUrl]);

  // Píxeles por unidad de escena en el plano de la mascota (z = 0).
  useEffect(() => {
    if (!onLayout || height <= 0) return;
    const pxPerUnit = height / (2 * Math.tan((fovDeg * Math.PI) / 360) * distance);
    const petHeight = model.dimensions.height * pxPerUnit;
    onLayout({ feetY: height / 2 + petHeight / 2, petHeight });
  }, [onLayout, height, distance, fovDeg, model.dimensions.height]);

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
      <Character model={model} />
    </>
  );
}
