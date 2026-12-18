import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh } from 'three';
import { AccessoryRig } from './accessories';
import { DirtSystem, FoamSystem } from './bathFx';
import { BodyShape } from './bodyShape';
import { PetAnimator } from './PetAnimator';
import { petEvents } from './petEvents';
import { findBodyLayers } from './rigParts';
import type { CharacterModel } from './useCharacterModel';

/** FPS en reposo (respirar, parpadear) y mientras se interactúa o hay movimiento rápido. */
const IDLE_FPS = 30;
const ACTIVE_FPS = 60;

/** Textura de sombra suave (degradado radial), generada una sola vez en memoria. */
function createShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, 'rgba(52, 36, 48, 0.85)');
    gradient.addColorStop(0.5, 'rgba(52, 36, 48, 0.45)');
    gradient.addColorStop(1, 'rgba(52, 36, 48, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Mascota 3D con vida: animaciones del GLB + mirada, caricias y alegría (ver `PetAnimator`).
 * El modelo se usa tal cual (materiales y geometría originales); solo se mueven sus nodos.
 */
export function Character({ model }: { model: CharacterModel }) {
  const motionRef = useRef<Group>(null);
  const shadowRef = useRef<Mesh>(null);
  const zoneRef = useRef<Mesh>(null);
  const animatorRef = useRef<PetAnimator | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const getThree = useThree((state) => state.get);
  const fxRef = useRef<{ foam: FoamSystem; dirt: DirtSystem; rig: AccessoryRig } | null>(null);
  const shadowTexture = useMemo(() => createShadowTexture(), []);
  const { width, height } = model.dimensions;

  useEffect(() => () => shadowTexture.dispose(), [shadowTexture]);

  useEffect(() => {
    const motion = motionRef.current;
    if (!motion) return;

    const animator = new PetAnimator({
      model: model.scene,
      clips: model.animations,
      motion,
      shadow: shadowRef.current ?? undefined,
      size: { width, height },
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onHeart: (x, y) => petEvents.emit({ type: 'heart', x, y }),
      onPetted: () => petEvents.emit({ type: 'petted' }),
    });
    animator.setMood(petEvents.getMood());
    animator.setSleeping(petEvents.getSleeping());
    animatorRef.current = animator;

    // Peso: forma del cuerpo. La sombra y la zona táctil se ensanchan con él.
    const body = new BodyShape(model.scene);
    const shadow = shadowRef.current;
    const zone = zoneRef.current;
    const baseShadow = shadow ? shadow.scale.clone() : null;
    const baseZone = zone ? zone.scale.clone() : null;
    // Baño: espuma y suciedad sobre el cuerpo (y sobre el pelo y la barba, si los tiene).
    const bodyMesh = model.scene.getObjectByName('Cuerpo') as Mesh | undefined;
    const root = model.scene.getObjectByName('Gatito') ?? model.scene;
    const layers = findBodyLayers(root);
    const fx = bodyMesh
      ? {
          foam: new FoamSystem(root, bodyMesh, layers),
          dirt: new DirtSystem(root, bodyMesh, layers),
          // Accesorios (sombreros, gafas, collares…) sobre los nodos del personaje.
          rig: new AccessoryRig(root),
        }
      : null;
    fxRef.current = fx;
    fx?.dirt.setAmount(petEvents.getDirt());
    let lastFoam = -1;
    const reportFoam = () => {
      const count = fx?.foam.alive() ?? 0;
      if (count === lastFoam) return;
      lastFoam = count;
      petEvents.emit({ type: 'foam', count });
    };

    const applyShape = (shape: number) => {
      body.setShape(shape);
      fx?.dirt.relayout();
      fx?.rig.relayout();
      const factor = body.widthFactor();
      if (zone && baseZone) zone.scale.set(baseZone.x * factor, baseZone.y, baseZone.z * factor);
      if (shadow && baseShadow)
        animator.setShadowBase(baseShadow.x * factor, baseShadow.y * factor);
      invalidate();
    };
    applyShape(petEvents.getShape());
    fx?.rig.setEquipment(petEvents.getEquipment());

    // Los ojos siguen al dedo o al cursor en cualquier parte de la pantalla.
    const onMove = (event: PointerEvent) =>
      animator.pointerMove(event.clientX, event.clientY, event.pointerId);
    const onUp = (event: PointerEvent) =>
      animator.pointerUp(event.pointerId, event.clientX, event.clientY);
    const onCancel = (event: PointerEvent) => animator.pointerCancel(event.pointerId);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onCancel, { passive: true });
    const unsubscribe = petEvents.subscribe((event) => {
      if (event.type === 'room-change') animator.reactToRoomChange();
      else if (event.type === 'mood') animator.setMood(event.mood);
      else if (event.type === 'shape') applyShape(event.shape);
      else if (event.type === 'food-near') animator.setFoodProximity(event.proximity);
      else if (event.type === 'eat') animator.eat();
      else if (event.type === 'refuse') animator.refuse();
      else if (event.type === 'celebrate') animator.celebrate();
      else if (event.type === 'sleep') animator.setSleeping(event.sleeping);
      else if (event.type === 'dirt') fx?.dirt.setAmount(event.amount);
      else if (event.type === 'equipment') {
        fx?.rig.setEquipment(event.equipment);
        invalidate();
      } else if (
        fx &&
        (event.type === 'soap' || event.type === 'rinse' || event.type === 'foam-clear')
      ) {
        const { camera, gl } = getThree();
        const canvas = gl.domElement.getBoundingClientRect();
        const now = performance.now() / 1000;
        if (event.type === 'soap') {
          if (fx.foam.soapAt(event.x, event.y, camera, canvas, now)) animator.pamper();
        } else if (event.type === 'rinse') {
          fx.foam.rinseAt(event.x, event.y, event.radius, camera, canvas, now);
        } else {
          fx.foam.clear(now);
        }
        reportFoam();
        invalidate();
      }
    });

    // Bucle de dibujo adaptativo: 30 FPS en reposo y 60 mientras hay interacción. El navegador
    // pausa requestAnimationFrame con la app en segundo plano, así que no gasta batería.
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (petEvents.isScenePaused()) return;
      const busy = animator.isBusy() || fx?.foam.isAnimating() || fx?.rig.isAnimating();
      const interval = 1000 / (busy ? ACTIVE_FPS : IDLE_FPS);
      if (time - last >= interval - 2) {
        last = time;
        invalidate();
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      unsubscribe();
      animator.dispose();
      fx?.foam.dispose();
      fx?.dirt.dispose();
      fx?.rig.dispose();
      fxRef.current = null;
      body.dispose();
      animatorRef.current = null;
    };
  }, [model, width, height, invalidate, getThree]);

  useFrame((state, delta) => {
    const { size, camera } = state;
    animatorRef.current?.update(delta, camera, size);
    const fx = fxRef.current;
    if (fx) {
      fx.foam.update(performance.now() / 1000);
      fx.rig.update(performance.now() / 1000);
      fx.dirt.setCover(Math.min(1, fx.foam.alive() / 10));
    }
  });

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const { clientX, clientY } = event.nativeEvent;
    animatorRef.current?.pointerDownOnPet(clientX, clientY, event.pointerId);
  };

  return (
    <>
      <group ref={motionRef}>
        <group position={model.offset} scale={model.scale}>
          <primitive object={model.scene} />
        </group>
        {/* Zona táctil invisible (más barata y fiable que probar contra todas las mallas). */}
        <mesh
          ref={zoneRef}
          scale={[width * 0.98, height, model.dimensions.depth]}
          onPointerDown={handlePointerDown}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <sphereGeometry args={[0.5, 16, 12]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      </group>
      {/* Sombra suave sobre el suelo, bajo los pies. Se encoge al saltar. */}
      <mesh
        ref={shadowRef}
        position={[0, -height / 2 + 0.003, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[width * 1.08, width * 1.08, 1]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0.55}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
