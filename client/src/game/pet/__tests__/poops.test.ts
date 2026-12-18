import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePetPayload } from '../petPayload.ts';
import { forgetCleaned, poopsDue, visiblePoops } from '../poops.ts';

const THRESHOLDS = [55, 35, 15];

describe('cacas', () => {
  it('salen más cuanto más sucia está (hasta 3)', () => {
    assert.deepEqual(poopsDue(100, THRESHOLDS), []);
    assert.deepEqual(poopsDue(55, THRESHOLDS), []);
    assert.deepEqual(poopsDue(54.9, THRESHOLDS), [0]);
    assert.deepEqual(poopsDue(30, THRESHOLDS), [0, 1]);
    assert.deepEqual(poopsDue(0, THRESHOLDS), [0, 1, 2]);
  });

  it('las recogidas no se ven', () => {
    assert.deepEqual(visiblePoops(30, [0], THRESHOLDS), [1]);
    assert.deepEqual(visiblePoops(30, [0, 1], THRESHOLDS), []);
    assert.deepEqual(visiblePoops(10, [0, 1], THRESHOLDS), [2]);
  });

  it('tras el baño se olvidan las recogidas y pueden volver a salir', () => {
    assert.deepEqual(forgetCleaned([0, 1], 30, THRESHOLDS), [0, 1]);
    assert.deepEqual(forgetCleaned([0, 1], 40, THRESHOLDS), [0]);
    assert.deepEqual(forgetCleaned([0, 1], 100, THRESHOLDS), []);
    assert.deepEqual(visiblePoops(50, forgetCleaned([0, 1], 100, THRESHOLDS), THRESHOLDS), [0]);
  });
});

describe('cacas en la respuesta del servidor', () => {
  const base = {
    pet: {
      id: 'p',
      name: 'Michi',
      weight: 5,
      hunger: 100,
      hygiene: 40,
      happiness: 100,
      energy: 100,
      level: 1,
      experience: 0,
      coins: 100,
      revision: 0,
      created_at: '',
      updated_at: '',
      last_interaction_at: '',
      sleeping_since_ms: null,
    },
    server_now_ms: 1,
    next_level_experience: 100,
    max_level: 99,
    level_up_coins_next: 60,
    decay_per_hour: { hunger: 4, hygiene: 3, happiness: 2.5, energy: 2.5 },
    pet_reward: { amount: 5, cooldown_seconds: 600, available_at_ms: null },
  };

  it('lee umbrales, monedas y recogidas', () => {
    const parsed = parsePetPayload({
      ...base,
      poops: { thresholds: [55.0, 35.0, 15.0], coins: 3, collected: [0] },
    });
    assert.deepEqual(parsed.poops, { thresholds: [55, 35, 15], coins: 3, collected: [0] });
  });

  it('una respuesta antigua (sin cacas) usa los umbrales por defecto y no paga', () => {
    const parsed = parsePetPayload(base);
    assert.deepEqual(parsed.poops, { thresholds: [55, 35, 15], coins: 0, collected: [] });
  });
});
