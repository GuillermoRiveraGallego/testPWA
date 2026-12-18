import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampNeed,
  decayNeeds,
  elapsedSinceSnapshotMs,
  isSnapshotNewer,
  moodFromNeeds,
  petRewardRemainingMs,
  projectNeeds,
} from '../petMath.ts';
import type { NeedValues, PetRules, PetSnapshot } from '../petTypes.ts';
import { FakeClock } from './fakes.ts';

const HOUR = 3_600_000;
const RATES: NeedValues = { hunger: 4, hygiene: 3, happiness: 2.5, energy: 3.5 };
const FULL: NeedValues = { hunger: 100, hygiene: 100, happiness: 100, energy: 100 };
const RULES: PetRules = {
  decayPerHour: RATES,
  petReward: { amount: 5, cooldownSeconds: 600 },
  nextLevelExperience: 100,
  maxLevel: 99,
  levelUpCoinsNext: 60,
  weight: { min: 3, max: 12, ideal: 5, lossPerHour: 0.008 },
  feedFullThreshold: 95,
  sleep: { energyPerHour: 12.5, decayFactor: 0.5, maxEnergyToSleep: 90 },
};

function snapshot(clock: FakeClock, overrides: Partial<PetSnapshot> = {}): PetSnapshot {
  return {
    pet: {
      id: 'pet-1',
      name: 'Michi',
      weight: 5,
      level: 1,
      experience: 0,
      coins: 100,
      needs: FULL,
      revision: 0,
      createdAt: '',
      updatedAt: '',
      lastInteractionAt: '',
      sleepingSinceMs: null,
    },
    serverNowMs: 1_000_000,
    rules: RULES,
    petRewardAvailableAtMs: null,
    inventory: {},
    equipment: {},
    records: {},
    minigames: {},
    minigameToday: { coins: 0, experience: 0, coinCap: 400, experienceCap: 300 },
    poops: { thresholds: [55, 35, 15], coins: 3, collected: [] },
    receivedAtMonotonicMs: clock.monotonicNow(),
    receivedAtWallMs: clock.wallNow(),
    ...overrides,
  };
}

describe('deterioro de las necesidades', () => {
  it('baja de forma lineal con las velocidades del servidor', () => {
    assert.deepEqual(decayNeeds(FULL, RATES, 10 * HOUR), {
      hunger: 60,
      hygiene: 70,
      happiness: 75,
      energy: 65,
    });
  });

  it('se queda entre 0 y 100 (la mascota nunca muere ni supera el máximo)', () => {
    const after = decayNeeds(FULL, RATES, 1000 * HOUR);
    for (const value of Object.values(after)) assert.equal(value, 0);
    assert.equal(clampNeed(150), 100);
    assert.equal(clampNeed(-3), 0);
    assert.equal(clampNeed(Number.NaN), 0);
  });

  it('aplicarlo por tramos da lo mismo que de una vez (no se aplica dos veces)', () => {
    const once = decayNeeds(FULL, RATES, 30 * HOUR);
    const steps = decayNeeds(
      decayNeeds(decayNeeds(FULL, RATES, 7 * HOUR), RATES, 13 * HOUR),
      RATES,
      10 * HOUR,
    );
    for (const id of Object.keys(once) as (keyof NeedValues)[]) {
      assert.ok(Math.abs(once[id] - steps[id]) < 1e-9, id);
    }
  });

  it('un tiempo negativo no cambia nada', () => {
    assert.deepEqual(decayNeeds(FULL, RATES, -5 * HOUR), FULL);
  });
});

describe('tiempo transcurrido y reloj del dispositivo', () => {
  it('en la misma sesión usa el reloj monotónico', () => {
    const clock = new FakeClock();
    const snap = snapshot(clock);
    clock.advance(2 * HOUR);
    assert.equal(elapsedSinceSnapshotMs(snap, clock), 2 * HOUR);
  });

  it('atrasar la hora del móvil no devuelve necesidades', () => {
    const clock = new FakeClock();
    const snap = snapshot(clock);
    clock.advance(5 * HOUR);
    const honest = projectNeeds(snap, clock);
    clock.setWallOffset(-48 * HOUR);
    assert.deepEqual(projectNeeds(snap, clock), honest);
  });

  it('adelantar la hora del móvil solo puede perjudicar (más deterioro, nunca menos)', () => {
    const clock = new FakeClock();
    const snap = snapshot(clock);
    clock.advance(1 * HOUR);
    const honest = projectNeeds(snap, clock);
    clock.setWallOffset(24 * HOUR);
    const cheated = projectNeeds(snap, clock);
    for (const id of Object.keys(honest) as (keyof NeedValues)[])
      assert.ok(cheated[id] <= honest[id]);
  });

  it('copia local de otra sesión: usa la hora del dispositivo, nunca un tiempo negativo', () => {
    const clock = new FakeClock();
    const cached = { ...snapshot(clock), receivedAtMonotonicMs: null };
    clock.setWallOffset(-10 * HOUR);
    assert.equal(elapsedSinceSnapshotMs(cached, clock), 0);
    assert.deepEqual(projectNeeds(cached, clock), FULL);
  });
});

describe('orden de las respuestas', () => {
  it('manda la revisión y, a igual revisión, la hora del servidor', () => {
    const clock = new FakeClock();
    const base = snapshot(clock);
    const newerRevision = { ...base, pet: { ...base.pet, revision: 2 }, serverNowMs: 1 };
    const sameRevisionLater = { ...base, serverNowMs: base.serverNowMs + 10 };
    assert.ok(isSnapshotNewer(newerRevision, base));
    assert.ok(!isSnapshotNewer(base, newerRevision));
    assert.ok(isSnapshotNewer(sameRevisionLater, base));
    assert.ok(!isSnapshotNewer(base, sameRevisionLater));
  });
});

describe('tiempo de espera de las caricias', () => {
  it('se calcula con la hora estimada del servidor', () => {
    const clock = new FakeClock();
    const snap = snapshot(clock, { petRewardAvailableAtMs: 1_000_000 + 600_000 });
    assert.equal(petRewardRemainingMs(snap, clock), 600_000);
    clock.advance(400_000);
    assert.equal(petRewardRemainingMs(snap, clock), 200_000);
    clock.setWallOffset(-HOUR); // cambiar la hora no acorta la espera
    assert.equal(petRewardRemainingMs(snap, clock), 200_000);
    clock.advance(300_000);
    assert.equal(petRewardRemainingMs(snap, clock), 0);
  });
});

describe('ánimo', () => {
  it('necesidades altas: alegre', () => {
    const mood = moodFromNeeds({ hunger: 95, hygiene: 92, happiness: 96, energy: 90 });
    assert.ok(mood.cheer > 0.5 && mood.sad === 0 && mood.tired === 0);
  });
  it('felicidad baja: triste', () => {
    assert.equal(moodFromNeeds({ ...FULL, happiness: 10 }).sad, 1);
    assert.equal(moodFromNeeds({ ...FULL, happiness: 50 }).sad, 0);
  });
  it('energía baja: cansada (y entonces no está alegre)', () => {
    const mood = moodFromNeeds({ ...FULL, energy: 5 });
    assert.equal(mood.tired, 1);
    assert.equal(mood.cheer, 0);
  });
});
