import {
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Ray,
  Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferAttribute,
  type Camera,
  type Mesh,
  type Object3D,
} from 'three';

/**
 * Efectos del baño sobre el cuerpo de la mascota (sin tocar el GLB):
 * - Espuma: bolitas blancas que aparecen donde se frota el jabón (sobre la superficie real del
 *   cuerpo, o del pelo y la barba si los tiene, con raycasting) y desaparecen bajo el agua.
 * - Suciedad: manchas que aparecen al bajar la higiene y se tapan con la espuma. No se ponen en
 *   zonas del cuerpo tapadas por el pelo o la barba.
 * Ambas son hijas de `Gatito`, así se mueven con las animaciones (respirar, saltar…).
 */

const MAX_FOAM = 64;
const FOAM_GROW_SECONDS = 0.25;
const FOAM_POP_SECONDS = 0.3;
const UP = new Vector3(0, 1, 0);
/** Distancia máxima (unidades del modelo) del cuerpo al pelo o la barba que lo tapan. */
const COVER_DISTANCE = 0.15;

interface Blob {
  position: Vector3;
  normal: Vector3;
  size: number;
  bornAt: number;
  dyingAt: number;
}

const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

export class FoamSystem {
  readonly mesh: InstancedMesh;
  private readonly blobs: Blob[] = [];
  private readonly root: Object3D;
  /** Cuerpo y capas pegadas a él (pelo, barba): donde se puede enjabonar. */
  private readonly surfaces: Mesh[];
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly scale = new Vector3();
  private readonly tmp = new Vector3();
  private animating = false;

  constructor(root: Object3D, body: Mesh, layers: Mesh[] = []) {
    this.root = root;
    this.surfaces = [body, ...layers];
    const material = new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.5,
      metalness: 0,
      emissive: '#dff3ff',
      emissiveIntensity: 0.35,
    });
    this.mesh = new InstancedMesh(new SphereGeometry(1, 12, 9), material, MAX_FOAM);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'Espuma';
    root.add(this.mesh);
  }

  /** Bolitas que siguen ahí (sin contar las que se están deshaciendo). */
  alive(): number {
    return this.blobs.reduce((total, blob) => total + (blob.dyingAt < 0 ? 1 : 0), 0);
  }

  isAnimating(): boolean {
    return this.animating;
  }

  /** Frota en un punto de la pantalla: añade espuma si cae sobre el cuerpo (o su pelo o barba). */
  soapAt(x: number, y: number, camera: Camera, canvas: DOMRect, now: number): boolean {
    this.ndc.set(
      ((x - canvas.left) / canvas.width) * 2 - 1,
      -(((y - canvas.top) / canvas.height) * 2 - 1),
    );
    this.raycaster.setFromCamera(this.ndc, camera);
    const hit = this.raycaster.intersectObjects(this.surfaces, false)[0];
    if (!hit?.face) return false;
    const position = this.root.worldToLocal(hit.point.clone());
    const normal = hit.face.normal.clone().normalize();
    const near = this.blobs.find(
      (blob) => blob.dyingAt < 0 && blob.position.distanceTo(position) < blob.size * 1.1,
    );
    if (near) {
      near.size = Math.min(0.11, near.size + 0.006);
    } else if (this.blobs.length < MAX_FOAM) {
      this.blobs.push({
        position,
        normal,
        size: 0.055 + Math.random() * 0.035,
        bornAt: now,
        dyingAt: -1,
      });
    } else {
      return false;
    }
    this.animating = true;
    return true;
  }

  /** Agua de la ducha en (x, y): deshace la espuma que hay debajo, en una columna de `radius` px. */
  rinseAt(x: number, y: number, radius: number, camera: Camera, canvas: DOMRect, now: number) {
    this.root.updateWorldMatrix(true, false);
    let removed = 0;
    for (const blob of this.blobs) {
      if (blob.dyingAt >= 0) continue;
      this.tmp.copy(blob.position).applyMatrix4(this.root.matrixWorld).project(camera);
      const sx = canvas.left + ((this.tmp.x + 1) / 2) * canvas.width;
      const sy = canvas.top + ((1 - this.tmp.y) / 2) * canvas.height;
      if (Math.abs(sx - x) < radius && sy > y - radius * 0.4) {
        blob.dyingAt = now + Math.random() * 0.15;
        removed++;
      }
    }
    if (removed) this.animating = true;
    return removed;
  }

  clear(now: number) {
    for (const blob of this.blobs) if (blob.dyingAt < 0) blob.dyingAt = now + Math.random() * 0.2;
    if (this.blobs.length) this.animating = true;
  }

  update(now: number) {
    if (!this.animating) return;
    let still = false;
    for (let i = this.blobs.length - 1; i >= 0; i--) {
      const blob = this.blobs[i];
      if (blob.dyingAt >= 0 && now - blob.dyingAt > FOAM_POP_SECONDS) this.blobs.splice(i, 1);
    }
    this.blobs.forEach((blob, index) => {
      let factor = 1;
      const grow = (now - blob.bornAt) / FOAM_GROW_SECONDS;
      if (grow < 1) {
        factor = easeOutBack(Math.max(0, grow));
        still = true;
      }
      if (blob.dyingAt >= 0) {
        factor *= Math.max(0, 1 - Math.max(0, now - blob.dyingAt) / FOAM_POP_SECONDS);
        still = true;
      }
      const size = blob.size * factor;
      this.tmp.copy(blob.position).addScaledVector(blob.normal, size * 0.35);
      this.matrix.compose(this.tmp, this.quaternion, this.scale.set(size, size, size));
      this.mesh.setMatrixAt(index, this.matrix);
    });
    this.mesh.count = this.blobs.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.animating = still;
  }

  dispose() {
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }
}

