import {
  AnimationClip,
  AnimationMixer,
  AnimationUtils,
  Euler,
  LoopOnce,
  LoopRepeat,
  Quaternion,
  Vector3,
  type AnimationAction,
  type Camera,
  type Mesh,
  type Object3D,
} from 'three';

/**
 * «Vida» de la mascota: combina los clips del GLB con capas procedurales.
 *
 * Rig del GLB (sin huesos; nodos con pivote):
 * - `Gatito` (escala) · `Oreja_D/I` (rotación) · `Iris_D/I` (rotación: mirada)
 * - `Pupila_D/I` (escala) · `Parpado_D/I` (rotación X: 0 = abierto, ~126° = cerrado)
 * - `Boca`: morph targets `Abierta`, `O`, `Triste`
 *
 * Capas, en este orden en cada fotograma:
 * 1. Se restauran los valores que escribió el mixer en el fotograma anterior en los nodos que
 *    también se tocan por código (iris, párpados, orejas, boca). Las capas procedurales nunca se
 *    acumulan ni deforman el modelo. (No basta con volver a la pose de reposo: el mixer de
 *    three.js solo reescribe un valor cuando cambia, así que en los tramos constantes de un clip
 *    se perdería lo que el clip había escrito.)
 * 2. Se lanzan los clips pendientes (parpadeo, orejas, alegría…), se actualiza el mixer y se
 *    guarda lo que ha escrito. `Respirar` es aditivo: se suma a cualquier otro clip.
 * 3. Capas procedurales: mirada (dedo/cursor o miradas espontáneas), cara de gusto al acariciar,
 *    saltito e inclinación del cuerpo, y la sombra.
 */

const CLIPS = {
  breath: 'Respirar',
  blink: 'Parpadeo',
  lookAround: 'Mirar_alrededor',
  happy: 'Feliz',
  ears: 'Orejas',
} as const;

/** Giro máximo de los iris (radianes) respecto a su reposo. */
const MAX_YAW = 0.38;
const MAX_PITCH_UP = 0.2;
const MAX_PITCH_DOWN = 0.26;
/** Ojos cerrados de gusto al acariciar (radianes; cerrado del todo ≈ 2,19). */
const CONTENT_LID_ANGLE = 2.1;
/** Boca al acariciar (peso del morph `Abierta`). */
const CONTENT_MOUTH = 0.45;
/** Orejas relajadas hacia fuera al acariciar (radianes). */
const CONTENT_EAR_ANGLE = 0.11;
/** Tiempo que los ojos siguen al dedo/cursor tras su último movimiento (s). */
const FOLLOW_SECONDS = 2.4;
/** Saltito de alegría (unidades de escena; la mascota mide 1). */
const HOP_HEIGHT = 0.065;
const HOP_SECONDS = 0.46;
/** Inclinación máxima hacia la mano que acaricia (radianes). */
const MAX_LEAN = 0.06;

const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);

const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** Suavizado exponencial independiente de los FPS. */
const damp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

export interface Viewport {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PetAnimatorOptions {
  /** Raíz del GLB (contiene `Gatito`). */
  model: Object3D;
  clips: AnimationClip[];
  /** Grupo exterior (espacio normalizado) para el saltito y la inclinación. */
  motion: Object3D;
  /** Sombra (plano) cuyo tamaño y opacidad siguen al cuerpo. */
  shadow?: Mesh;
  /** Alto del personaje normalizado (para la zona táctil en pantalla). */
  size: { width: number; height: number };
  reducedMotion: boolean;
  onHeart?: (x: number, y: number) => void;
}

interface Interaction {
  pointerId: number;
  startedAt: number;
  lastX: number;
  lastY: number;
  travel: number;
  petDistance: number;
  petting: boolean;
}

interface RestPose {
  node: Object3D;
  quaternion: Quaternion;
}

export class PetAnimator {
  private readonly mixer: AnimationMixer;
  private readonly actions: Partial<Record<keyof typeof CLIPS, AnimationAction>> = {};
  private readonly options: PetAnimatorOptions;

