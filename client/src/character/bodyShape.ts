import { BufferAttribute, Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three';
import { findBodyLayers, localCenter, SURFACE_PARTS } from './rigParts.ts';

/**
 * Peso visible: ensancha o estrecha el cuerpo (`Cuerpo`) y las capas pegadas a él (pelo y barba,
 * si la figura las tiene) y desplaza ojos, orejas, cejas, pendiente, boca y bigotes para que sigan
 * sobre la superficie, sin deformarlos.
 *
 * - El GLB no se modifica: se trabaja sobre copias de las geometrías, y al desmontar se restaura
 *   todo.
 * - El cuerpo se ensancha en horizontal (X y Z) con un perfil por alturas: mucho en la tripa,
 *   poco en la cabeza y algo menos en los pies, así sigue apoyado en el suelo. Pelo y barba usan el
 *   mismo campo de deformación (mismas alturas que el cuerpo), así siguen pegados a él.
 * - Las animaciones del GLB siguen funcionando: `Gatito` (escala) es el padre de todo y los nodos
 *   que se desplazan (ojos, orejas, cejas) solo tienen animada la rotación o la escala, no la
 *   posición (las cejas animan su malla hija).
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

/** Malla que se deforma con el peso (cuerpo, pelo, barba), sobre una copia de su geometría. */
interface Layer {
  mesh: Mesh;
  original: BufferGeometry;
  geometry: BufferGeometry;
  rest: Float32Array;
  restNormals?: Float32Array;
}

const copyAttribute = (attribute: { count: number; getComponent(i: number, c: number): number }) =>
  Float32Array.from({ length: attribute.count * 3 }, (_, i) =>
    attribute.getComponent(Math.floor(i / 3), i % 3),
  );

function prepareLayer(mesh: Mesh): Layer | undefined {
  const position = mesh.geometry.getAttribute('position');
  if (!position) return undefined;
  const original = mesh.geometry;
  const geometry = original.clone();
  mesh.geometry = geometry;
  const normal = geometry.getAttribute('normal');
  return {
    mesh,
    original,
    geometry,
    rest: copyAttribute(position),
    restNormals: normal ? copyAttribute(normal) : undefined,
  };
}

export class BodyShape {
  /** El cuerpo (primera capa): de él salen las alturas y la superficie. */
  private readonly body?: Layer;
  private readonly layers: Layer[] = [];
  private readonly height: number = 1;
  private readonly parts: Part[] = [];
  private readonly whiskers?: SideGeometry;
  private current = 0;

  constructor(root: Object3D) {
    const bodyMesh = root.getObjectByName('Cuerpo') as Mesh | undefined;
    const body = bodyMesh?.isMesh ? prepareLayer(bodyMesh) : undefined;
    if (!body) return;

    this.body = body;
    this.layers.push(body);
    body.geometry.computeBoundingBox();
    this.height = Math.max(body.geometry.boundingBox?.max.y ?? 1, 0.001);
    for (const mesh of findBodyLayers(root)) {
      const layer = prepareLayer(mesh);
      if (layer) this.layers.push(layer);
    }

    // Piezas que se desplazan con la superficie (en el espacio de `Gatito`).
    for (const name of SURFACE_PARTS) {
      const node = root.getObjectByName(name);
      if (node) this.addPart(node, node.position.clone());
    }
    // La boca puede ser una malla o un grupo (varios materiales): se usa el centro de todo.
    const mouth = root.getObjectByName('Boca');
    const center = mouth ? localCenter(mouth) : null;
    if (mouth && center) this.addPart(mouth, center.applyMatrix4(mouth.matrix));
    const whiskers = root.getObjectByName('Bigotes') as Mesh | undefined;
    if (whiskers?.isMesh) this.whiskers = this.prepareWhiskers(whiskers);
  }

  /** Forma de -1 (delgada) a 1 (muy gordita). */
  setShape(shape: number) {
    const value = Math.min(1, Math.max(-1, Number.isFinite(shape) ? shape : 0));
    if (Math.abs(value - this.current) < 0.001 || !this.body) return;
    this.current = value;
    const k = value >= 0 ? value * FAT_GAIN : value * THIN_LOSS;

    for (const layer of this.layers) this.deform(layer, k);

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
    for (const layer of this.layers) {
      layer.mesh.geometry = layer.original;
      layer.geometry.dispose();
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

  /**
   * Ensancha una capa: escala horizontal por alturas (las del cuerpo), con sus normales. El campo
   * es el mismo para todas las capas, así el pelo y la barba siguen pegados al cuerpo.
   */
  private deform(layer: Layer, k: number) {
    const position = layer.geometry.getAttribute('position') as BufferAttribute;
    const normal = layer.geometry.getAttribute('normal') as BufferAttribute | undefined;
    const { rest, restNormals } = layer;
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
    layer.geometry.computeBoundingSphere();
    layer.geometry.computeBoundingBox();
  }

  /** Distancia horizontal del eje a la superficie del cuerpo, a una altura y en una dirección. */
  private surfaceRadius(y: number, dir: Vector3): number | null {
    const rest = this.body?.rest;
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
