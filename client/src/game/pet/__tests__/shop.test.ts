import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PetStore } from '../PetStore.ts';
import { FakeClock, FakePetServer, MemoryStorage } from './fakes.ts';

const ALICE = 'user-alice';
const BOB = 'user-bob';

async function player(server: FakePetServer, userId = ALICE, storage = new MemoryStorage()) {
  let requests = 0;
  const store = new PetStore({
    userId,
    api: server.apiFor(userId),
    storage,
    clock: new FakeClock(),
    newRequestId: () => `${userId}-req-${++requests}`,
    delay: () => Promise.resolve(),
  });
  store.setRemoteAvailable(true);
  await store.refresh();
  if (store.getState().status === 'needs-name') await store.create('Presumida');
  return { store, storage };
}

describe('tienda y personalización', () => {
  it('comprar un accesorio, ponérselo, cambiarlo y quitárselo', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);

    const notOwned = await store.perform({ type: 'equip', itemId: 'bow_pink' });
    assert.equal(!notOwned.ok && notOwned.reason, 'not_owned_item');

    assert.ok((await store.perform({ type: 'buy', itemId: 'bow_pink', quantity: 1 })).ok);
    assert.equal(store.getState().snapshot?.pet.coins, 50);
    const again = await store.perform({ type: 'buy', itemId: 'bow_pink', quantity: 1 });
    assert.equal(!again.ok && again.reason, 'already_owned');
    const locked = await store.perform({ type: 'buy', itemId: 'crown_gold', quantity: 1 });
    assert.equal(!locked.ok && locked.reason, 'level_locked');

    assert.ok((await store.perform({ type: 'equip', itemId: 'bow_pink' })).ok);
    assert.deepEqual(store.getState().snapshot?.equipment, { head: 'bow_pink' });
    const revision = server.pets.get(ALICE)?.revision;
    const twice = await store.perform({ type: 'equip', itemId: 'bow_pink' });
    assert.equal(!twice.ok && twice.reason, 'already_equipped');
    assert.equal(server.pets.get(ALICE)?.revision, revision, 'equipar otra vez no escribe');

    const food = await store.perform({ type: 'equip', itemId: 'apple' });
    assert.equal(!food.ok && food.reason, 'not_equippable');

    assert.ok((await store.perform({ type: 'unequip', slot: 'head' })).ok);
    assert.deepEqual(store.getState().snapshot?.equipment, {});
    const nothing = await store.perform({ type: 'unequip', slot: 'head' });
    assert.equal(!nothing.ok && nothing.reason, 'not_equipped');
  });

  it('la personalización se guarda: otra sesión la ve y otro jugador no', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);
    const row = server.pets.get(ALICE);
    assert.ok(row);
    row.level = 3;
    row.coins = 500;
    await store.refresh();
    await store.perform({ type: 'buy', itemId: 'style_kitchen_mint', quantity: 1 });
    await store.perform({ type: 'equip', itemId: 'style_kitchen_mint' });
    await store.perform({ type: 'buy', itemId: 'hat_top', quantity: 1 });
    await store.perform({ type: 'equip', itemId: 'hat_top' });

    const otherDevice = await player(server);
    assert.deepEqual(otherDevice.store.getState().snapshot?.equipment, {
      'style:kitchen': 'style_kitchen_mint',
      head: 'hat_top',
    });
    const bob = await player(server, BOB);
    assert.deepEqual(bob.store.getState().snapshot?.equipment, {});
    const stolen = await bob.store.perform({ type: 'equip', itemId: 'hat_top' });
    assert.equal(!stolen.ok && stolen.reason, 'not_owned_item');
  });
});
