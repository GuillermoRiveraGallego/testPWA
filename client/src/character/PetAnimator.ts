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
import type { PetMood } from '../game/pet/petTypes';
import { petPose } from './petPose';
import { localCenter } from './rigParts';

/**
 * «Vida» de la mascota: combina los clips del GLB con capas procedurales.
 *
 * Rig del GLB (sin huesos; nodos con pivote), común a todas las figuras (`characterAssets.ts`):
 * - `Gatito` (escala) · `Oreja_D/I` (rotación; opcionales) · `Iris_D/I` (rotación: mirada)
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
 *    ánimo (triste, cansada, alegre), saltito e inclinación del cuerpo, y la sombra.
 *
 * Ánimo (`setMood`, valores 0–1 calculados a partir de las necesidades):
 * - Triste: clip `Triste` del GLB filtrado (boca, orejas y postura) con peso = tristeza; párpados
 *   algo caídos y mirada baja.
 * - Cansada: párpados pesados, orejas caídas, respiración y parpadeos más lentos, menos miradas.
 * - Alegre: más movimiento de orejas y, de vez en cuando, un saltito espontáneo.
 *
 * Comida: abre la boca al acercarle comida (`setFoodProximity`), la come con el clip `Comer`
 * (`eat`) o niega con la cabeza si no quiere (`refuse`).
 *
 * Sueño (`setSleeping`): clip `Dormir` (ojos cerrados, orejas caídas, cuerpo relajado), respiración
 * lenta y sin parpadeos, miradas ni saltos. Al despertar, el clip se desvanece y mueve las orejas.
 */