  // Nodos del rig (pueden faltar si el modelo cambia: cada capa se desactiva sola).
  private readonly root?: Object3D;
  private readonly irises: Object3D[];
  private readonly lids: Object3D[];
  private readonly ears: Object3D[];
  private readonly eyes: Object3D[];
  private readonly mouth: { mesh: Mesh; open: number }[];
  /** Pose de reposo del GLB (base de la mirada y estado al desmontar). */
  private readonly rest: RestPose[];
  /** Último valor escrito por el mixer en los nodos y morphs que también se tocan por código. */
  private readonly mixed: RestPose[];
  private readonly mixedMorphs: number[][];

  // Tiempos (segundos de `performance.now()`).
  private nextBlinkAt = 0;
  private secondBlinkAt = -1;
  private nextGlanceAt = 0;
  private nextEarsAt = 0;
  private nextLookAroundAt = 0;
  private lastInteractionAt = 0;
  private lastPointerAt = -Infinity;
  private lastSaccadeAt = -Infinity;
  private lastHeartAt = 0;

  // Peticiones desde eventos: se aplican en `update`, justo antes de actualizar el mixer.
  private pendingHappy = false;
  private pendingRoomReaction = false;

  // Estado de la mirada.
  private pointerX = 0;
  private pointerY = 0;
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private gazeBlend = 1;
  private readonly gazeEuler = new Euler(0, 0, 0, 'YXZ');
  private readonly gazeQuat = new Quaternion();
  private readonly tmpQuat = new Quaternion();
  private readonly tmpVec = new Vector3();
  private readonly tmpVec2 = new Vector3();

  // Alegría, caricias y movimiento.
  private happyActive = false;
  private happyFadingUntil = -1;
  private happyEndAt = 0;
  private hopStartAt = -1;
  private lookAroundUntil = -1;
  private interaction: Interaction | null = null;
  private petWeight = 0;
  private lastPetMoveAt = -Infinity;
  private leanTarget = 0;
  private lean = 0;

  // Zona de la mascota en pantalla (para distinguir caricias de otros gestos).
  private petScreen = { x: 0, y: 0, rx: 1, ry: 1 };
  private readonly baseShadow: { x: number; y: number; opacity: number };

  constructor(options: PetAnimatorOptions) {
    this.options = options;
    const { model, clips } = options;
    this.mixer = new AnimationMixer(model);

    const byName = (name: string) => model.getObjectByName(name);
    const pair = (a: string, b: string) => [byName(a), byName(b)].filter(Boolean) as Object3D[];
    this.root = byName('Gatito');
    this.irises = pair('Iris_D', 'Iris_I');
    this.lids = pair('Parpado_D', 'Parpado_I');
    this.ears = pair('Oreja_D', 'Oreja_I');
    this.eyes = pair('Ojo_D', 'Ojo_I');
    this.mouth = [];
    byName('Boca')?.traverse((object) => {
      const mesh = object as Mesh;
      const open = mesh.morphTargetDictionary?.Abierta;
      if (mesh.isMesh && open !== undefined) this.mouth.push({ mesh, open });
    });
    this.rest = [...this.irises, ...this.lids, ...this.ears].map((node) => ({
      node,
      quaternion: node.quaternion.clone(),
    }));
    this.mixed = this.rest.map(({ node, quaternion }) => ({
      node,
      quaternion: quaternion.clone(),
    }));
    this.mixedMorphs = this.mouth.map(({ mesh }) => [...(mesh.morphTargetInfluences ?? [])]);

    const clip = (name: string) => AnimationClip.findByName(clips, name);
    const breath = clip(CLIPS.breath);
    if (breath) {
      // Aditivo: la respiración se suma a cualquier otra animación del cuerpo.
      const additive = AnimationUtils.makeClipAdditive(breath.clone());
      this.actions.breath = this.mixer.clipAction(additive).setLoop(LoopRepeat, Infinity);
      this.actions.breath.time = rand(0, breath.duration);
      this.actions.breath.play();
    }
    for (const key of ['blink', 'lookAround', 'happy', 'ears'] as const) {
      const found = clip(CLIPS[key]);
      if (!found) continue;
      const action = this.mixer.clipAction(found).setLoop(LoopOnce, 1);
      action.clampWhenFinished = key === 'happy' || key === 'lookAround';
      this.actions[key] = action;
    }

    const shadow = options.shadow;
    this.baseShadow = {
      x: shadow?.scale.x ?? 1,
      y: shadow?.scale.y ?? 1,
      opacity: (shadow?.material as { opacity?: number } | undefined)?.opacity ?? 1,
    };

    const now = performance.now() / 1000;
    this.nextBlinkAt = now + rand(1.2, 3);
    this.nextGlanceAt = now + rand(1.5, 3);
    this.nextEarsAt = now + rand(5, 10);
    this.nextLookAroundAt = now + rand(20, 30);
    this.lastInteractionAt = now;
  }

