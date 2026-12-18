import {
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { findBodyLayers } from './rigParts.ts';

/**
 * Accesorios 3D (sombreros, gafas, lazos, collares…) hechos con geometrías sencillas de three.js.
 * No se toca el GLB: cada accesorio es un grupo hijo de `Gatito`, así sigue las animaciones
 * (respirar, saltar, dormir). Se colocan respecto a la superficie REAL del cuerpo y a los nodos de
 * los ojos, y se recolocan cuando cambia la forma del cuerpo (peso). Si la figura tiene pelo o
 * barba, cuentan como superficie: el sombrero va sobre el pelo y el collar por fuera de la barba.
 *
 * Ranuras: `head` (cabeza), `face` (gafas) y `neck` (cuello).
 */

export type AccessorySlot = 'head' | 'face' | 'neck';
export const ACCESSORY_SLOTS: readonly AccessorySlot[] = ['head', 'face', 'neck'];
export type Equipment = Partial<Record<AccessorySlot, string>>;

/** Puntos de referencia del cuerpo (espacio de `Gatito`). */
export interface Anchors {
  /** Coronilla (vértice más alto del cuerpo o del pelo). */
  top: Vector3;
  /** Centro de cada ojo, ya desplazado con la forma del cuerpo. */
  eyeRight: Vector3;
  eyeLeft: Vector3;
  /** Radio del globo ocular. */
  eyeRadius: number;
  /** Punto delantero del cuello y semiejes del cuerpo a esa altura. */
  neckFront: Vector3;
  neckRadiusX: number;
  neckRadiusZ: number;
  neckY: number;
}

const NECK_Y = 0.34;
const POP_SECONDS = 0.35;

const mat = (
  color: string,
  extra: Partial<ConstructorParameters<typeof MeshStandardMaterial>[0]> = {},
) => new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra });
const gold = () =>
  mat('#F5C542', { metalness: 0.55, roughness: 0.3, emissive: '#3a2a00', emissiveIntensity: 0.2 });

function mesh(geometry: BufferGeometry, material: Material, position?: [number, number, number]) {
  const m = new Mesh(geometry, material);
  if (position) m.position.set(...position);
  return m;
}

function heartShape(size: number) {
  const s = size;
  const shape = new Shape();
  shape.moveTo(0, -s * 0.9);
  shape.bezierCurveTo(-s * 1.2, -s * 0.2, -s * 1.1, s * 0.9, 0, s * 0.45);
  shape.bezierCurveTo(s * 1.1, s * 0.9, s * 1.2, -s * 0.2, 0, -s * 0.9);
  return shape;
}

