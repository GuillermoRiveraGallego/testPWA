import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, SRGBColorSpace } from 'three';
import { CharacterStage } from './CharacterStage';
import { SCENE_CONFIG } from './sceneConfig';

interface GameCanvasProps {
  onReady?: () => void;
}

/**
 * Lienzo WebGL a pantalla completa.
 *
 * Rendimiento y batería: `frameloop="demand"` solo dibuja cuando algo cambia (carga del modelo,
 * cambio de tamaño). Con la escena estática, la GPU queda en reposo el resto del tiempo.
 */
export function GameCanvas({ onReady }: GameCanvasProps) {
  return (
    <Canvas
      frameloop="demand"
      dpr={SCENE_CONFIG.dpr}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        // Tone mapping neutro: conserva mejor los colores originales del modelo que ACES.
        gl.toneMapping = NeutralToneMapping;
        gl.toneMappingExposure = SCENE_CONFIG.exposure;
        gl.outputColorSpace = SRGBColorSpace;
      }}
      aria-hidden
    >
      <Suspense fallback={null}>
        <CharacterStage onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
