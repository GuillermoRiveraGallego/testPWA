import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PetStore } from '../PetStore.ts';
import type { ActionResult } from '../petTypes.ts';
import { FakeClock, FakePetServer, MemoryStorage } from './fakes.ts';

const ALICE = 'user-alice';
const BOB = 'user-bob';

async function player(server: FakePetServer, userId = ALICE) {
  const clock = new FakeClock();
  const results: ActionResult[] = [];
  let requests = 0;
  const store = new PetStore({
    userId,
    api: server.apiFor(userId),
    storage: new MemoryStorage(),
    clock,
    newRequestId: () => `${userId}-req-${++requests}`,
    delay: () => Promise.resolve(),
    onResult: (result) => results.push(result),
  });
  store.setRemoteAvailable(true);
  await store.refresh();
  await store.create('Jugona');
  return { store, clock, results };
}

async function start(store: PetStore) {
  const outcome = await store.perform({ type: 'start-minigame', game: 'memory' });
  assert.ok(outcome.ok, 'empieza la partida');
  return String(outcome.result.data.session_id);
}

describe('minijuegos', () => {
  it('empezar gasta energía; terminar da monedas y experiencia calculadas por el servidor', async () => {
    const server = new FakePetServer();
    const { store, results } = await player(server);
    const sessionId = await start(store);
    assert.equal(store.getState().snapshot?.pet.needs.energy, 94);

    server.advance(120_000);
    const outcome = await store.perform({ type: 'finish-minigame', sessionId, score: 400 });
    assert.ok(outcome.ok);
    assert.equal(outcome.result.effects.coins, 26);
    assert.equal(outcome.result.effects.experience, 18);
    assert.equal(outcome.result.data.new_record, true);
    const snapshot = store.getState().snapshot;
    assert.equal(snapshot?.pet.coins, 126);
    assert.equal(snapshot?.records.memory?.best, 400);
    assert.equal(snapshot?.minigameToday.coins, 26);
    assert.equal(results.at(-1)?.action, 'finish-minigame');
  });

  it('una sesión solo vale una vez y empezar otra abandona la anterior', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);
    const first = await start(store);
    const second = await start(store);
    server.advance(60_000);
    const old = await store.perform({ type: 'finish-minigame', sessionId: first, score: 10 });
    assert.equal(!old.ok && old.reason, 'invalid_session');
    assert.ok((await store.perform({ type: 'finish-minigame', sessionId: second, score: 10 })).ok);
    const again = await store.perform({ type: 'finish-minigame', sessionId: second, score: 10 });
    assert.equal(!again.ok && again.reason, 'invalid_session');
  });

  it('puntuaciones imposibles, partidas muy cortas y sesiones ajenas no dan premio', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);
    const bob = await player(server, BOB);

    let sessionId = await start(store);
    server.advance(10_000);
    const cheat = await store.perform({ type: 'finish-minigame', sessionId, score: 5000 });
    assert.equal(!cheat.ok && cheat.reason, 'implausible_score');
    assert.equal(store.getState().snapshot?.pet.coins, 100);

    sessionId = await start(store);
    const quick = await store.perform({ type: 'finish-minigame', sessionId, score: 20 });
    assert.ok(quick.ok);
    assert.equal(quick.result.data.rewarded, false);
    assert.equal(quick.result.effects.coins, 0);

    sessionId = await start(store);
    server.advance(60_000);
    const stolen = await bob.store.perform({ type: 'finish-minigame', sessionId, score: 100 });
    assert.equal(!stolen.ok && stolen.reason, 'invalid_session');
  });

  it('tope diario de monedas', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);
    const row = server.pets.get(ALICE);
    assert.ok(row);
    let earned = 0;
    for (let game = 0; game < 12; game++) {
      row.energy = 100;
      const sessionId = await start(store);
      server.advance(300_000);
      const outcome = await store.perform({ type: 'finish-minigame', sessionId, score: 900 });
      assert.ok(outcome.ok);
      earned += outcome.result.effects.coins ?? 0;
    }
    assert.equal(earned, 400, 'no se gana más del tope diario');
    assert.equal(store.getState().snapshot?.minigameToday.coins, 400);
  });

  it('cansada o dormida no puede jugar', async () => {
    const server = new FakePetServer();
    const { store } = await player(server);
    const row = server.pets.get(ALICE);
    assert.ok(row);
    row.energy = 3;
    await store.refresh();
    const tired = await store.perform({ type: 'start-minigame', game: 'memory' });
    assert.equal(!tired.ok && tired.reason, 'too_tired');
    row.energy = 50;
    row.sleepingSinceMs = server.nowMs;
    await store.refresh();
    const asleep = await store.perform({ type: 'start-minigame', game: 'memory' });
    assert.equal(!asleep.ok && asleep.reason, 'sleeping');
  });
});
