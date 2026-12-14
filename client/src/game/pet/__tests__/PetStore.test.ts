import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PetStore } from '../PetStore.ts';
import { petCacheKey } from '../petPayload.ts';
import { FakeClock, FakePetServer, MemoryStorage, SETTINGS } from './fakes.ts';

const HOUR = 3_600_000;
const ALICE = 'user-alice';
const BOB = 'user-bob';

/** Un «dispositivo»: su reloj, su almacenamiento y su conexión con el servidor compartido. */
function device(
  server: FakePetServer,
  userId: string,
  storage = new MemoryStorage(),
  clock = new FakeClock(),
) {
  const network = { online: true, delayMs: 0 };
  const rewards: number[] = [];
  let requests = 0;
  const store = new PetStore({
    userId,
    api: server.apiFor(userId, network),
    storage,
    clock,
    newRequestId: () => `${userId}-req-${++requests}`,
    delay: () => Promise.resolve(),
    onReward: (amount) => rewards.push(amount),
  });
  return { store, storage, clock, network, rewards };
}

async function online(store: PetStore) {
  store.setRemoteAvailable(true);
  await store.refresh();
}

describe('creación de la mascota', () => {
  it('primera entrada: pide nombre, crea con los valores iniciales y no lo repite', async () => {
    const server = new FakePetServer();
    const { store, storage } = device(server, ALICE);
    assert.equal(store.getState().status, 'loading');
    await online(store);
    assert.equal(store.getState().status, 'needs-name');

    assert.deepEqual(await store.create('   '), {
      ok: false,
      error: 'Ponle un nombre a tu mascota.',
    });
    assert.equal(server.calls.create, 0, 'un nombre inválido no llega al servidor');

    assert.deepEqual(await store.create('  Michi '), { ok: true });
    const { status, snapshot } = store.getState();
    assert.equal(status, 'ready');
    assert.equal(snapshot?.pet.name, 'Michi');
    assert.deepEqual(snapshot?.pet.needs, {
      hunger: 100,
      hygiene: 100,
      happiness: 100,
      energy: 100,
    });
    assert.equal(snapshot?.pet.level, 1);
    assert.equal(snapshot?.pet.experience, 0);
    assert.equal(snapshot?.pet.coins, 100);
    assert.equal(snapshot?.pet.weight, 5);
    assert.ok(storage.getItem(petCacheKey(ALICE)), 'se guarda la copia local');

    // Siguiente apertura: entra directamente, sin pantalla de nombre.
    const next = device(server, ALICE, storage);
    assert.equal(next.store.getState().status, 'ready');
    await online(next.store);
    assert.equal(next.store.getState().snapshot?.pet.name, 'Michi');
  });

  it('crear a la vez desde dos dispositivos deja una sola mascota', async () => {
    const server = new FakePetServer();
    const phone = device(server, ALICE);
    const tablet = device(server, ALICE);
    await Promise.all([online(phone.store), online(tablet.store)]);
    const [a, b] = await Promise.all([phone.store.create('Michi'), tablet.store.create('Pelusa')]);
    assert.ok(a.ok && b.ok);
    assert.equal(server.pets.size, 1);
    const names = [
      phone.store.getState().snapshot?.pet.name,
      tablet.store.getState().snapshot?.pet.name,
    ];
    assert.deepEqual(names, ['Michi', 'Michi'], 'los dos ven la misma mascota (la primera)');
  });
});