  /** Hay movimiento rápido en curso: conviene dibujar a 60 FPS (si no, basta con 30). */
  isBusy(): boolean {
    const now = performance.now() / 1000;
    return (
      now - this.lastPointerAt < FOLLOW_SECONDS ||
      this.interaction !== null ||
      this.petWeight > 0.01 ||
      this.happyActive ||
      this.hopStartAt >= 0 ||
      now - this.lastSaccadeAt < 0.35
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Entrada (coordenadas de pantalla, desde eventos del DOM)
  // ---------------------------------------------------------------------------------------------

  /** Movimiento del dedo/cursor en cualquier parte de la pantalla: los ojos lo siguen. */
  pointerMove(x: number, y: number, pointerId: number) {
    const now = performance.now() / 1000;
    const dx = x - this.pointerX;
    const dy = y - this.pointerY;
    this.pointerX = x;
    this.pointerY = y;
    this.lastPointerAt = now;

    const interaction = this.interaction;
    if (!interaction || interaction.pointerId !== pointerId) return;
    const distance = Math.hypot(x - interaction.lastX, y - interaction.lastY) || Math.hypot(dx, dy);
    interaction.lastX = x;
    interaction.lastY = y;
    interaction.travel += distance;
    if (!this.isOverPet(x, y)) return;

    interaction.petDistance += distance;
    if (interaction.petDistance > 26) interaction.petting = true;
    if (!interaction.petting) return;

    this.lastPetMoveAt = now;
    this.lastInteractionAt = now;
    this.leanTarget = Math.max(-1, Math.min(1, (x - this.petScreen.x) / this.petScreen.rx));
    if (now - this.lastHeartAt > 0.42) {
      this.lastHeartAt = now;
      this.options.onHeart?.(x, y - 12);
    }
  }

  /** El dedo/cursor toca a la mascota (lo detecta la zona táctil de la escena). */
  pointerDownOnPet(x: number, y: number, pointerId: number) {
    const now = performance.now() / 1000;
    this.pointerX = x;
    this.pointerY = y;
    this.lastPointerAt = now;
    this.lastInteractionAt = now;
    this.interaction = {
      pointerId,
      startedAt: now,
      lastX: x,
      lastY: y,
      travel: 0,
      petDistance: 0,
      petting: false,
    };
  }

  pointerUp(pointerId: number, x: number, y: number) {
    const interaction = this.interaction;
    if (!interaction || interaction.pointerId !== pointerId) return;
    this.interaction = null;
    const now = performance.now() / 1000;
    const isTap =
      !interaction.petting && interaction.travel < 14 && now - interaction.startedAt < 0.5;
    if (isTap) {
      this.pendingHappy = true;
      this.options.onHeart?.(x, y - 16);
    }
  }

  pointerCancel(pointerId: number) {
    if (this.interaction?.pointerId === pointerId) this.interaction = null;
  }

  /** Reacción al cambiar de habitación. */
  reactToRoomChange() {
    this.pendingRoomReaction = true;
  }

  // ---------------------------------------------------------------------------------------------
  // Fotograma
  // ---------------------------------------------------------------------------------------------

  update(delta: number, camera: Camera, viewport: Viewport) {
    const dt = Math.min(delta, 0.1);
    const now = performance.now() / 1000;

    this.restoreMixed();
    this.runBehaviours(now);
    this.mixer.update(dt);
    this.saveMixed();
    this.updatePetScreen(camera, viewport);
    this.applyGaze(now, dt, camera, viewport);
    this.applyPetting(now, dt);
    this.applyMotion(now, dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.options.model);
    for (const { node, quaternion } of this.rest) node.quaternion.copy(quaternion);
    for (const { mesh } of this.mouth) mesh.morphTargetInfluences?.fill(0);
    this.options.motion.position.y = 0;
    this.options.motion.rotation.z = 0;
  }

  // ---------------------------------------------------------------------------------------------

  /** Deshace las capas procedurales del fotograma anterior (vuelve a lo que dejó el mixer). */
  private restoreMixed() {
    for (const { node, quaternion } of this.mixed) node.quaternion.copy(quaternion);
    this.mouth.forEach(({ mesh }, index) => {
      const influences = mesh.morphTargetInfluences;
      if (!influences) return;
      const saved = this.mixedMorphs[index];
      for (let i = 0; i < influences.length; i++) influences[i] = saved[i] ?? 0;
    });
  }

  /** Guarda lo que acaba de escribir el mixer, antes de aplicar las capas procedurales. */
  private saveMixed() {
    for (const entry of this.mixed) entry.quaternion.copy(entry.node.quaternion);
    this.mouth.forEach(({ mesh }, index) => {
      const influences = mesh.morphTargetInfluences;
      if (!influences) return;
      const saved = this.mixedMorphs[index];
      for (let i = 0; i < influences.length; i++) saved[i] = influences[i];
    });
  }

  private play(key: keyof typeof CLIPS) {
    const action = this.actions[key];
    if (!action) return;
    action.stop();
    action.reset().setEffectiveWeight(1).play();
    return action;
  }

  private runBehaviours(now: number) {
    const { reducedMotion } = this.options;
    const following = now - this.lastPointerAt < FOLLOW_SECONDS;

    // Parpadeo natural a intervalos aleatorios (a veces doble).
    if (now >= this.nextBlinkAt) {
      this.play('blink');
      this.nextBlinkAt = now + rand(2.4, 6.2);
      if (Math.random() < 0.18) this.secondBlinkAt = now + 0.34;
    } else if (this.secondBlinkAt > 0 && now >= this.secondBlinkAt) {
      this.secondBlinkAt = -1;
      this.play('blink');
    }

    // Alegría al tocarla: si ya está contenta, se alarga y da otro saltito.
    if (this.pendingHappy) {
      this.pendingHappy = false;
      this.lastInteractionAt = now;
      const happy = this.actions.happy;
      if (happy && this.happyActive && this.happyFadingUntil < 0) {
        this.happyEndAt = Math.max(this.happyEndAt, now + 1);
        if (!reducedMotion && this.hopStartAt < 0) this.hopStartAt = now;
      } else if (happy) {
        this.actions.ears?.stop();
        this.happyFadingUntil = -1;
        happy.stop();
        happy.reset().setEffectiveWeight(1).fadeIn(0.12).play();
        this.happyActive = true;
        this.happyEndAt = now + happy.getClip().duration + 0.5;
        if (!reducedMotion) this.hopStartAt = now + 0.16;
      }
    }
    if (this.happyActive && this.happyFadingUntil < 0 && now >= this.happyEndAt) {
      this.actions.happy?.fadeOut(0.45);
      this.happyFadingUntil = now + 0.5;
    } else if (this.happyFadingUntil > 0 && now >= this.happyFadingUntil) {
      this.actions.happy?.stop();
      this.happyActive = false;
      this.happyFadingUntil = -1;
    }

    // Reacción al cambiar de habitación: orejas, parpadeo y mirada curiosa hacia un lado.
    if (this.pendingRoomReaction) {
      this.pendingRoomReaction = false;
      if (!this.happyActive && this.petWeight < 0.1) this.play('ears');
      this.nextBlinkAt = now + 0.18;
      if (!following)
        this.saccade(now, (Math.random() < 0.5 ? -1 : 1) * rand(0.45, 0.8), rand(-0.3, 0.2));
    }

    // Movimiento de orejas espontáneo.
    if (now >= this.nextEarsAt) {
      if (!this.happyActive && this.petWeight < 0.1) this.play('ears');
      this.nextEarsAt = now + rand(7, 15);
    }

    if (reducedMotion || following || this.petWeight > 0.1) {
      this.stopLookAround(now);
      return;
    }

    // Miradas espontáneas cuando nadie interactúa.
    if (now >= this.nextGlanceAt && this.lookAroundUntil < now) {
      const toCenter = Math.random() < 0.4;
      this.saccade(
        now,
        toCenter ? rand(-0.1, 0.1) : rand(-0.75, 0.75),
        toCenter ? rand(-0.1, 0.1) : rand(-0.55, 0.6),
      );
      this.nextGlanceAt = now + rand(1.3, 3.8);
    }

    // De vez en cuando, tras un rato sin tocarla, mira alrededor (clip del GLB).
    const lookAround = this.actions.lookAround;
    if (lookAround && now - this.lastInteractionAt > 15 && now >= this.nextLookAroundAt) {
      this.play('lookAround');
      this.lookAroundUntil = now + lookAround.getClip().duration;
      this.nextLookAroundAt = now + rand(25, 45);
      this.nextGlanceAt = this.lookAroundUntil + rand(0.8, 1.6);
    }
    if (this.lookAroundUntil > 0 && now >= this.lookAroundUntil) this.stopLookAround(now);
  }

  private stopLookAround(now: number) {
    if (this.lookAroundUntil < 0) return;
    this.lookAroundUntil = -1;
    this.actions.lookAround?.fadeOut(0.25);
    this.nextGlanceAt = Math.max(this.nextGlanceAt, now + 0.6);
  }

  /** Movimiento rápido de los ojos hacia un punto (valores normalizados -1…1). */
  private saccade(now: number, x: number, y: number) {
    this.targetYaw = x * MAX_YAW;
    this.targetPitch = y * (y < 0 ? MAX_PITCH_UP : MAX_PITCH_DOWN);
    this.lastSaccadeAt = now;
    if (Math.random() < 0.22 && now - this.nextBlinkAt < -0.8) this.nextBlinkAt = now + 0.05;
  }

  private projectToScreen(point: Vector3, camera: Camera, viewport: Viewport) {
    point.project(camera);
    return {
      x: viewport.left + ((point.x + 1) / 2) * viewport.width,
      y: viewport.top + ((1 - point.y) / 2) * viewport.height,
    };
  }

  /** Elipse de la mascota en pantalla. */
  private updatePetScreen(camera: Camera, viewport: Viewport) {
    const { motion, size } = this.options;
    motion.updateWorldMatrix(true, false);
    const center = this.projectToScreen(
      motion.localToWorld(this.tmpVec.set(0, 0, 0)),
      camera,
      viewport,
    );
    const edge = this.projectToScreen(
      motion.localToWorld(this.tmpVec2.set(size.width / 2, size.height / 2, 0)),
      camera,
      viewport,
    );
    this.petScreen = {
      x: center.x,
      y: center.y,
      rx: Math.max(Math.abs(edge.x - center.x), 1),
      ry: Math.max(Math.abs(edge.y - center.y), 1),
    };
  }

  private isOverPet(x: number, y: number) {
    const { x: cx, y: cy, rx, ry } = this.petScreen;
    return ((x - cx) / (rx * 1.1)) ** 2 + ((y - cy) / (ry * 1.1)) ** 2 <= 1;
  }

  private applyGaze(now: number, dt: number, camera: Camera, viewport: Viewport) {
    if (this.irises.length === 0) return;
    const following = now - this.lastPointerAt < FOLLOW_SECONDS;
    let rate = now - this.lastSaccadeAt < 0.25 ? 24 : 7;

    if (following) {
      // Punto medio entre los ojos, en pantalla.
      const eyes = this.tmpVec.set(0, 0, 0);
      for (const eye of this.eyes) eyes.add(eye.getWorldPosition(this.tmpVec2));
      eyes.divideScalar(Math.max(this.eyes.length, 1));
      const eyeScreen = this.projectToScreen(eyes, camera, viewport);
      const range = Math.max(Math.min(viewport.width, viewport.height) * 0.32, 90);
      const dx = Math.tanh((this.pointerX - eyeScreen.x) / range);
      const dy = Math.tanh((this.pointerY - eyeScreen.y) / range);
      this.targetYaw = dx * MAX_YAW;
      this.targetPitch = dy * (dy < 0 ? MAX_PITCH_UP : MAX_PITCH_DOWN);
      rate = 14;
    } else if (this.interaction === null && now - this.lastPointerAt < FOLLOW_SECONDS + 0.1) {
      // Al dejar de seguir el dedo, vuelve a mirar al frente.
      this.targetYaw = 0;
      this.targetPitch = 0;
    }

    this.yaw = damp(this.yaw, this.targetYaw, rate, dt);
    this.pitch = damp(this.pitch, this.targetPitch, rate, dt);
    this.gazeBlend = damp(this.gazeBlend, this.lookAroundUntil > 0 ? 0 : 1, 6, dt);

    this.gazeQuat.setFromEuler(this.gazeEuler.set(this.pitch, this.yaw, 0, 'YXZ'));
    this.irises.forEach((iris, index) => {
      // Desplazamiento de la mirada en el espacio del ojo, aplicado sobre la orientación de reposo.
      this.tmpQuat.copy(this.gazeQuat).multiply(this.rest[index].quaternion);
      iris.quaternion.slerp(this.tmpQuat, this.gazeBlend);
    });
  }

  private applyPetting(now: number, dt: number) {
    const petting = this.interaction?.petting === true && now - this.lastPetMoveAt < 0.5;
    this.petWeight = damp(this.petWeight, petting ? 1 : 0, petting ? 7 : 3.5, dt);
    this.leanTarget = petting ? this.leanTarget : 0;
    const weight = this.petWeight;
    if (weight < 0.001) return;

    // Ojos entornados de gusto (sin anular un parpadeo en curso).
    for (const lid of this.lids) {
      const current = 2 * Math.atan2(lid.quaternion.x, lid.quaternion.w);
      lid.quaternion.setFromAxisAngle(X_AXIS, Math.max(current, weight * CONTENT_LID_ANGLE));
    }
    // Boca contenta.
    for (const { mesh, open } of this.mouth) {
      const influences = mesh.morphTargetInfluences;
      if (influences) influences[open] = Math.max(influences[open], weight * CONTENT_MOUTH);
    }
    // Orejas relajadas hacia fuera.
    this.ears.forEach((ear, index) => {
      const side = index === 0 ? -1 : 1;
      ear.quaternion.multiply(
        this.tmpQuat.setFromAxisAngle(Z_AXIS, side * weight * CONTENT_EAR_ANGLE),
      );
    });
  }

  private applyMotion(now: number, dt: number) {
    const { motion, shadow } = this.options;

    let hop = 0;
    if (this.hopStartAt >= 0) {
      const progress = (now - this.hopStartAt) / HOP_SECONDS;
      if (progress >= 1) this.hopStartAt = -1;
      else if (progress > 0) hop = HOP_HEIGHT * 4 * progress * (1 - progress);
    }

    // Se inclina un poco hacia la mano que la acaricia.
    this.lean = damp(this.lean, -this.leanTarget * MAX_LEAN * this.petWeight, 6, dt);
    motion.position.y = hop;
    motion.rotation.z = this.lean;

    if (shadow) {
      const lift = hop / HOP_HEIGHT;
      const squash = this.root?.scale.x ?? 1;
      const scale = 1 - lift * 0.22;
      shadow.scale.set(this.baseShadow.x * scale * squash, this.baseShadow.y * scale, 1);
      const material = shadow.material as { opacity: number };
      material.opacity = this.baseShadow.opacity * (1 - lift * 0.35);
    }
  }
}
