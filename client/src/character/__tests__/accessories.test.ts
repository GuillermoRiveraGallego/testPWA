import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Group, Mesh, MeshBasicMaterial, SphereGeometry, type Object3D } from 'three';
import { AccessoryRig } from '../accessories.ts';

/** Modelo mínimo con los nombres del GLB: `Gatito` > `Cuerpo`, `Ojo_D`, `Ojo_I`. */
function fakeModel() {
  const root = new Group();
  root.name = 'Gatito';
  const geometry = new SphereGeometry(0.6, 32, 16);
  geometry.translate(0, 0.5, 0);
  const body = new Mesh(geometry, new MeshBasicMaterial());
  body.name = 'Cuerpo';
  root.add(body);
  for (const [name, x] of [
    ['Ojo_D', 0.15],
    ['Ojo_I', -0.15],
  ] as const) {
    const eye = new Group();
    eye.name = name;
    eye.position.set(x, 0.67, 0.25);
    root.add(eye);
  }
  return { root, body };
}

const accessories = (root: Object3D) =>
  root.children.filter((child) => child.name.startsWith('Accesorio_')).map((child) => child.name);

describe('accesorios 3D', () => {
  it('pone uno por ranura, los cambia y los quita', () => {
    const { root } = fakeModel();
    const rig = new AccessoryRig(root);
    rig.setEquipment({ head: 'crown_gold', face: 'glasses_round', neck: 'scarf_blue' });
    assert.deepEqual(accessories(root).sort(), [
      'Accesorio_crown_gold',
      'Accesorio_glasses_round',
      'Accesorio_scarf_blue',
    ]);
    rig.setEquipment({ head: 'hat_top', face: 'glasses_round' });
    assert.deepEqual(accessories(root).sort(), ['Accesorio_glasses_round', 'Accesorio_hat_top']);
    rig.dispose();
    assert.deepEqual(accessories(root), []);
  });

  it('recolocar (al cambiar el peso) termina y no duplica los del cuello', () => {
    const { root, body } = fakeModel();
    const rig = new AccessoryRig(root);
    rig.setEquipment({ head: 'bow_pink', neck: 'necklace_bell' });
    body.geometry.scale(1.3, 1, 1.3);
    rig.relayout();
    rig.relayout();
    assert.deepEqual(accessories(root).sort(), ['Accesorio_bow_pink', 'Accesorio_necklace_bell']);
  });

  it('el sombrero va en la coronilla y las gafas delante de los ojos', () => {
    const { root } = fakeModel();
    const rig = new AccessoryRig(root);
    rig.setEquipment({ head: 'hat_top', face: 'glasses_sun' });
    const hat = root.getObjectByName('Accesorio_hat_top');
    const glasses = root.getObjectByName('Accesorio_glasses_sun');
    assert.ok(hat && hat.position.y > 1, 'encima de la cabeza');
    assert.ok(glasses && glasses.position.z > 0.25 && Math.abs(glasses.position.y - 0.67) < 1e-6);
  });

  it('desconocidos se ignoran sin romper nada', () => {
    const { root } = fakeModel();
    const rig = new AccessoryRig(root);
    rig.setEquipment({ head: 'no_existe' });
    assert.deepEqual(accessories(root), []);
  });
});
