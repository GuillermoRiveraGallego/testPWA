import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { Object3D } from 'three';

interface CharacterProps {
  scene: Object3D;
  scale: number;
  offset: [number, number, number];
}

/** Personaje 3D estático, centrado en el origen. Los materiales se usan tal cual vienen en el GLB. */
export function Character({ scene, scale, offset }: CharacterProps) {
  const invalidate = useThree((state) => state.invalidate);

  // Con frameloop="demand" hay que pedir un frame cuando el modelo entra en escena.
  useEffect(() => invalidate(), [invalidate, scene]);

  return (
    <group position={offset} scale={scale}>
      <primitive object={scene} />
    </group>
  );
}
