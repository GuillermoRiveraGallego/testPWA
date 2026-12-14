import { BufferAttribute, Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three';

/**
 * Peso visible: ensancha o estrecha SOLO la malla del cuerpo (`Cuerpo`) y desplaza ojos, orejas,
 * boca y bigotes para que sigan sobre la superficie, sin deformarlos.
 *
 * - El GLB no se modifica: se trabaja sobre una copia de la geometría del cuerpo y de los bigotes,
 *   y al desmontar se restaura todo.
 * - El cuerpo se ensancha en horizontal (X y Z) con un perfil por alturas: mucho en la tripa,
 *   poco en la cabeza y algo menos en los pies, así sigue apoyado en el suelo.
 * - Las animaciones del GLB siguen funcionando: `Gatito` (escala) es el padre de todo y los nodos
 *   que se desplazan (ojos, orejas) solo tienen animada la rotación o la escala, no la posición.
 */

/** Ensanchamiento máximo de la tripa con el peso máximo, y estrechamiento con el mínimo. */
const FAT_GAIN = 0.3;
const THIN_LOSS = 0.12;

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

interface Part {
  node: Object3D;
  rest: Vector3;
  /** Dirección horizontal (unitaria) desde el eje del cuerpo y radio de la superficie. */
  dir: Vector3;
  radius: number;
  height: number;
}

interface SideGeometry {
  mesh: Mesh;
  original: BufferGeometry;
  geometry: BufferGeometry;
  rest: Float32Array;
  sides: { sign: number; dir: Vector3; radius: number; height: number }[];
}

export class BodyShape {
  private readonly body?: Mesh;
  private readonly originalGeometry?: BufferGeometry;
  private readonly geometry?: BufferGeometry;
  private readonly restPositions?: Float32Array;
  private readonly restNormals?: Float32Array;
  private readonly height: number = 1;
  private readonly parts: Part[] = [];
  private readonly whiskers?: SideGeometry;
  private current = 0;

  constructor(root: Object3D) {
    const body = root.getObjectByName('Cuerpo') as Mesh | undefined;
    const position = body?.geometry.getAttribute('position');
    if (!body || !position) return;

    this.body = body;
    this.originalGeometry = body.geometry;
    this.geometry = body.geometry.clone();
    body.geometry = this.geometry;
    this.restPositions = Float32Array.from({ length: position.count * 3 }, (_, i) =>
      position.getComponent(Math.floor(i / 3), i % 3),
    );
    const normal = this.geometry.getAttribute('normal');
    this.restNormals = normal
      ? Float32Array.from({ length: normal.count * 3 }, (_, i) =>
          normal.getComponent(Math.floor(i / 3), i % 3),
        )
      : undefined;
    this.geometry.computeBoundingBox();
    this.height = Math.max(this.geometry.boundingBox?.max.y ?? 1, 0.001);

    // Piezas que se desplazan con la superficie (en el espacio de `Gatito`).
    for (const name of ['Ojo_D', 'Ojo_I', 'Oreja_D', 'Oreja_I']) {
      const node = root.getObjectByName(name);
      if (node) this.addPart(node, node.position.clone());
    }
    const mouth = root.getObjectByName('Boca') as Mesh | undefined;
    if (mouth?.isMesh) {
      mouth.geometry.computeBoundingBox();
      const center = mouth.geometry.boundingBox?.getCenter(new Vector3());
      if (center) this.addPart(mouth, center);
    }
    const whiskers = root.getObjectByName('Bigotes') as Mesh | undefined;
    if (whiskers?.isMesh) this.whiskers = this.prepareWhiskers(whiskers);
  }

  /** Forma de -1 (delgada) a 1 (muy gordita). */
  setShape(shape: number) {
    const value = Math.min(1, Math.max(-1, Number.isFinite(shape) ? shape : 0));
    if (Math.abs(value - this.current) < 0.001 || !this.geometry || !this.restPositions) return;
    this.current = value;
    const k = value >= 0 ? value * FAT_GAIN : value * THIN_LOSS;

    const position = this.geometry.getAttribute('position') as BufferAttribute;
    const normal = this.geometry.getAttribute('normal') as BufferAttribute | undefined;
    const rest = this.restPositions;
    const restNormals = this.restNormals;
    for (let i = 0; i < position.count; i++) {
      const y = rest[i * 3 + 1];
      const s = 1 + k * this.profile(y);
      position.setXYZ(i, rest[i * 3] * s, y, rest[i * 3 + 2] * s);
      if (normal && restNormals) {
        // Normales de un escalado horizontal (inversa transpuesta), normalizadas.
        const nx = restNormals[i * 3] / s;
        const ny = restNormals[i * 3 + 1];
        const nz = restNormals[i * 3 + 2] / s;
        const length = Math.hypot(nx, ny, nz) || 1;
        normal.setXYZ(i, nx / length, ny / length, nz / length);
      }
    }
    position.needsUpdate = true;
    if (normal) normal.needsUpdate = true;
    this.geometry.computeBoundingSphere();
    this.geometry.computeBoundingBox();

    for (const part of this.parts) {
      const offset = part.radius * k * this.profile(part.height);
      part.node.position.copy(part.rest).addScaledVector(part.dir, offset);
    }
    this.moveWhiskers(k);
  }

  /** Factor de anchura máximo actual (para la sombra y la zona táctil). */
  widthFactor(): number {
    return 1 + (this.current >= 0 ? this.current * FAT_GAIN : this.current * THIN_LOSS) * 0.8;
  }

  /**
   * Desplazamiento de la superficie en un punto (espacio de `Gatito`) con la forma actual: lo usan
   * los accesorios para no quedar hundidos.
   */
  offsetAt(point: Vector3, target = new Vector3()): Vector3 {
    const dir = new Vector3(point.x, 0, point.z);
    if (dir.lengthSq() < 1e-6) return target.set(0, 0, 0);
    dir.normalize();
    const k = this.current >= 0 ? this.current * FAT_GAIN : this.current * THIN_LOSS;
    const radius = this.surfaceRadius(point.y, dir) ?? Math.hypot(point.x, point.z);
    return target.copy(dir).multiplyScalar(radius * k * this.profile(point.y));
  }

  /** Deja el modelo como estaba. */
  dispose() {
    if (this.body && this.originalGeometry) {
      this.body.geometry = this.originalGeometry;
      this.geometry?.dispose();
    }
    for (const part of this.parts) part.node.position.copy(part.rest);
    if (this.whiskers) {
      this.whiskers.mesh.geometry = this.whiskers.original;
      this.whiskers.geometry.dispose();
    }
  }

  // -------------------------------------------------------------------------------------------

  /** Cuánto se ensancha cada altura (0–1): sobre todo la tripa. */
  private profile(y: number) {
    const t = y / this.height;
    const belly = 1 - smoothstep(0.35, 0.95, t);
    const feet = 0.75 + 0.25 * smoothstep(0, 0.15, t);
    return (0.3 + 0.7 * belly) * feet;
  }

  /** Distancia horizontal del eje a la superficie del cuerpo, a una altura y en una dirección. */
  private surfaceRadius(y: number, dir: Vector3): number | null {
    const rest = this.restPositions;
    if (!rest) return null;
    let best = -Infinity;
    for (let i = 0; i < rest.length; i += 3) {
      if (Math.abs(rest[i + 1] - y) > 0.05) continue;
      const along = rest[i] * dir.x + rest[i + 2] * dir.z;
      const across = Math.abs(rest[i] * -dir.z + rest[i + 2] * dir.x);
      if (along > 0 && across < 0.09 && along > best) best = along;
    }
    return Number.isFinite(best) ? best : null;
  }

  private addPart(node: Object3D, anchor: Vector3) {
    const dir = new Vector3(anchor.x, 0, anchor.z);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    const radius = this.surfaceRadius(anchor.y, dir) ?? Math.hypot(anchor.x, anchor.z);
    this.parts.push({ node, rest: node.position.clone(), dir, radius, height: anchor.y });
  }

  /** Los bigotes son una sola malla con los dos lados: cada lado se traslada (sin deformarse). */
  private prepareWhiskers(mesh: Mesh): SideGeometry | undefined {
    const original = mesh.geometry;
    const position = original.getAttribute('position');
    if (!position) return undefined;
    const geometry = original.clone();
    mesh.geometry = geometry;
    const rest = Float32Array.from({ length: position.count * 3 }, (_, i) =>
      position.getComponent(Math.floor(i / 3), i % 3),
    );
    const sides = [1, -1].map((sign) => {
      // Raíz de los bigotes de ese lado: los vértices más cercanos al centro.
      const indices: number[] = [];
      for (let i = 0; i < position.count; i++) if (Math.sign(rest[i * 3]) === sign) indices.push(i);
      indices.sort((a, b) => Math.abs(rest[a * 3]) - Math.abs(rest[b * 3]));
      const root = new Vector3();
      const sample = indices.slice(0, Math.max(1, Math.round(indices.length * 0.1)));
      for (const i of sample) root.add(new Vector3(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]));
      root.divideScalar(sample.length);
      const dir = new Vector3(root.x, 0, root.z).normalize();
      const radius = this.surfaceRadius(root.y, dir) ?? Math.hypot(root.x, root.z);
      return { sign, dir, radius, height: root.y };
    });
    return { mesh, original, geometry, rest, sides };
  }

  private moveWhiskers(k: number) {
    const whiskers = this.whiskers;
    if (!whiskers) return;
    const position = whiskers.geometry.getAttribute('position') as BufferAttribute;
    const offsets = whiskers.sides.map((side) =>
      side.dir.clone().multiplyScalar(side.radius * k * this.profile(side.height)),
    );
    const rest = whiskers.rest;
    for (let i = 0; i < position.count; i++) {
      const offset = rest[i * 3] >= 0 ? offsets[0] : offsets[1];
      position.setXYZ(
        i,
        rest[i * 3] + offset.x,
        rest[i * 3 + 1] + offset.y,
        rest[i * 3 + 2] + offset.z,
      );
    }
    position.needsUpdate = true;
    whiskers.geometry.computeBoundingSphere();
  }
}