/** Construye cada accesorio. Origen del grupo = su punto de anclaje. */
const BUILDERS: Record<string, (a: Anchors) => { group: Group; slot: AccessorySlot }> = {
  hat_party: () => {
    const group = new Group();
    const cone = mesh(new ConeGeometry(0.12, 0.3, 32), mat('#FF6FA8'), [0, 0.15, 0]);
    group.add(cone);
    for (let i = 0; i < 3; i++) {
      const ring = mesh(new TorusGeometry(0.1 - i * 0.03, 0.012, 8, 32), mat('#FFD84D'), [
        0,
        0.05 + i * 0.08,
        0,
      ]);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    }
    group.add(mesh(new SphereGeometry(0.035, 16, 12), mat('#FFFFFF'), [0, 0.31, 0]));
    group.rotation.z = -0.18;
    return { group, slot: 'head' };
  },
  hat_top: () => {
    const group = new Group();
    const black = mat('#2B2633', { roughness: 0.4 });
    group.add(mesh(new CylinderGeometry(0.16, 0.16, 0.018, 36), black, [0, 0.01, 0]));
    group.add(mesh(new CylinderGeometry(0.11, 0.115, 0.2, 32), black, [0, 0.11, 0]));
    const band = mesh(new CylinderGeometry(0.117, 0.117, 0.04, 32), mat('#E0533D'), [0, 0.045, 0]);
    group.add(band);
    group.rotation.z = 0.12;
    return { group, slot: 'head' };
  },
  crown_gold: () => {
    const group = new Group();
    const metal = gold();
    const band = mesh(new CylinderGeometry(0.13, 0.12, 0.07, 36, 1, true), metal, [0, 0.035, 0]);
    (band.material as MeshStandardMaterial).side = DoubleSide;
    group.add(band);
    const gems = ['#FF4F6D', '#6FB8FF', '#7BD66A', '#FF4F6D', '#B8A2FF'];
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const spike = mesh(new ConeGeometry(0.035, 0.09, 12), metal, [
        Math.sin(angle) * 0.12,
        0.11,
        Math.cos(angle) * 0.12,
      ]);
      group.add(spike);
      group.add(
        mesh(new SphereGeometry(0.018, 12, 8), mat(gems[i], { roughness: 0.2 }), [
          Math.sin(angle) * 0.13,
          0.035,
          Math.cos(angle) * 0.13,
        ]),
      );
    }
    return { group, slot: 'head' };
  },
  bow_pink: () => {
    const group = new Group();
    const pink = mat('#FF7EB3');
    for (const side of [-1, 1]) {
      const loop = mesh(new SphereGeometry(0.07, 20, 14), pink, [side * 0.07, 0, 0]);
      loop.scale.set(1.1, 0.75, 0.45);
      loop.rotation.z = side * 0.35;
      group.add(loop);
    }
    group.add(mesh(new SphereGeometry(0.035, 16, 12), mat('#E2559A'), [0, 0, 0.01]));
    group.position.set(0.14, -0.03, 0.13);
    group.rotation.set(-0.3, 0.25, -0.35);
    const holder = new Group();
    holder.add(group);
    return { group: holder, slot: 'head' };
  },
  hat_beanie: () => {
    const group = new Group();
    const dome = mesh(
      new SphereGeometry(0.17, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      mat('#6FB8FF', { roughness: 0.9 }),
      [0, 0.01, 0],
    );
    dome.scale.set(1, 0.85, 1);
    group.add(dome);
    const band = mesh(
      new TorusGeometry(0.165, 0.035, 12, 36),
      mat('#FFFFFF', { roughness: 0.9 }),
      [0, 0.02, 0],
    );
    band.rotation.x = Math.PI / 2;
    group.add(band);
    group.add(
      mesh(new SphereGeometry(0.05, 16, 12), mat('#FF7EB3', { roughness: 0.95 }), [0, 0.165, 0]),
    );
    return { group, slot: 'head' };
  },
  flower_crown: () => {
    const group = new Group();
    const ring = mesh(new TorusGeometry(0.15, 0.016, 10, 40), mat('#5FC25A'), [0, 0.02, 0]);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const colors = ['#FF9EC4', '#FFD84D', '#FFFFFF', '#B8A2FF', '#FF9EC4', '#FFD84D'];
    colors.forEach((color, i) => {
      const angle = (i / colors.length) * Math.PI * 2;
      const flower = new Group();
      flower.position.set(Math.sin(angle) * 0.15, 0.03, Math.cos(angle) * 0.15);
      for (let p = 0; p < 5; p++) {
        const petal = mesh(new SphereGeometry(0.022, 10, 8), mat(color), [
          Math.sin((p / 5) * Math.PI * 2) * 0.025,
          0.01,
          Math.cos((p / 5) * Math.PI * 2) * 0.025,
        ]);
        flower.add(petal);
      }
      flower.add(mesh(new SphereGeometry(0.016, 10, 8), mat('#F5A623'), [0, 0.02, 0]));
      group.add(flower);
    });
    return { group, slot: 'head' };
  },
  glasses_round: (a) => glasses(a, { frame: '#3A2A2A', lens: null }),
  glasses_sun: (a) => glasses(a, { frame: '#1E1A24', lens: '#20242E' }),
  glasses_heart: (a) => {
    const group = new Group();
    const frame = mat('#E0335A');
    const lens = mat('#FF7EB3', { transparent: true, opacity: 0.55, roughness: 0.15 });
    for (const eye of [a.eyeRight, a.eyeLeft]) {
      const x = eye.x - (a.eyeRight.x + a.eyeLeft.x) / 2;
      const outline = new ExtrudeGeometry(heartShape(a.eyeRadius * 0.82), {
        depth: 0.012,
        bevelEnabled: false,
      });
      const back = mesh(outline, frame, [x, 0, -0.006]);
      group.add(back);
      const glass = mesh(
        new ExtrudeGeometry(heartShape(a.eyeRadius * 0.68), { depth: 0.014, bevelEnabled: false }),
        lens,
        [x, 0.005, -0.004],
      );
      group.add(glass);
    }
    group.add(
      mesh(
        new CylinderGeometry(0.012, 0.012, Math.abs(a.eyeRight.x - a.eyeLeft.x) * 0.35, 8),
        frame,
        [0, 0.03, 0],
      ),
    );
    group.children.at(-1)?.rotation.set(0, 0, Math.PI / 2);
    return { group, slot: 'face' };
  },
  bowtie_red: () => {
    const group = new Group();
    const red = mat('#E0533D');
    for (const side of [-1, 1]) {
      const wing = mesh(new ConeGeometry(0.06, 0.11, 4), red, [side * 0.055, 0, 0]);
      wing.rotation.z = (side * Math.PI) / 2;
      wing.scale.set(1, 1, 0.45);
      group.add(wing);
    }
    group.add(mesh(new SphereGeometry(0.03, 14, 10), mat('#B93A28'), [0, 0, 0.01]));
    return { group, slot: 'neck' };
  },
  necklace_bell: (a) => {
    const group = new Group();
    const ring = mesh(new TorusGeometry(1, 0.012, 8, 64), mat('#E0533D'), [0, 0, 0]);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(a.neckRadiusX + 0.012, a.neckRadiusZ + 0.012, 1);
    ring.userData.ring = true;
    group.add(ring);
    const bell = new Group();
    bell.add(mesh(new SphereGeometry(0.045, 20, 14), gold(), [0, -0.035, 0]));
    bell.add(mesh(new CylinderGeometry(0.012, 0.012, 0.02, 8), gold(), [0, 0.012, 0]));
    bell.userData.front = true;
    group.add(bell);
    return { group, slot: 'neck' };
  },
  scarf_blue: (a) => {
    const group = new Group();
    const wool = mat('#45BBE8', { roughness: 0.95 });
    const ring = mesh(new TorusGeometry(1, 0.045, 12, 64), wool, [0, 0, 0]);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(a.neckRadiusX + 0.012, a.neckRadiusZ + 0.012, 0.9);
    ring.userData.ring = true;
    group.add(ring);
    const tail = new Group();
    const end = mesh(new CylinderGeometry(0.045, 0.05, 0.22, 12), wool, [0, -0.11, 0.02]);
    end.rotation.z = 0.12;
    tail.add(end);
    tail.add(
      mesh(
        new TorusGeometry(0.05, 0.012, 8, 20),
        mat('#FFFFFF', { roughness: 0.95 }),
        [0.012, -0.2, 0.02],
      ),
    );
    tail.children.at(-1)?.rotation.set(Math.PI / 2, 0, 0);
    tail.userData.front = true;
    tail.userData.side = 0.18;
    group.add(tail);
    return { group, slot: 'neck' };
  },
};

