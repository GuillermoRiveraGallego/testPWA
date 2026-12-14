import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CATALOG_CACHE_KEY, CatalogStore, parseCatalog } from '../../catalog/CatalogStore.ts';
import { bodyShapeFromWeight, decayWeight, weightStatus } from '../petMath.ts';
import { PetStore } from '../PetStore.ts';
import type { ActionResult } from '../petTypes.ts';
import { FakeClock, FakePetServer, MemoryStorage, SETTINGS } from './fakes.ts';

const HOUR = 3_600_000;
const ALICE = 'user-alice';
const RULES = SETTINGS.weight;

function device(server: FakePetServer, userId = ALICE, storage = new MemoryStorage()) {
  const network = { online: true, delayMs: 0 };
  const clock = new FakeClock();
  const results: ActionResult[] = [];
  let requests = 0;
  const store = new PetStore({
    userId,
    api: server.apiFor(userId, network),
    storage,
    clock,
    newRequestId: () => `${userId}-${Math.random().toString(36).slice(2)}-${++requests}`,
    delay: () => Promise.resolve(),
    onResult: (result) => results.push(result),
  });
  return { store, network, clock, results, storage };
}

async function withPet(server = new FakePetServer(), userId = ALICE) {
  const app = device(server, userId);
  app.store.setRemoteAvailable(true);
  await app.store.refresh();
  await app.store.create('Michi');
  return { server, ...app };
}

describe('comida de bienvenida e inventario', () => {
  it('una mascota nueva empieza con comida y la copia local la conserva', async () => {
    const { store, storage, server } = await withPet();
    assert.deepEqual(store.getState().snapshot?.inventory, SETTINGS.starterItems);
    const reopened = device(server, ALICE, storage);
    assert.deepEqual(reopened.store.getState().snapshot?.inventory, SETTINGS.starterItems);
  });
});

describe('comer', () => {
  it('llena no come y no gasta comida', async () => {
    const { store, server } = await withPet();
    const outcome = await store.perform({ type: 'feed', itemId: 'apple' });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.ok ? '' : outcome.reason, 'full');
    assert.equal(store.getState().snapshot?.inventory.apple, 3);
    assert.equal(server.pets.get(ALICE)?.revision, 0);
  });

  it('con hambre come: sube el hambre, el peso y la experiencia, y gasta la comida', async () => {
    const { store, server, clock, results } = await withPet();
    server.advance(10 * HOUR);
    clock.advance(10 * HOUR);
    const outcome = await store.perform({ type: 'feed', itemId: 'fish' });
    assert.ok(outcome.ok);
    const pet = store.getState().snapshot?.pet;
    assert.equal(pet?.needs.hunger, 100 - 40 + 30);
    assert.equal(pet?.experience, 4);
    assert.equal(pet?.weight, Math.round((5 - 10 * RULES.lossPerHour + 0.06) * 1000) / 1000);
    assert.equal(store.getState().snapshot?.inventory.fish, undefined, 'se ha acabado el pescado');
    assert.equal(results.at(-1)?.effects.hunger, 30);
  });

  it('subir de nivel concede monedas y avisa', async () => {
    const { store, server, results } = await withPet();
    const row = server.pets.get(ALICE);
    assert.ok(row);
    row.experience = 98;
    row.hunger = 20;
    await store.refresh();
    const outcome = await store.perform({ type: 'feed', itemId: 'fish' });
    assert.ok(outcome.ok);
    assert.equal(store.getState().snapshot?.pet.level, 2);
    assert.equal(store.getState().snapshot?.pet.coins, 100 + 60);
    assert.equal(results.at(-1)?.levelUps, 1);
    assert.equal(results.at(-1)?.levelUpCoins, 60);
    assert.equal(store.getState().snapshot?.rules.nextLevelExperience, 140);
  });

  it('dos dispositivos dan la última manzana a la vez: solo se come una', async () => {
    const server = new FakePetServer();
    const phone = await withPet(server);
    const tablet = device(server);
    tablet.store.setRemoteAvailable(true);
    await tablet.store.refresh();
    server.inventoryOf(ALICE).set('apple', 1);
    const row = server.pets.get(ALICE);
    assert.ok(row);
    row.hunger = 10;
    phone.network.delayMs = 10;
    const outcomes = await Promise.all([
      phone.store.perform({ type: 'feed', itemId: 'apple' }),
      tablet.store.perform({ type: 'feed', itemId: 'apple' }),
    ]);
    assert.equal(outcomes.filter((outcome) => outcome.ok).length, 1);
    assert.deepEqual(
      outcomes.filter((outcome) => !outcome.ok).map((outcome) => !outcome.ok && outcome.reason),
      ['not_owned'],
    );
    assert.equal(server.inventoryOf(ALICE).get('apple'), 0, 'nunca negativo');
  });
});