describe('persistencia y aislamiento', () => {
  it('cada jugador tiene su propia copia local en el mismo dispositivo', async () => {
    const server = new FakePetServer();
    const storage = new MemoryStorage();
    const alice = device(server, ALICE, storage);
    await online(alice.store);
    await alice.store.create('Michi');

    const bob = device(server, BOB, storage);
    assert.equal(bob.store.getState().status, 'loading', 'B no hereda la copia local de A');
    await online(bob.store);
    assert.equal(bob.store.getState().status, 'needs-name', 'B no ve la mascota de A');
    await bob.store.create('Bigotes');
    assert.equal(bob.store.getState().snapshot?.pet.name, 'Bigotes');
    assert.equal(device(server, ALICE, storage).store.getState().snapshot?.pet.name, 'Michi');
  });

  it('una copia local manipulada o de otro jugador se ignora', () => {
    const server = new FakePetServer();
    const storage = new MemoryStorage();
    storage.setItem(
      petCacheKey(ALICE),
      '{"version":1,"userId":"otro","payload":{},"receivedAtWallMs":0}',
    );
    assert.equal(device(server, ALICE, storage).store.getState().status, 'loading');
    storage.setItem(petCacheKey(ALICE), 'no es json');
    assert.equal(device(server, ALICE, storage).store.getState().status, 'loading');
  });
});

describe('deterioro', () => {
  it('la proyección local coincide con el servidor y se queda entre 0 y 100', async () => {
    const server = new FakePetServer();
    const { store, clock } = device(server, ALICE);
    await online(store);
    await store.create('Michi');

    server.advance(10 * HOUR);
    clock.advance(10 * HOUR);
    const projected = store.needs();
    await store.refresh();
    assert.deepEqual(projected, { hunger: 60, hygiene: 70, happiness: 75, energy: 65 });
    assert.deepEqual(store.needs(), projected);

    server.advance(500 * HOUR);
    clock.advance(500 * HOUR);
    assert.deepEqual(store.needs(), { hunger: 0, hygiene: 0, happiness: 0, energy: 0 });
    await store.refresh();
    assert.equal(store.getState().status, 'ready', 'la mascota no muere por abandono');
    assert.deepEqual(store.getState().snapshot?.pet.needs, {
      hunger: 0,
      hygiene: 0,
      happiness: 0,
      energy: 0,
    });
  });

  it('con la app cerrada: al reabrir (otra sesión) se ve el deterioro y el servidor lo confirma', async () => {
    const server = new FakePetServer();
    const storage = new MemoryStorage();
    const clock = new FakeClock();
    const first = device(server, ALICE, storage, clock);
    await online(first.store);
    await first.store.create('Michi');

    server.advance(8 * HOUR);
    clock.advance(8 * HOUR);
    clock.restartSession();
    const reopened = device(server, ALICE, storage, clock);
    assert.equal(reopened.store.needs()?.hunger, 100 - 8 * SETTINGS.decayPerHour.hunger);
    await online(reopened.store);
    assert.equal(
      reopened.store.getState().snapshot?.pet.needs.hunger,
      100 - 8 * SETTINGS.decayPerHour.hunger,
    );
  });
});

describe('manipulación del reloj del dispositivo', () => {
  it('atrasar la hora no recupera necesidades; con conexión manda el servidor', async () => {
    const server = new FakePetServer();
    const storage = new MemoryStorage();
    const clock = new FakeClock();
    const app = device(server, ALICE, storage, clock);
    await online(app.store);
    await app.store.create('Michi');
    server.advance(6 * HOUR);
    clock.advance(6 * HOUR);
    await app.store.refresh();

    clock.setWallOffset(-72 * HOUR);
    clock.restartSession();
    const reopened = device(server, ALICE, storage, clock);
    const offlineNeeds = reopened.store.needs();
    assert.equal(offlineNeeds?.hunger, 100 - 6 * 4, 'sin conexión no sube nada');

    clock.setWallOffset(+200 * HOUR);
    await online(reopened.store);
    assert.equal(
      reopened.store.needs()?.hunger,
      100 - 6 * 4,
      'con conexión manda la hora del servidor',
    );
  });
});