function glasses(a: Anchors, colors: { frame: string; lens: string | null }) {
  const group = new Group();
  const frame = mat(colors.frame, { roughness: 0.35 });
  const center = (a.eyeRight.x + a.eyeLeft.x) / 2;
  // Lentes del tamaño del ojo, sin que se toquen entre sí.
  const radius = Math.min(a.eyeRadius * 0.8, Math.abs(a.eyeRight.x - a.eyeLeft.x) * 0.44);
  for (const eye of [a.eyeRight, a.eyeLeft]) {
    const x = eye.x - center;
    group.add(mesh(new TorusGeometry(radius, 0.017, 10, 40), frame, [x, 0, 0]));
    if (colors.lens) {
      group.add(
        mesh(
          new CircleGeometry(radius, 32),
          mat(colors.lens, { transparent: true, opacity: 0.82, roughness: 0.1 }),
          [x, 0, -0.002],
        ),
      );
    }
  }
  const bridge = mesh(
    new CylinderGeometry(
      0.014,
      0.014,
      Math.max(0.02, Math.abs(a.eyeRight.x - a.eyeLeft.x) - radius * 2 + 0.03),
      8,
    ),
    frame,
    [0, radius * 0.35, 0],
  );
  bridge.rotation.z = Math.PI / 2;
  group.add(bridge);
  return { group, slot: 'face' as const };
}