const CLIPS = {
  breath: 'Respirar',
  blink: 'Parpadeo',
  lookAround: 'Mirar_alrededor',
  happy: 'Feliz',
  ears: 'Orejas',
  eat: 'Comer',
  sleep: 'Dormir',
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
/** Ánimo: párpados caídos de cansancio y de tristeza (radianes). */
const TIRED_LID_ANGLE = 0.95;
const SAD_LID_ANGLE = 0.7;
/** Orejas caídas de cansancio (radianes). */
const TIRED_EAR_ANGLE = 0.16;
/** Mirada hacia abajo de tristeza (radianes). */
const SAD_PITCH = 0.14;
/** Tiempo acariciando hasta pedir la recompensa al servidor (s). */
const PETTED_AFTER_SECONDS = 0.9;
/** Boca abierta con la comida delante (peso del morph). */
const FOOD_MOUTH = 0.85;
/** Negar con la cabeza: duración (s), giro máximo (radianes) y oscilaciones por segundo. */
const SHAKE_SECONDS = 0.75;
const SHAKE_ANGLE = 0.2;
const SHAKE_SPEED = 19;
/** Veces que se repite el clip «Comer» (masticar). */
const EAT_REPETITIONS = 2;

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
  /** El jugador lleva un rato acariciándola (una vez por gesto). */
  onPetted?: () => void;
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
  private readonly mouth: { mesh: Mesh; open: number; sad?: number }[];
  /** Punto de la boca (espacio local de su malla) para situarla en pantalla. */
  private readonly mouthAnchor = new Vector3(0, 0.466, 0.5);
  private readonly mouthNode?: Object3D;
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
  private pendingEat = false;
  private pendingRefuse = false;

  // Comida.
  private foodTarget = 0;
  private food = 0;
  private eatingUntil = -1;
  private shakeStartAt = -1;
  private pamperUntil = -1;

  // Sueño.
  private sleeping = false;
  private pendingSleep: boolean | null = null;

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
  private petSince = -1;
  private pettedReported = false;

  // Ánimo: objetivo (de las necesidades) y valor actual suavizado.
  private moodTarget: PetMood = { sad: 0, tired: 0, cheer: 0 };
  private readonly mood: PetMood = { sad: 0, tired: 0, cheer: 0 };
  private sadAction?: AnimationAction;
  private nextCheerAt = 0;
  private leanTarget = 0;
  private lean = 0;

  // Zona de la mascota en pantalla (para distinguir caricias de otros gestos).
  private petScreen = { x: 0, y: 0, rx: 1, ry: 1 };
  private baseShadow: { x: number; y: number; opacity: number };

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
    const mouthNode = byName('Boca');
    this.mouthNode = mouthNode;
    mouthNode?.traverse((object) => {
      const mesh = object as Mesh;
      const open = mesh.morphTargetDictionary?.Abierta;
      if (mesh.isMesh && open !== undefined) {
        this.mouth.push({ mesh, open, sad: mesh.morphTargetDictionary?.Triste });
      }
    });
    // Centro de la boca (malla o grupo de mallas, según cuántos materiales tenga).
    if (mouthNode) localCenter(mouthNode, this.mouthAnchor);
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
    const sad = clip('Triste');
    if (sad) {
      // Solo boca, orejas y postura: los párpados y la mirada se controlan por código.
      const tracks = sad.tracks.filter((track) => !/^(Parpado|Iris)/.test(track.name));
      this.sadAction = this.mixer.clipAction(
        new AnimationClip('Triste_cara', sad.duration, tracks),
      );
      this.sadAction.setLoop(LoopOnce, 1);
      this.sadAction.clampWhenFinished = true;
      this.sadAction.setEffectiveWeight(0).play();
    }
    for (const key of ['blink', 'lookAround', 'happy', 'ears', 'eat', 'sleep'] as const) {
      const found = clip(CLIPS[key]);
      if (!found) continue;
      const action = this.mixer.clipAction(found).setLoop(LoopOnce, 1);
      if (key === 'eat') action.setLoop(LoopRepeat, EAT_REPETITIONS);
      action.clampWhenFinished = key === 'happy' || key === 'lookAround' || key === 'sleep';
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
    this.nextCheerAt = now + rand(20, 40);
    this.lastInteractionAt = now;
  }

  /** Ánimo según las necesidades (0–1). Los cambios se aplican de forma gradual. */
  setMood(mood: PetMood) {
    const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    this.moodTarget = { sad: clamp(mood.sad), tired: clamp(mood.tired), cheer: clamp(mood.cheer) };
  }

  /** Tamaño base de la sombra (cambia con el peso). */
  setShadowBase(x: number, y: number) {
    this.baseShadow = { ...this.baseShadow, x, y };
  }

  /** Cercanía de la comida que se arrastra (0–1), o null al soltarla. */
  setFoodProximity(proximity: number | null) {
    this.foodTarget = proximity === null ? 0 : Math.min(1, Math.max(0, proximity));
  }

  /** Se come lo que le han dado (clip «Comer»). */
  eat() {
    this.pendingEat = true;
  }

  /** Niega con la cabeza (no quiere comer, no tiene sueño…). */
  refuse() {
    this.pendingRefuse = true;
  }

  /** Le están mimando (jabón, cepillo…): cara de gusto un momento, sin recompensa. */
  pamper() {
    this.pamperUntil = performance.now() / 1000 + 0.6;
    this.lastInteractionAt = performance.now() / 1000;
  }

  /** Saltito de alegría (baño terminado, récord…). */
  celebrate() {
    if (!this.sleeping) this.pendingHappy = true;
  }

  /** Dormir o despertar (los cambios se aplican en el siguiente fotograma). */
  setSleeping(sleeping: boolean) {
    if (sleeping !== this.sleeping) this.pendingSleep = sleeping;
  }

  /** Hay movimiento rápido en curso: conviene dibujar a 60 FPS (si no, basta con 30). */
  isBusy(): boolean {
    const now = performance.now() / 1000;
    return (
      now - this.lastPointerAt < FOLLOW_SECONDS ||
      this.eatingUntil > now ||
      this.shakeStartAt >= 0 ||
      this.food > 0.01 ||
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
    if (!this.sleeping && now - this.lastHeartAt > 0.42) {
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
    if (isTap && !this.sleeping) {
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
    this.updateMood(dt);
    this.runBehaviours(now);
    this.mixer.update(dt);
    this.saveMixed();
    this.updatePetScreen(camera, viewport);
    this.applyGaze(now, dt, camera, viewport);
    this.applyExpression(now, dt);
    this.applyMotion(now, dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.options.model);
    for (const { node, quaternion } of this.rest) node.quaternion.copy(quaternion);
    for (const { mesh } of this.mouth) mesh.morphTargetInfluences?.fill(0);
    this.options.motion.position.y = 0;
    this.options.motion.rotation.z = 0;
    this.options.motion.rotation.y = 0;
    petPose.ready = false;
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

  /** Ánimo suavizado (tarda unos segundos en cambiar) y su efecto en los clips. */
  private updateMood(dt: number) {
    const mood = this.mood;
    mood.sad = damp(mood.sad, this.moodTarget.sad, 0.8, dt);
    mood.tired = damp(mood.tired, this.moodTarget.tired, 0.8, dt);
    mood.cheer = damp(mood.cheer, this.moodTarget.cheer, 0.8, dt);
    this.sadAction?.setEffectiveWeight(mood.sad);
    if (this.actions.breath) {
      this.actions.breath.timeScale = this.sleeping ? 0.55 : 1 - 0.35 * mood.tired;
    }
    if (this.actions.blink) this.actions.blink.timeScale = 1 - 0.4 * mood.tired;
  }

  private runBehaviours(now: number) {
    const { reducedMotion } = this.options;
    const following = now - this.lastPointerAt < FOLLOW_SECONDS;
    const { sad, tired, cheer } = this.mood;

    // Dormir / despertar.
    if (this.pendingSleep !== null) {
      const asleep = this.pendingSleep;
      this.pendingSleep = null;
      this.sleeping = asleep;
      const sleep = this.actions.sleep;
      if (asleep) {
        this.pendingHappy = false;
        this.pendingEat = false;
        this.actions.happy?.stop();
        this.actions.eat?.stop();
        this.happyActive = false;
        this.happyFadingUntil = -1;
        this.hopStartAt = -1;
        this.stopLookAround(now);
        sleep?.stop();
        sleep
          ?.reset()
          .setEffectiveWeight(1)
          .fadeIn(reducedMotion ? 0.05 : 1.2)
          .play();
      } else {
        sleep?.fadeOut(reducedMotion ? 0.05 : 0.8);
        this.play('ears');
        this.nextBlinkAt = now + 0.9;
        this.secondBlinkAt = now + 1.25;
        this.lastInteractionAt = now;
      }
    }
    if (this.sleeping) {
      // Dormida: sin parpadeos, miradas, orejas espontáneas ni saltos.
      this.pendingHappy = false;
      this.pendingRoomReaction = false;
      this.nextBlinkAt = Math.max(this.nextBlinkAt, now + 1);
      this.nextGlanceAt = Math.max(this.nextGlanceAt, now + 1);
      this.nextEarsAt = Math.max(this.nextEarsAt, now + 1);
      this.nextCheerAt = Math.max(this.nextCheerAt, now + 1);
      this.nextLookAroundAt = Math.max(this.nextLookAroundAt, now + 5);
      return;
    }

    // Comer: el clip «Comer» (boca y cuerpo) se repite para masticar.
    if (this.pendingEat) {
      this.pendingEat = false;
      this.lastInteractionAt = now;
      const eat = this.actions.eat;
      if (eat) {
        this.actions.happy?.stop();
        this.happyActive = false;
        this.happyFadingUntil = -1;
        eat.stop();
        eat.reset().setEffectiveWeight(1).fadeIn(0.1).play();
        this.eatingUntil = now + eat.getClip().duration * EAT_REPETITIONS;
      }
      this.nextBlinkAt = now + 0.1;
    }
    if (this.pendingRefuse) {
      this.pendingRefuse = false;
      this.lastInteractionAt = now;
      if (!reducedMotion) this.shakeStartAt = now;
      this.play('ears');
    }

    // Parpadeo natural a intervalos aleatorios (a veces doble).
    if (now >= this.nextBlinkAt) {
      this.play('blink');
      this.nextBlinkAt = now + rand(2.4, 6.2) * (1 + 0.6 * tired);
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
      this.nextEarsAt = now + rand(7, 15) * (1 - 0.4 * cheer) * (1 + 0.8 * tired);
    }

    // Alegre (todas las necesidades altas): de vez en cuando, un saltito espontáneo.
    if (
      !reducedMotion &&
      cheer > 0.5 &&
      !following &&
      !this.happyActive &&
      this.petWeight < 0.1 &&
      now - this.lastInteractionAt > 8 &&
      now >= this.nextCheerAt
    ) {
      this.pendingHappy = true;
      this.nextCheerAt = now + rand(30, 60);
    }

    if (reducedMotion || following || this.petWeight > 0.1) {
      this.stopLookAround(now);
      return;
    }

    // Miradas espontáneas cuando nadie interactúa.
    if (now >= this.nextGlanceAt && this.lookAroundUntil < now) {
      const toCenter = Math.random() < 0.4;
      // Triste o cansada: miradas más cortas y menos frecuentes.
      const amplitude = 1 - 0.35 * sad - 0.25 * tired;
      this.saccade(
        now,
        (toCenter ? rand(-0.1, 0.1) : rand(-0.75, 0.75)) * amplitude,
        (toCenter ? rand(-0.1, 0.1) : rand(-0.55, 0.6)) * amplitude,
      );
      this.nextGlanceAt = now + rand(1.3, 3.8) * (1 + 1.2 * tired + 0.6 * sad);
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

    // Posición en pantalla para la interfaz (soltar comida en la boca, bocadillos, «Zzz»…).
    petPose.center.x = this.petScreen.x;
    petPose.center.y = this.petScreen.y;
    petPose.rx = this.petScreen.rx;
    petPose.ry = this.petScreen.ry;
    const mouth = this.mouthNode
      ? this.projectToScreen(
          this.mouthNode.localToWorld(this.tmpVec.copy(this.mouthAnchor)),
          camera,
          viewport,
        )
      : this.petScreen;
    petPose.mouth.x = mouth.x;
    petPose.mouth.y = mouth.y;
    petPose.head.x = this.petScreen.x;
    petPose.head.y = this.petScreen.y - this.petScreen.ry * 0.95;
    petPose.ready = true;
  }

  private isOverPet(x: number, y: number) {
    const { x: cx, y: cy, rx, ry } = this.petScreen;
    return ((x - cx) / (rx * 1.1)) ** 2 + ((y - cy) / (ry * 1.1)) ** 2 <= 1;
  }

  private applyGaze(now: number, dt: number, camera: Camera, viewport: Viewport) {
    if (this.irises.length === 0) return;
    const following = !this.sleeping && now - this.lastPointerAt < FOLLOW_SECONDS;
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

    // Triste o cansada: la mirada en reposo se queda algo baja.
    const moodPitch = following ? 0 : SAD_PITCH * this.mood.sad + 0.05 * this.mood.tired;
    this.gazeQuat.setFromEuler(this.gazeEuler.set(this.pitch + moodPitch, this.yaw, 0, 'YXZ'));
    this.irises.forEach((iris, index) => {
      // Desplazamiento de la mirada en el espacio del ojo, aplicado sobre la orientación de reposo.
      this.tmpQuat.copy(this.gazeQuat).multiply(this.rest[index].quaternion);
      iris.quaternion.slerp(this.tmpQuat, this.gazeBlend);
    });
  }

  /** Caricias y ánimo: párpados, boca y orejas (sin anular un parpadeo en curso). */
  private applyExpression(now: number, dt: number) {
    const gesture = this.interaction?.petting === true;
    const petting = (gesture && now - this.lastPetMoveAt < 0.5) || now < this.pamperUntil;
    this.petWeight = damp(this.petWeight, petting ? 1 : 0, petting ? 7 : 3.5, dt);
    this.leanTarget = petting ? this.leanTarget : 0;

    // Caricia sostenida: se avisa una vez por gesto para pedir la recompensa al servidor.
    if (!gesture) {
      this.petSince = -1;
      this.pettedReported = false;
    } else if (petting && now >= this.pamperUntil) {
      if (this.petSince < 0) this.petSince = now;
      if (!this.pettedReported && now - this.petSince >= PETTED_AFTER_SECONDS) {
        this.pettedReported = true;
        this.options.onPetted?.();
      }
    }

    const weight = this.petWeight;
    const { sad, tired } = this.mood;

    // Párpados: de gusto al acariciar, pesados de cansancio o caídos de tristeza.
    const lidAngle = Math.max(
      weight * CONTENT_LID_ANGLE,
      tired * TIRED_LID_ANGLE,
      sad * SAD_LID_ANGLE,
    );
    if (lidAngle > 0.001) {
      for (const lid of this.lids) {
        const current = 2 * Math.atan2(lid.quaternion.x, lid.quaternion.w);
        lid.quaternion.setFromAxisAngle(X_AXIS, Math.max(current, lidAngle));
      }
    }
    // Boca: contenta al acariciar, abierta con la comida delante, triste al negar.
    this.food = damp(this.food, this.foodTarget, this.foodTarget > this.food ? 10 : 5, dt);
    const shaking = this.shakeStartAt >= 0 ? 1 : 0;
    const open = Math.max(weight * CONTENT_MOUTH, this.food ** 1.4 * FOOD_MOUTH);
    if (open > 0.001 || shaking) {
      for (const mouth of this.mouth) {
        const influences = mouth.mesh.morphTargetInfluences;
        if (!influences) continue;
        influences[mouth.open] = Math.max(influences[mouth.open], open * (1 - shaking));
        if (shaking && mouth.sad !== undefined) influences[mouth.sad] = 0.8;
      }
    }
    // Orejas hacia fuera: relajadas al acariciar o caídas de cansancio.
    const earAngle = Math.max(weight * CONTENT_EAR_ANGLE, tired * TIRED_EAR_ANGLE);
    if (earAngle > 0.001) {
      this.ears.forEach((ear, index) => {
        const side = index === 0 ? -1 : 1;
        ear.quaternion.multiply(this.tmpQuat.setFromAxisAngle(Z_AXIS, side * earAngle));
      });
    }
  }

  private applyMotion(now: number, dt: number) {
    const { motion, shadow } = this.options;

    let hop = 0;
    if (this.hopStartAt >= 0) {
      const progress = (now - this.hopStartAt) / HOP_SECONDS;
      if (progress >= 1) this.hopStartAt = -1;
      else if (progress > 0) hop = HOP_HEIGHT * 4 * progress * (1 - progress);
    }

    // Niega con la cabeza: oscilación que se apaga.
    let shake = 0;
    if (this.shakeStartAt >= 0) {
      const progress = (now - this.shakeStartAt) / SHAKE_SECONDS;
      if (progress >= 1) this.shakeStartAt = -1;
      else shake = Math.sin(progress * SHAKE_SECONDS * SHAKE_SPEED) * SHAKE_ANGLE * (1 - progress);
    }

    // Se inclina un poco hacia la mano que la acaricia.
    this.lean = damp(this.lean, -this.leanTarget * MAX_LEAN * this.petWeight, 6, dt);
    motion.position.y = hop;
    motion.rotation.z = this.lean;
    motion.rotation.y = shake;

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
