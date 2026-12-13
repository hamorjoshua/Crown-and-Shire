import assert from 'node:assert/strict';
import test from 'node:test';

import { AWAY_BLOCK_MS, OFFLINE_LIMIT, householdCapacity, advanceSeason, catchUp, commission, newRealm, rule, setPolicy } from '../src/realm.js';

test('a season is deterministic and balances local grain and realm trade', () => {
  const initial = newRealm(0);
  let state = initial;
  let petitionCount = 0;

  for (let turn = 0; turn < 100; turn++) {
    const previous = state;
    state = advanceSeason(previous);
    let grainBought = 0;
    let grainSent = 0;

    for (const shire of state.shires) {
      const { opening, harvest, bought, sent, eaten, loss, grainDues, closing } = shire.report;
      assert.equal(opening + harvest + bought - sent - eaten - loss - grainDues, closing);
      assert.equal(shire.grain, closing);
      assert.ok(closing >= 0);
      assert.ok(shire.homes >= 20 && shire.homes <= householdCapacity(shire));
      grainBought += bought;
      grainSent += sent;
    }

    assert.equal(grainBought, grainSent);
    assert.equal(state.summary.imported, grainBought);
    assert.equal(state.silver, previous.silver + state.summary.tax - state.summary.upkeep);
    assert.equal(state.legitimacy, previous.legitimacy + state.summary.legitimacy);
    assert.equal(new Set(state.petitions.map(({ shire, kind }) => `${shire}-${kind}`)).size, state.petitions.length);
    petitionCount += state.petitions.filter((petition) => petition.opened === state.turn).length;
  }

  assert.deepEqual(initial, newRealm(0));
  assert.deepEqual(advanceSeason(initial), advanceSeason(newRealm(0)));
  assert.ok(petitionCount > 0, 'the economy should raise new petitions without player input');
});

test('rulings apply once and requisition moves real stock', () => {
  const initial = newRealm(0);
  const petition = initial.petitions[0].id;
  const relieved = rule(initial, petition, 'relief');
  assert.equal(relieved.silver, initial.silver - 24);
  assert.equal(relieved.legitimacy, initial.legitimacy + 4);
  assert.equal(relieved.shires.find(({ id }) => id === 'reedmere').grain, 30);
  assert.equal(rule(relieved, petition, 'relief'), relieved);
  const prior = { ...initial, silver: 23 };
  assert.equal(rule(prior, petition, 'relief'), prior);

  const requisitioned = rule(initial, petition, 'requisition');
  assert.equal(requisitioned.shires.find(({ id }) => id === 'reedmere').grain, 26);
  assert.equal(requisitioned.shires.find(({ id }) => id === 'barleywick').grain, 54);
});

test('policy and construction apply on the advertised season', () => {
  const initial = newRealm(0);
  const commissioned = commission(initial, 'reedmere', 'drainage');
  assert.equal(commissioned.silver, initial.silver - 30);
  assert.equal(commission(commissioned, 'reedmere', 'market'), commissioned);
  const queued = setPolicy(commissioned, 'roads');
  assert.equal(queued.policy, 'customary');
  const first = advanceSeason(queued);
  assert.equal(first.policy, 'roads');
  assert.ok(first.shires.find(({ id }) => id === 'reedmere').project);
  const second = advanceSeason(first);
  assert.deepEqual(second.shires.find(({ id }) => id === 'reedmere').built, ['drainage']);
  assert.match(second.chronicle.find(({ type }) => type === 'works').title, /completes/);
});

test('away work leaves the timeline and decisions in place at any live speed', () => {
  const initial = { ...commission(advanceSeason(newRealm(0)), 'reedmere', 'drainage'), speed: 10, elapsed: 2_000 };
  const returned = catchUp(initial, AWAY_BLOCK_MS + 500);
  assert.deepEqual(returned.gains, { blocks: 1, silver: 3, grain: 6 });
  assert.equal(returned.state.silver, initial.silver + 3);
  assert.equal(returned.state.elapsed, 2_000);
  assert.equal(returned.state.awayElapsed, 500);
  for (const field of ['turn', 'seed', 'weather', 'routes', 'embargoes', 'policy', 'nextPolicy', 'chronicle', 'petitions', 'summary', 'legitimacy']) {
    assert.deepEqual(returned.state[field], initial[field]);
  }
  assert.deepEqual(returned.state.shires.map(({ grain, ...shire }) => shire), initial.shires.map(({ grain, ...shire }) => shire));
  const paused = catchUp({ ...initial, speed: 0 }, AWAY_BLOCK_MS + 500);
  assert.deepEqual(paused.gains, returned.gains);
  assert.equal(paused.state.speed, 0);
});

test('partial stewardship carries across absences and a separate toggle opts out', () => {
  const initial = newRealm(0);
  const partial = catchUp(initial, AWAY_BLOCK_MS - 1);
  assert.deepEqual(partial.gains, { blocks: 0, silver: 0, grain: 0 });
  const disabled = catchUp({ ...partial.state, awayEnabled: false }, 2 * AWAY_BLOCK_MS);
  assert.equal(disabled.gains.blocks, 0);
  assert.equal(disabled.state.awayElapsed, AWAY_BLOCK_MS - 1);
  const reenabled = catchUp({ ...disabled.state, awayEnabled: true }, 2 * AWAY_BLOCK_MS + 1);
  assert.deepEqual(reenabled.gains, { blocks: 1, silver: 3, grain: 6 });
  assert.equal(reenabled.state.awayElapsed, 0);
  assert.equal(catchUp(reenabled.state, reenabled.state.savedAt).gains.blocks, 0);

  const { awayEnabled, awayElapsed, ...legacy } = initial;
  assert.equal(catchUp({ ...legacy, speed: 0 }, AWAY_BLOCK_MS).state.awayEnabled, false);
  assert.equal(catchUp({ ...legacy, speed: 0 }, AWAY_BLOCK_MS).gains.blocks, 0);
  assert.equal(catchUp({ ...legacy, speed: 1 }, AWAY_BLOCK_MS).state.awayEnabled, true);
  assert.equal(catchUp({ ...legacy, speed: 1 }, AWAY_BLOCK_MS).gains.blocks, 1);
});

test('stewardship is capped per absence and cannot refill a spent seasonal allowance', () => {
  const initial = newRealm(0);
  initial.shires[0].grain = 124;
  initial.shires[1].built.push('granary');
  const capped = catchUp(initial, OFFLINE_LIMIT * 2);
  assert.deepEqual(capped.gains, { blocks: OFFLINE_LIMIT / AWAY_BLOCK_MS, silver: 36, grain: 15 });
  assert.equal(capped.state.shires[0].grain, 125);
  assert.equal(capped.state.shires[1].grain, initial.shires[1].grain + 6);
  const spent = { ...capped.state, silver: 0, shires: capped.state.shires.map((shire) => ({ ...shire, grain: shire.id === 'highfell' ? 125 : 0 })) };
  const visited = catchUp(spent, spent.savedAt + AWAY_BLOCK_MS);
  assert.deepEqual(visited.gains, { blocks: 1, silver: 0, grain: 0 });
  const followingSeason = advanceSeason(visited.state);
  const renewed = catchUp(followingSeason, followingSeason.savedAt + AWAY_BLOCK_MS);
  assert.equal(renewed.gains.silver, 3);
});
