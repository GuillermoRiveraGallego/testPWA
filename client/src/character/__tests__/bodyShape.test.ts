import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Box3,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { AccessoryRig } from '../accessories.ts';
import { BodyShape } from '../bodyShape.ts';
import { localCenter } from '../rigParts.ts';

const sphere = (radius: number, y: number) => {
  const geometry = new SphereGeometry(radius, 32, 16);
  geometry.translate(0, y, 0);
  return geometry;
};

const mesh = (name: string, geometry: BufferGeometry) => {
  const m = new Mesh(geometry, new MeshBasicMaterial());
  m.name = name;
  return m;
};

/**
 * Figura mínima con pelo, barba, cejas y una boca de varios materiales (un grupo de mallas, como
 * la carga three.js): `Gatito` > `Cuerpo`, `Pelo`, `Barba`, `Ceja_D`, `Ceja_I`, `Boca`.
 */
function fakeBeardedModel() {
  const root = new Group();
  root.name = 'Gatito';
  const body = mesh('Cuerpo', sphere(0.5, 0.5));
  // Capas algo más grandes que el cuerpo: el pelo arriba y la barba delante, abajo.
  const hair = sphere(0.52, 0.5);
  hair.translate(0, 0.03, 0);
  const beard = sphere(0.52, 0.5);
  root.add(body, mesh('Pelo', hair), mesh('Barba', beard));
  for (const [name, x] of [
    ['Ceja_D', 0.13],
    ['Ceja_I', -0.13],
  ] as const) {
    const brow = new Group();
    brow.name = name;
    brow.position.set(x, 0.7, 0.4);
    root.add(brow);
  }
  const mouth = new Group();
  mouth.name = 'Boca';
  const lips = sphere(0.05, 0.35);
  lips.translate(0, 0, 0.47);
  const tongue = sphere(0.01, 0.35);
  tongue.translate(0, 0, 0.47);
  mouth.add(mesh('Boca_1', lips), mesh('Boca_2', tongue));
  root.add(mouth);
  return { root, body, mouth };
}

const width = (target: Mesh) =>
  new Box3()
    .setFromBufferAttribute(target.geometry.getAttribute('position') as never)
    .getSize(new Vector3()).x;

describe('forma del cuerpo (peso)', () => {
  it('ensancha el pelo y la barba con el mismo perfil que el cuerpo y lo restaura todo', () => {
    const { root } = fakeBeardedModel();
    const meshes = ['Cuerpo', 'Pelo', 'Barba'].map((name) => root.getObjectByName(name) as Mesh);
    const originals = meshes.map((m) => m.geometry);
    const before = meshes.map(width);
    const shape = new BodyShape(root);
    shape.setShape(1);
    const after = meshes.map(width);
    meshes.forEach((m, i) => assert.ok(after[i] > before[i] * 1.05, `${m.name} se ensancha`));
    // Mismo campo de deformación: un punto de la barba a la altura de la tripa crece como el cuerpo.
    const ratio = (m: Mesh, y: number) => {
      const position = m.geometry.getAttribute('position');
      let best = 0;
      for (let i = 0; i < position.count; i++)
        if (Math.abs(position.getY(i) - y) < 0.02) best = Math.max(best, position.getX(i));
      return best;
    };
    const bodyGrowth = ratio(meshes[0], 0.4) / 0.5;
    const beardGrowth = ratio(meshes[2], 0.4) / 0.52;
    assert.ok(Math.abs(bodyGrowth - beardGrowth) < 0.02, 'la barba sigue pegada al cuerpo');
    shape.dispose();
    meshes.forEach((m, i) => assert.equal(m.geometry, originals[i], `${m.name} restaurada`));
  });

  it('desplaza las cejas y la boca (aunque sea un grupo de mallas) sin deformarlas', () => {
    const { root, mouth } = fakeBeardedModel();
    const brow = root.getObjectByName('Ceja_D') as Group;
    const shape = new BodyShape(root);
    shape.setShape(1);
    assert.ok(brow.position.x > 0.13 && brow.position.z > 0.4, 'la ceja sale con la superficie');
    assert.ok(mouth.position.z > 0.01, 'la boca sale con la tripa');
    shape.dispose();
    assert.deepEqual(brow.position.toArray(), [0.13, 0.7, 0.4]);
    assert.deepEqual(mouth.position.toArray(), [0, 0, 0]);
  });

  it('el centro de la boca tiene en cuenta todas sus mallas', () => {
    const { mouth } = fakeBeardedModel();
    const center = localCenter(mouth);
    assert.ok(center);
    assert.ok(Math.abs(center.y - 0.35) < 1e-6 && Math.abs(center.z - 0.47) < 1e-6);
  });

  it('el sombrero se apoya sobre el pelo, no sobre la cabeza', () => {
    const { root } = fakeBeardedModel();
    const rig = new AccessoryRig(root);
    rig.setEquipment({ head: 'hat_top' });
    const hat = root.getObjectByName('Accesorio_hat_top');
    // Coronilla del cuerpo en 1,0; la del pelo en 1,05.
    assert.ok(hat && hat.position.y > 1.0, 'por encima del pelo');
  });
});