/** Manchas de suciedad en sitios fijos del cuerpo (fuera de la cara). */
export class DirtSystem {
  readonly mesh: InstancedMesh;
  private readonly root: Object3D;
  private readonly body: Mesh;
  /** Pelo y barba: las manchas no se ponen debajo. */
  private readonly covers: Mesh[];
  private readonly spots: { index: number; size: number; threshold: number }[] = [];
  private readonly material: MeshStandardMaterial;
  private amount = 0;
  private cover = 0;
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly position = new Vector3();
  private readonly normal = new Vector3();
  private readonly scale = new Vector3();

  constructor(root: Object3D, body: Mesh, covers: Mesh[] = []) {
    this.root = root;
    this.body = body;
    this.covers = covers;
    this.material = new MeshStandardMaterial({
      color: '#6B4A2E',
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.pickSpots();
    this.mesh = new InstancedMesh(new SphereGeometry(1, 10, 6), this.material, this.spots.length);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'Suciedad';
    root.add(this.mesh);
    this.relayout();
  }

  /** Suciedad de 0 (limpia) a 1 (muy sucia). */
  setAmount(amount: number) {
    this.amount = Math.min(1, Math.max(0, amount));
    this.refresh();
  }

  /** Cuánto la tapa la espuma (0–1). */
  setCover(cover: number) {
    if (Math.abs(cover - this.cover) < 0.01) return;
    this.cover = cover;
    this.refresh();
  }

  /** Vuelve a colocar las manchas (tras cambiar la forma del cuerpo con el peso). */
  relayout() {
    const position = this.body.geometry.getAttribute('position') as BufferAttribute | undefined;
    const normal = this.body.geometry.getAttribute('normal') as BufferAttribute | undefined;
    if (!position || !normal) return;
    this.spots.forEach((spot, i) => {
      this.normal.fromBufferAttribute(normal, spot.index).normalize();
      this.position.fromBufferAttribute(position, spot.index).addScaledVector(this.normal, 0.004);
      this.quaternion.setFromUnitVectors(UP, this.normal);
      const size = spot.size * Math.min(1, Math.max(0, (this.amount - spot.threshold) / 0.25));
      this.matrix.compose(this.position, this.quaternion, this.scale.set(size, size * 0.18, size));
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }

  private refresh() {
    this.material.opacity = 0.78 * (1 - this.cover);
    this.mesh.visible = this.amount > 0.01 && this.cover < 0.99;
    this.relayout();
  }

  /**
   * Vértices del cuerpo para las manchas: por delante y los lados, sin tocar ojos ni boca ni
   * quedar tapados por el pelo o la barba.
   */
  private pickSpots() {
    const position = this.body.geometry.getAttribute('position') as BufferAttribute | undefined;
    const normal = this.body.geometry.getAttribute('normal') as BufferAttribute | undefined;
    if (!position) return;
    // Generador determinista: las manchas salen siempre en los mismos sitios.
    let seed = 20261213;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const candidates: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      const face = y > 0.36 && y < 0.92 && Math.abs(x) < 0.42 && z > 0;
      if (z > -0.05 && y > 0.08 && y < 0.88 && !face) candidates.push(i);
    }
    const chosen: { index: number; point: Vector3 }[] = [];
    for (let attempts = 0; attempts < 400 && chosen.length < 11 && candidates.length; attempts++) {
      const index = candidates[Math.floor(random() * candidates.length)];
      const point = new Vector3().fromBufferAttribute(position, index);
      if (chosen.some((spot) => spot.point.distanceTo(point) < 0.2)) continue;
      if (normal && this.isCovered(point, new Vector3().fromBufferAttribute(normal, index)))
        continue;
      chosen.push({ index, point });
    }
    chosen.forEach((spot, i) =>
      this.spots.push({
        index: spot.index,
        size: 0.035 + random() * 0.035,
        threshold: (i / chosen.length) * 0.6,
      }),
    );
  }

  /** ¿Hay pelo o barba justo encima de este punto del cuerpo (en la dirección de su normal)? */
  private isCovered(point: Vector3, normal: Vector3): boolean {
    if (!this.covers.length || normal.lengthSq() === 0) return false;
    const ray = new Ray(point.clone().addScaledVector(normal.normalize(), 0.002), normal);
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const hit = new Vector3();
    for (const cover of this.covers) {
      const position = cover.geometry.getAttribute('position') as BufferAttribute | undefined;
      if (!position) continue;
      const index = cover.geometry.getIndex();
      const count = index ? index.count : position.count;
      for (let i = 0; i + 2 < count; i += 3) {
        a.fromBufferAttribute(position, index ? index.getX(i) : i);
        b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1);
        c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2);
        if (
          ray.intersectTriangle(a, b, c, false, hit) &&
          hit.distanceTo(ray.origin) < COVER_DISTANCE
        )
          return true;
      }
    }
    return false;
  }
}
