import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { Box3, Vector3, type AnimationClip, type Object3D } from 'three';
import { CHARACTER_VARIANTS, DRACO_DECODER_PATH } from './characterAssets';
import { characterChoice } from './characterChoice';

/** Altura del personaje en unidades de escena tras normalizarlo. */
export const CHARACTER_HEIGHT = 1;

export interface CharacterDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface CharacterModel {
  scene: Object3D;
  animations: AnimationClip[];
  scale: number;
  offset: [number, number, number];
  dimensions: CharacterDimensions;
}

/**
 * Carga el GLB y calcula la transformación que lo deja centrado en el origen y con altura
 * `CHARACTER_HEIGHT`, sea cual sea la escala o el pivote con el que se exportó.
 * La escala es uniforme, así que las proporciones del modelo no cambian.
 */
export function useCharacterModel(url: string): CharacterModel {
  // La geometría del GLB está comprimida con Draco. El decodificador se sirve en
  // local en vez de desde el CDN que Drei usa por defecto.
  const { scene, animations } = useGLTF(url, DRACO_DECODER_PATH);

  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(scene, true);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = size.y > 0 ? CHARACTER_HEIGHT / size.y : 1;

    const dimensions: CharacterDimensions = {
      width: size.x * scale,
      height: size.y * scale,
      depth: size.z * scale,
    };
    const offset: [number, number, number] = [
      -center.x * scale,
      -center.y * scale,
      -center.z * scale,
    ];

    return { scene, animations, scale, offset, dimensions };
  }, [scene, animations]);
}

/** Precarga las demás figuras para que cambiar de una a otra sea inmediato. */
export function preloadOtherCharacters(currentUrl: string) {
  for (const variant of CHARACTER_VARIANTS) {
    if (variant.modelUrl !== currentUrl) useGLTF.preload(variant.modelUrl, DRACO_DECODER_PATH);
  }
}

// La figura elegida empieza a descargarse en cuanto se carga el código.
useGLTF.preload(characterChoice.get().modelUrl, DRACO_DECODER_PATH);
