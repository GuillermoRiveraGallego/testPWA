import { Box3, Matrix4, Vector3, type Mesh, type Object3D } from 'three';

/**
 * Piezas del GLB que no tienen todas las figuras (ver `characterAssets.ts`).
 *
 * - Capas pegadas al cuerpo (pelo, barba): se deforman con el peso igual que `Cuerpo`, también
 *   reciben espuma en el baño y la coronilla de los sombreros se mide sobre ellas.
 * - Piezas sobre la superficie: no se deforman; se desplazan con ella al cambiar el peso.
 */
export const BODY_LAYERS = ['Pelo', 'Barba'] as const;
export const SURFACE_PARTS = [
  'Ojo_D',
  'Ojo_I',
  'Oreja_D',
  'Oreja_I',
  'Ceja_D',
  'Ceja_I',
  'Pendiente',
] as const;

/** Mallas de las capas pegadas al cuerpo que tiene este modelo. */
export function findBodyLayers(root: Object3D): Mesh[] {
  return BODY_LAYERS.map((name) => root.getObjectByName(name) as Mesh | undefined).filter(
    (mesh): mesh is Mesh => mesh?.isMesh === true,
  );
}

/**
 * Centro de la caja de un nodo en su propio espacio, incluidas sus mallas hijas. Una malla con
 * varios materiales (la boca: labios, interior y lengua) llega de three.js como un grupo de
 * mallas, así que no basta con mirar la geometría del nodo.
 */
export function localCenter(node: Object3D, target = new Vector3()): Vector3 | null {
  node.updateWorldMatrix(true, true);
  const toLocal = new Matrix4().copy(node.matrixWorld).invert();
  const box = new Box3();
  const part = new Box3();
  const matrix = new Matrix4();
  node.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    part
      .copy(mesh.geometry.boundingBox)
      .applyMatrix4(matrix.multiplyMatrices(toLocal, mesh.matrixWorld));
    box.union(part);
  });
  return box.isEmpty() ? null : box.getCenter(target);
}