/** ¿Sabe el cliente dibujar este accesorio en 3D? */
export const hasAccessoryModel = (id: string) => id in BUILDERS;

interface Worn {
  id: string;
  group: Group;
  bornAt: number;
}

/** Accesorios puestos sobre el modelo. */
export class AccessoryRig {
  private readonly root: Object3D;
  private readonly body?: Mesh;
  /** Cuerpo y capas pegadas a él (pelo, barba): lo que se mide para colocar los accesorios. */
  private readonly surfaces: Mesh[];
  private readonly eyes: Object3D[];
  private readonly eyeRadius: number;
  private readonly worn = new Map<AccessorySlot, Worn>();
  private anchors: Anchors;
  private animating = false;

  constructor(root: Object3D) {
    this.root = root;
    this.body = root.getObjectByName('Cuerpo') as Mesh | undefined;
    this.surfaces = [...(this.body ? [this.body] : []), ...findBodyLayers(root)];
    this.eyes = ['Ojo_D', 'Ojo_I']
      .map((name) => root.getObjectByName(name))
      .filter(Boolean) as Object3D[];
    const eyeWhite = root.getObjectByName('Ojo_blanco_D') as Mesh | undefined;
    eyeWhite?.geometry.computeBoundingSphere();
    this.eyeRadius = eyeWhite?.geometry.boundingSphere?.radius ?? 0.2;
    this.anchors = this.measure();
  }

  isAnimating() {
    return this.animating;
  }

  /** Pone y quita accesorios según lo equipado (los cambios aparecen con un pequeño «pop»). */
  setEquipment(equipment: Equipment) {
    const now = performance.now() / 1000;
    for (const slot of ACCESSORY_SLOTS) {
      const id = equipment[slot];
      const current = this.worn.get(slot);
      if (current?.id === id) continue;
      if (current) this.remove(slot);
      const build = id ? BUILDERS[id] : undefined;
      if (!id || !build) continue;
      const { group } = build(this.anchors);
      group.name = `Accesorio_${id}`;
      group.scale.setScalar(0.001);
      this.root.add(group);
      this.worn.set(slot, { id, group, bornAt: now });
      this.place(slot, group);
      this.animating = true;
    }
  }

  /** Recoloca todo tras cambiar la forma del cuerpo. */
  relayout() {
    this.anchors = this.measure();
    // Se recorre una copia: los de cuello se quitan y se vuelven a añadir al Map.
    for (const [slot, worn] of [...this.worn]) {
      // Collares y bufandas cambian de tamaño con el cuerpo: se reconstruyen.
      if (slot === 'neck') {
        const id = worn.id;
        this.remove(slot);
        const build = BUILDERS[id];
        if (!build) continue;
        const { group } = build(this.anchors);
        group.name = `Accesorio_${id}`;
        this.root.add(group);
        this.worn.set(slot, { id, group, bornAt: -1 });
      }
      this.place(slot, this.worn.get(slot)?.group);
    }
  }

