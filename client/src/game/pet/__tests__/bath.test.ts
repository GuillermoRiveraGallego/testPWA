import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dirtFromHygiene } from '../petMath.ts';
import { PetStore } from '../PetStore.ts';
import { FakeClock, FakePetServer, MemoryStorage } from './fakes.ts';

const HOUR = 3_600_000;
const ALICE = 'user-alice';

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
  await store.create('Burbujas');
  return { server, clock, store };
}

describe('baño', () => {
  it('limpia no se baña y no da recompensa', async () => {
    const { store, server } = await withPet();
    const outcome = await store.perform({ type: 'wash' });
    assert.equal(!outcome.ok && outcome.reason, 'already_clean');
    assert.equal(server.pets.get(ALICE)?.revision, 0);
  });

  it('sucia: higiene al 100 %, experiencia y felicidad; repetir enseguida no da más', async () => {
    const { store, server, clock } = await withPet();
    server.advance(20 * HOUR);
    clock.advance(20 * HOUR);
    const outcome = await store.perform({ type: 'wash' });
    assert.ok(outcome.ok);
    assert.equal(outcome.result.effects.hygiene, 60);
    assert.equal(outcome.result.data.rewarded, true);
    const pet = store.getState().snapshot?.pet;
    assert.equal(pet?.needs.hygiene, 100);
    assert.equal(pet?.experience, 4);
    assert.equal(pet?.needs.happiness, 100 - 20 * 2.5 + 3);

    const again = await store.perform({ type: 'wash' });
    assert.equal(!again.ok && again.reason, 'already_clean');
    assert.equal(store.getState().snapshot?.pet.experience, 4);
  });

  it('casi limpia: se baña pero sin recompensa', async () => {
    const { store, server, clock } = await withPet();
    server.advance(2 * HOUR);
    clock.advance(2 * HOUR);
    const outcome = await store.perform({ type: 'wash' });
    assert.ok(outcome.ok);
    assert.equal(outcome.result.data.rewarded, false);
    assert.equal(store.getState().snapshot?.pet.experience, 0);
  });

  it('la suciedad visible depende de la higiene', () => {
    assert.equal(dirtFromHygiene(100), 0);
    assert.equal(dirtFromHygiene(60), 0);
    assert.equal(dirtFromHygiene(35), 0.5);
    assert.equal(dirtFromHygiene(10), 1);
    assert.equal(dirtFromHygiene(0), 1);
  });
});
