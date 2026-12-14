import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { advanceVitals } from '../petMath.ts';
import { PetStore } from '../PetStore.ts';
import type { NeedValues, PetRules } from '../petTypes.ts';
import { FakeClock, FakePetServer, MemoryStorage } from './fakes.ts';

const HOUR = 3_600_000;
const ALICE = 'user-alice';
const RULES: Pick<PetRules, 'decayPerHour' | 'weight' | 'sleep'> = {
  decayPerHour: { hunger: 4, hygiene: 3, happiness: 2.5, energy: 3.5 },
  weight: { min: 3, max: 12, ideal: 5, lossPerHour: 0 },
  sleep: { energyPerHour: 12.5, decayFactor: 0.5, maxEnergyToSleep: 90 },
};
const needs = (energy: number): NeedValues => ({ hunger: 80, hygiene: 70, happiness: 90, energy });

describe('sueño: cálculo por tramos (igual que el servidor)', () => {
  it('dormida: la energía sube y el resto baja a la mitad', () => {
    const after = advanceVitals({ needs: needs(30), weight: 5, sleeping: true }, RULES, 2 * HOUR);
    assert.equal(after.sleeping, true);
    assert.equal(after.needs.energy, 55);
    assert.equal(after.needs.hunger, 80 - 2 * 4 * 0.5);
  });

  it('se despierta sola al llenarse la energía y luego sigue como despierta', () => {
    const after = advanceVitals({ needs: needs(80), weight: 5, sleeping: true }, RULES, 10 * HOUR);
    assert.equal(after.sleeping, false);
    assert.ok(Math.abs(after.needs.energy - (100 - 3.5 * 8.4)) < 1e-9);
    assert.ok(Math.abs(after.needs.hunger - (80 - 4 * 0.5 * 1.6 - 4 * 8.4)) < 1e-9);
  });

  it('por partes da lo mismo que de una vez', () => {
    for (let i = 0; i < 200; i++) {
      const start = { needs: needs(Math.random() * 100), weight: 5, sleeping: Math.random() < 0.7 };
      const total = Math.random() * 30 * HOUR;
      const split = Math.random() * total;
      const once = advanceVitals(start, RULES, total);
      const twice = advanceVitals(advanceVitals(start, RULES, split), RULES, total - split);
      assert.equal(once.sleeping, twice.sleeping);
      for (const key of ['hunger', 'hygiene', 'happiness', 'energy'] as const) {
        assert.ok(Math.abs(once.needs[key] - twice.needs[key]) < 1e-9, key);
      }
    }
  });
});

describe('dormir y despertar', () => {
  async function withPet() {
    const server = new FakePetServer();
    const clock = new FakeClock();
    let requests = 0;
    const store = new PetStore({
      userId: ALICE,
      api: server.apiFor(ALICE),
      storage: new MemoryStorage(),
      clock,
      newRequestId: () => `req-${++requests}`,
      delay: () => Promise.resolve(),
    });
    store.setRemoteAvailable(true);
    await store.refresh();
    await store.create('Dormilona');
    return { server, clock, store };
  }

  it('sin sueño no se duerme; cansada sí, y sigue durmiendo con la app cerrada', async () => {
    const { server, clock, store } = await withPet();
    const notTired = await store.perform({ type: 'sleep' });
    assert.equal(!notTired.ok && notTired.reason, 'not_tired');

    server.advance(20 * HOUR);
    clock.advance(20 * HOUR);
    const outcome = await store.perform({ type: 'sleep' });
    assert.ok(outcome.ok);
    assert.equal(store.vitals()?.sleeping, true);

    // App cerrada 3 horas: al volver, la copia local y el servidor coinciden.
    server.advance(3 * HOUR);
    clock.advance(3 * HOUR);
    const projected = store.vitals();
    await store.refresh();
    assert.equal(projected?.sleeping, true);
    assert.equal(store.vitals()?.needs.energy, projected?.needs.energy);
    assert.equal(store.vitals()?.needs.energy, 100 - 20 * 3.5 + 3 * 12.5);
  });

  it('dormida no come, no se baña y las caricias no dan recompensa; al despertar, sí', async () => {
    const { server, clock, store } = await withPet();
    server.advance(20 * HOUR);
    clock.advance(20 * HOUR);
    await store.perform({ type: 'sleep' });
    const feed = await store.perform({ type: 'feed', itemId: 'apple' });
    assert.equal(!feed.ok && feed.reason, 'sleeping');
    const wash = await store.perform({ type: 'wash' });
    assert.equal(!wash.ok && wash.reason, 'sleeping');
    assert.equal(await store.pet(), 0);

    const wake = await store.perform({ type: 'wake' });
    assert.ok(wake.ok);
    assert.equal(store.vitals()?.sleeping, false);
    assert.ok((await store.perform({ type: 'feed', itemId: 'apple' })).ok);
  });
});