  update(now: number) {
    if (!this.animating) return;
    let still = false;
    for (const worn of this.worn.values()) {
      if (worn.bornAt < 0) continue;
      const t = (now - worn.bornAt) / POP_SECONDS;
      if (t >= 1) {
        worn.group.scale.setScalar(1);
        worn.bornAt = -1;
        continue;
      }
      still = true;
      const s = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
      worn.group.scale.setScalar(Math.max(0.001, s));
    }
    this.animating = still;
  }

  dispose() {
    for (const slot of [...this.worn.keys()]) this.remove(slot);
  }

  // -------------------------------------------------------------------------------------------

  private place(slot: AccessorySlot, group: Group | undefined) {
    if (!group) return;
    const a = this.anchors;
    if (slot === 'head') {
      group.position.copy(a.top).add(new Vector3(0, -0.035, 0.02));
    } else if (slot === 'face') {
      group.position.set(
        (a.eyeRight.x + a.eyeLeft.x) / 2,
        (a.eyeRight.y + a.eyeLeft.y) / 2,
        Math.max(a.eyeRight.z, a.eyeLeft.z) + a.eyeRadius + 0.035,
      );
    } else {
      group.position.set(0, a.neckY, 0);
      for (const child of group.children) {
        if (child.userData.front)
          child.position.set(child.userData.side ?? 0, -0.01, a.neckRadiusZ + 0.035);
      }
      // La pajarita va delante, sobre la superficie.
      if (!group.children.some((child) => child.userData.ring)) {
        group.position.copy(a.neckFront).add(new Vector3(0, 0, 0.03));
      }
    }
  }

  private remove(slot: AccessorySlot) {
    const worn = this.worn.get(slot);
    if (!worn) return;
    this.root.remove(worn.group);
    worn.group.traverse((object) => {
      const m = object as Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((material) =>
        material.dispose(),
      );
    });
    this.worn.delete(slot);
  }

  /** Mide el cuerpo (y su pelo o barba) con su forma actual (tras el peso). */
  private measure(): Anchors {
    const top = new Vector3(0, 1, 0);
    let neckFront = new Vector3(0, NECK_Y, 0.5);
    let neckRadiusX = 0.6;
    let neckRadiusZ = 0.5;
    if (this.surfaces.length) {
      let best = -Infinity;
      let frontZ = -Infinity;
      let maxX = 0;
      let maxZ = 0;
      for (const surface of this.surfaces) {
        const position = surface.geometry.getAttribute('position') as BufferAttribute | undefined;
        if (!position) continue;
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i);
          const y = position.getY(i);
          const z = position.getZ(i);
          if (y > best && Math.abs(x) < 0.2) {
            best = y;
            top.set(x, y, z);
          }
          if (Math.abs(y - NECK_Y) < 0.03) {
            maxX = Math.max(maxX, Math.abs(x));
            maxZ = Math.max(maxZ, Math.abs(z));
            if (Math.abs(x) < 0.08 && z > frontZ) frontZ = z;
          }
        }
      }
      top.x = 0;
      if (Number.isFinite(frontZ)) neckFront = new Vector3(0, NECK_Y, frontZ);
      if (maxX > 0) neckRadiusX = maxX;
      if (maxZ > 0) neckRadiusZ = maxZ;
    }
    const [right, left] = this.eyes;
    return {
      top,
      eyeRight: right?.position.clone() ?? new Vector3(0.15, 0.67, 0.25),
      eyeLeft: left?.position.clone() ?? new Vector3(-0.15, 0.67, 0.25),
      eyeRadius: this.eyeRadius,
      neckFront,
      neckRadiusX,
      neckRadiusZ,
      neckY: NECK_Y,
    };
  }
}