describe('reconexión', () => {
  it('sin conexión no hace peticiones y sigue con la copia local; al volver, sincroniza', async () => {
    const server = new FakePetServer();
    const storage = new MemoryStorage();
    const app = device(server, ALICE, storage);
    await online(app.store);
    await app.store.create('Michi');

    const reopened = device(server, ALICE, storage);
    reopened.network.online = false;
    reopened.store.setRemoteAvailable(false);
    const before = server.calls.get;
    await reopened.store.refresh();
    assert.equal(server.calls.get, before, 'sin conexión no se llama al servidor');
    assert.equal(reopened.store.getState().status, 'ready', 'se juega con la copia local');
    assert.equal(await reopened.store.pet(), 0, 'sin conexión no hay recompensas');

    server.advance(2 * HOUR);
    reopened.network.online = true;
    reopened.store.setRemoteAvailable(true);
    await reopened.store.refresh();
    assert.equal(server.calls.get, before + 1);
    assert.equal(reopened.store.getState().snapshot?.pet.needs.hunger, 92);
  });

  it('sin copia local y sin conexión: «no disponible»; al volver la conexión, carga', async () => {
    const server = new FakePetServer();
    const app = device(server, ALICE);
    app.network.online = false;
    app.store.setRemoteAvailable(false);
    assert.equal(app.store.getState().status, 'unavailable');

    app.network.online = true;
    app.store.setRemoteAvailable(true);
    await app.store.refresh();
    assert.equal(app.store.getState().status, 'needs-name');
  });

  it('si falla la red a mitad, conserva el último estado bueno', async () => {
    const server = new FakePetServer();
    const app = device(server, ALICE);
    await online(app.store);
    await app.store.create('Michi');
    app.network.online = false;
    await app.store.refresh();
    assert.equal(app.store.getState().status, 'ready');
    assert.equal(app.store.getState().snapshot?.pet.name, 'Michi');
  });
});

describe('caricias y acciones simultáneas', () => {
  it('recompensa solo fuera del tiempo de espera, comprobado en el servidor', async () => {
    const server = new FakePetServer();
    const { store, clock, rewards } = device(server, ALICE);
    await online(store);
    await store.create('Michi');
    server.advance(4 * HOUR);
    clock.advance(4 * HOUR);

    assert.equal(await store.pet(), SETTINGS.petReward);
    assert.equal(store.needs()?.happiness, 100 - 4 * 2.5 + 5);
    const calls = server.calls.pet;
    assert.equal(await store.pet(), 0);
    assert.equal(server.calls.pet, calls, 'en tiempo de espera ni siquiera se llama al servidor');

    server.advance(601_000);
    clock.advance(601_000);
    assert.equal(await store.pet(), SETTINGS.petReward);
    assert.deepEqual(rewards, [5, 5]);
  });

  it('dos dispositivos acariciando a la vez: una sola recompensa y el mismo estado final', async () => {
    const server = new FakePetServer();
    const phone = device(server, ALICE);
    const tablet = device(server, ALICE);
    await online(phone.store);
    await phone.store.create('Michi');
    await online(tablet.store);
    server.advance(3 * HOUR);
    phone.network.delayMs = 15;
    tablet.network.delayMs = 5;

    const results = await Promise.all([phone.store.pet(), tablet.store.pet()]);
    assert.equal(results.filter((amount) => amount > 0).length, 1, 'solo una recompensa');
    assert.equal(server.pets.get(ALICE)?.revision, 1);

    await Promise.all([phone.store.refresh(), tablet.store.refresh()]);
    assert.deepEqual(phone.store.getState().snapshot?.pet, tablet.store.getState().snapshot?.pet);
  });

  it('una respuesta antigua que llega tarde no pisa una más reciente', async () => {
    const server = new FakePetServer();
    const app = device(server, ALICE);
    await online(app.store);
    await app.store.create('Michi');

    app.network.delayMs = 30; // la lectura sale primero pero llega tarde
    const slowRead = app.store.refresh();
    await new Promise((resolve) => setTimeout(resolve, 5));
    app.network.delayMs = 0;
    await app.store.pet(); // revisión 1
    await slowRead; // respuesta con revisión 0
    assert.equal(app.store.getState().snapshot?.pet.revision, 1);
  });
});
