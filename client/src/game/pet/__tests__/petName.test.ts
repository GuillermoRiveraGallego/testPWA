import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizePetName, validatePetName } from '../petName.ts';

describe('nombre de la mascota', () => {
  it('se normaliza como en el servidor', () => {
    assert.equal(normalizePetName('  Michi   Pelusa  '), 'Michi Pelusa');
  });

  it('acepta de 1 a 20 caracteres (contando caracteres, no bytes)', () => {
    assert.equal(validatePetName('M'), null);
    assert.equal(validatePetName('Ñandú Pequeñito Gris'), null);
    assert.equal(validatePetName('🐱'.repeat(20)), null);
    assert.ok(validatePetName('x'.repeat(21)));
  });

  it('rechaza nombres vacíos o con caracteres de control', () => {
    assert.ok(validatePetName(''));
    assert.ok(validatePetName('    '));
    assert.ok(validatePetName('Mi\u0007chi'));
  });
});
