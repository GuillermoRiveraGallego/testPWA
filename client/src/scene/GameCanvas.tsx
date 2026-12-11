import { memo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, SRGBColorSpace } from 'three';
import { CharacterStage, type StageLayout } from './CharacterStage';
import { SCENE_CONFIG } from './sceneConfig';

interface GameCanvasProps {
  onReady?: () => void;
  onLayout?: (layout: StageLayout) => void;
}

/**
 * Lienzo WebGL transparente sobre la habitación (CSS/SVG).
 *
 * Rendimiento y batería: `frameloop="demand"`; el propio personaje pide los fotogramas a 30 FPS en
 * reposo y a 60 FPS al interactuar. Está memorizado: cambiar de habitación no lo vuelve a
 * renderizar ni recarga el modelo.
 */
export const GameCanvas = memo(function GameCanvas({ onReady, onLayout }: GameCanvasProps) {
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
        <CharacterStage onReady={onReady} onLayout={onLayout} />
      </Suspense>
    </Canvas>
  );
});
