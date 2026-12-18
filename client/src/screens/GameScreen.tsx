import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { petEvents } from '../character/petEvents';
import { CharacterFallback } from '../components/CharacterFallback';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { DirtFx } from '../components/DirtFx';
import { PoopLayer } from '../components/PoopLayer';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { HeartsLayer } from '../components/HeartsLayer';
import { TopHud } from '../components/hud/TopHud';
import { LoadingIndicator } from '../components/LoadingIndicator';
import { RoomNav } from '../components/nav/RoomNav';
import { RoomPanel } from '../components/RoomPanel';
import { RoomTitle } from '../components/RoomTitle';
import { SleepBadge, SleepFx } from '../components/SleepFx';
import { StyledBackdrop } from '../components/StyledBackdrop';
import {
  LevelUpCelebration,
  ParticleLayer,
  SpeechBubble,
  ToastLayer,
} from '../components/ui/GameOverlays';
import { PetMoodSync } from '../game/pet/PetMoodSync';
import { DEFAULT_ROOM, type RoomId } from '../game/rooms';
import type { StageLayout } from '../scene/CharacterStage';
import { GameCanvas } from '../scene/GameCanvas';
import { SCENE_CONFIG } from '../scene/sceneConfig';
import { isWebGLAvailable } from '../utils/webgl';

/** La pared se une con el suelo un poco por encima de los pies (fracción del alto de la mascota). */
const FLOOR_BEHIND_PET = 0.16;

/**
 * Escenario de la mascota. Memorizado: con props estables, cambiar de habitación no lo vuelve a
 * renderizar, así que el lienzo WebGL y el modelo (una sola instancia) se mantienen.
 */
const PetStage = memo(function PetStage({ onLayout }: { onLayout: (layout: StageLayout) => void }) {
  const [webglAvailable] = useState(isWebGLAvailable);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  if (!webglAvailable) return <CharacterFallback />;

  return (
    <ErrorBoundary fallback={<CharacterFallback />}>
      {!ready && <LoadingIndicator />}
      <div
        className={`absolute inset-0 touch-none transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}
      >
        <GameCanvas onReady={handleReady} onLayout={onLayout} />
      </div>
    </ErrorBoundary>
  );
});

/** Pantalla de juego: habitación, barra superior, mascota 3D y navegación inferior. */
export function GameScreen() {
  const [room, setRoom] = useState<RoomId>(DEFAULT_ROOM);
  const roomRef = useRef<RoomId>(DEFAULT_ROOM);
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hasPreciseLayout = useRef(false);

  /** Publica la posición del suelo y el tamaño de la mascota como variables CSS (sin re-render). */
  const applyLayout = useCallback((feetY: number, petHeight: number) => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const stageTop = stage.getBoundingClientRect().top - root.getBoundingClientRect().top;
    root.style.setProperty(
      '--floor-y',
      `${Math.round(stageTop + feetY - petHeight * FLOOR_BEHIND_PET)}px`,
    );
    root.style.setProperty('--pet-h', `${Math.round(petHeight)}px`);
  }, []);

  // Colocación provisional (antes de cargar el modelo o sin WebGL), con las mismas proporciones.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      if (hasPreciseLayout.current) return;
      const { width, height } = stage.getBoundingClientRect();
      const { maxHeightFill, maxWidthFill } = SCENE_CONFIG.camera;
      const petHeight = Math.min(
        height * maxHeightFill,
        (width * maxWidthFill) / SCENE_CONFIG.approxAspect,
      );
      applyLayout(height / 2 + petHeight / 2, petHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [applyLayout]);

  const handleStageLayout = useCallback(
    (layout: StageLayout) => {
      hasPreciseLayout.current = true;
      applyLayout(layout.feetY, layout.petHeight);
    },
    [applyLayout],
  );

  const changeRoom = useCallback((next: RoomId) => {
    if (roomRef.current === next) return;
    roomRef.current = next;
    setRoom(next);
    petEvents.emit({ type: 'room-change' });
  }, []);

  const goToShop = useCallback(() => changeRoom('shop'), [changeRoom]);

  return (
    <main
      ref={rootRef}
      data-screen="game"
      data-room={room}
      className="fixed inset-0 overflow-hidden"
    >
      <PetMoodSync />
      <StyledBackdrop room={room} />
      <div className="absolute inset-0 flex flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <TopHud onCoinsClick={goToShop} />
        <div ref={stageRef} className="relative min-h-0 flex-1">
          <PetStage onLayout={handleStageLayout} />
          <RoomTitle room={room} />
          <RoomPanel room={room} />
          <SleepFx />
          {/* Estado (arriba a la derecha, encima de la noche del dormitorio). */}
          <div className="pointer-events-none absolute top-11 right-3 z-[36] flex flex-col items-end gap-1.5">
            <ConnectionBadge />
            <SleepBadge room={room} />
          </div>
        </div>
        <RoomNav active={room} onChange={changeRoom} />
      </div>
      <HeartsLayer />
      <DirtFx />
      <PoopLayer />
      <SpeechBubble />
      <ParticleLayer />
      <ToastLayer />
      <LevelUpCelebration />
    </main>
  );
}