describe('comprar', () => {
  it('cobra en el servidor y suma al inventario; sin monedas o sin nivel no compra', async () => {
    const { store, server } = await withPet();
    const outcome = await store.perform({ type: 'buy', itemId: 'apple', quantity: 2 });
    assert.ok(outcome.ok);
    assert.equal(store.getState().snapshot?.pet.coins, 88);
    assert.equal(store.getState().snapshot?.inventory.apple, 5);

    const locked = await store.perform({ type: 'buy', itemId: 'cake', quantity: 1 });
    assert.equal(!locked.ok && locked.reason, 'level_locked');
    const row = server.pets.get(ALICE);
    assert.ok(row);
    row.coins = 3;
    const poor = await store.perform({ type: 'buy', itemId: 'fish', quantity: 1 });
    assert.equal(!poor.ok && poor.reason, 'not_enough_coins');
    assert.equal(store.getState().snapshot?.pet.coins, 3);
  });

  it('si se pierde la respuesta, el reintento con el mismo id no cobra dos veces', async () => {
    const { store, server } = await withPet();
    server.loseNextResponse = true;
    const outcome = await store.perform({ type: 'buy', itemId: 'apple', quantity: 1 });
    assert.ok(outcome.ok, 'el reintento devuelve el resultado original');
    assert.equal(server.calls.act, 2, 'se ha reintentado una vez');
    assert.equal(server.pets.get(ALICE)?.coins, 94, 'solo se ha cobrado una vez');
    assert.equal(server.inventoryOf(ALICE).get('apple'), 4);
    assert.equal(store.getState().snapshot?.pet.coins, 94);
  });

  it('sin conexión no llama al servidor y lo indica', async () => {
    const { store, server, network } = await withPet();
    network.online = false;
    store.setRemoteAvailable(false);
    const calls = server.calls.act;
    const outcome = await store.perform({ type: 'buy', itemId: 'apple', quantity: 1 });
    assert.equal(!outcome.ok && outcome.reason, 'offline');
    assert.equal(server.calls.act, calls);
    assert.equal(store.getState().snapshot?.inventory.apple, 3, 'se sigue viendo el último estado');
  });

  it('dos toques seguidos de la misma acción: el segundo espera a que acabe el primero', async () => {
    const { store, network } = await withPet();
    network.delayMs = 10;
    const [first, second] = await Promise.all([
      store.perform({ type: 'buy', itemId: 'apple', quantity: 1 }),
      store.perform({ type: 'buy', itemId: 'apple', quantity: 1 }),
    ]);
    assert.ok(first.ok);
    assert.equal(!second.ok && second.reason, 'busy');
    assert.deepEqual(store.getState().pending, []);
  });
});

describe('peso', () => {
  it('el metabolismo lo baja despacio, nunca por debajo del mínimo', () => {
    assert.equal(decayWeight(5, RULES, 100 * HOUR), 5 - 100 * RULES.lossPerHour);
    assert.equal(decayWeight(3.1, RULES, 1000 * HOUR), 3);
    assert.equal(decayWeight(2.5, RULES, 10 * HOUR), 2.5, 'nunca sube');
  });

  it('forma del cuerpo y aspecto según el peso', () => {
    assert.equal(bodyShapeFromWeight(5, RULES), 0);
    assert.equal(bodyShapeFromWeight(12, RULES), 1);
    assert.equal(bodyShapeFromWeight(3, RULES), -1);
    assert.equal(bodyShapeFromWeight(8.5, RULES), 0.5);
    assert.equal(weightStatus(5, RULES), 'fit');
    assert.equal(weightStatus(3.5, RULES), 'thin');
    assert.equal(weightStatus(7.5, RULES), 'chubby');
    assert.equal(weightStatus(10, RULES), 'fat');
  });
});

describe('catálogo', () => {
  const RAW = {
    version: 1,
    items: [
      {
        id: 'fish',
        category: 'food',
        name: 'Pescado',
        price: 14,
        min_level: 1,
        sort_order: 60,
        slot: null,
        food: { hunger: '30', happiness: 6, energy: 2, weight: 0.06, experience: 4 },
      },
      {
        id: 'apple',
        category: 'food',
        name: 'Manzana',
        price: 6,
        min_level: 1,
        sort_order: 10,
        slot: null,
        food: { hunger: 12, happiness: 2, energy: 0, weight: 0.02, experience: 2 },
      },
      { id: 'rare', category: 'unknown', name: 'X', price: 1 },
      { nope: true },
    ],
  };

  it('valida, ordena e ignora artículos desconocidos', () => {
    const { items } = parseCatalog(RAW);
    assert.deepEqual(
      items.map((item) => item.id),
      ['apple', 'fish'],
    );
    assert.equal(items[1].food?.hunger, 30);
  });

  it('se pide una vez por sesión y queda una copia local para verlo sin conexión', async () => {
    const storage = new MemoryStorage();
    let calls = 0;
    const catalog = new CatalogStore({ getCatalog: async () => (calls++, RAW) }, storage);
    await Promise.all([catalog.load(), catalog.load()]);
    await catalog.load();
    assert.equal(calls, 1);
    assert.ok(storage.getItem(CATALOG_CACHE_KEY));
    const offline = new CatalogStore(
      { getCatalog: () => Promise.reject(new Error('offline')) },
      storage,
    );
    assert.equal(offline.getState().items.length, 2);
    await offline.load();
    assert.equal(offline.getState().items.length, 2, 'un fallo no borra la copia local');
  });
});
