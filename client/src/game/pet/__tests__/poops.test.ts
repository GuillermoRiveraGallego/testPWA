import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { forgetCleaned, poopsDue, visiblePoops } from '../poops.ts';

describe('cacas', () => {
  it('salen más cuanto más sucia está (hasta 3)', () => {
    assert.deepEqual(poopsDue(100), []);
    assert.deepEqual(poopsDue(55), []);
    assert.deepEqual(poopsDue(54.9), [0]);
    assert.deepEqual(poopsDue(30), [0, 1]);
    assert.deepEqual(poopsDue(0), [0, 1, 2]);
  });

  it('las recogidas no se ven', () => {
    assert.deepEqual(visiblePoops(30, [0]), [1]);
    assert.deepEqual(visiblePoops(30, [0, 1]), []);
    assert.deepEqual(visiblePoops(10, [0, 1]), [2]);
  });

  it('tras el baño se olvidan las recogidas y pueden volver a salir', () => {
    assert.deepEqual(forgetCleaned([0, 1], 30), [0, 1]);
    assert.deepEqual(forgetCleaned([0, 1], 40), [0]);
    assert.deepEqual(forgetCleaned([0, 1], 100), []);
    assert.deepEqual(visiblePoops(50, forgetCleaned([0, 1], 100)), [0]);
  });
});
