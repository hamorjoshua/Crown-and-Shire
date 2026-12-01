import assert from 'node:assert/strict';
import test from 'node:test';

import { OFFLINE_LIMIT, SEASON_MS, SHIRES, advanceSeason, catchUp, commission, newRealm, rule, setPolicy } from '../src/realm.js';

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
      const { opening, harvest, bought, sent, eaten, loss, closing } = shire.report;
      assert.equal(opening + harvest + bought - sent - eaten - loss, closing);
      assert.equal(shire.grain, closing);
      assert.ok(closing >= 0);
      assert.ok(shire.homes >= 20 && shire.homes <= SHIRES.find(({ id }) => id === shire.id).capacity);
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
  assert.equal(commissioned.silver, initial.silver - 38);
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

test('offline time advances at normal speed, has a cap, and respects pause', () => {
  const initial = { ...newRealm(0), speed: 10, elapsed: 2_000 };
  const continued = catchUp(initial, 3 * SEASON_MS + 500);
  assert.equal(continued.seasons, 3);
  assert.equal(continued.state.elapsed, 2_500);
  assert.equal(continued.state.turn, 3);
  assert.equal(catchUp({ ...initial, speed: 0 }, 20 * SEASON_MS).seasons, 0);
  assert.equal(catchUp(initial, OFFLINE_LIMIT * 2).seasons, OFFLINE_LIMIT / SEASON_MS);
});
