import assert from 'node:assert/strict';
import test from 'node:test';

import { forecastSeason, choiceOutlook, summarizeAbsence } from '../src/observatory.js';
import { advanceSeason, commission, newRealm, rule } from '../src/realm.js';

test('forecasts cover the real season and do not reveal the weather seed', () => {
  let state = newRealm(0);
  for (let season = 0; season < 18; season++) {
    const forecast = forecastSeason(state);
    assert.deepEqual(forecast, forecastSeason({ ...state, seed: state.seed + 1 }));
    const next = advanceSeason(state);
    assert.equal(forecast.turn, next.turn);
    for (const { id, report } of next.shires) {
      const view = forecast.shires[id];
      assert.equal(view.need, report.eaten + report.shortage);
      assert.equal(view.opening, report.opening);
      for (const [range, value] of [[view.harvest, report.harvest], [view.imports, report.bought], [view.shortage, report.shortage], [view.closing, report.closing]]) {
        assert.ok(value >= range.low && value <= range.high);
      }
      assert.ok(report.partners.every((partner) => view.partners.some(({ id }) => id === partner.id)));
    }
    state = next;
  }
});

test('a ruling changes the outlook without applying it to the current realm', () => {
  const state = newRealm(0);
  const petition = state.petitions[0];
  const snapshot = structuredClone(state);
  const outlook = choiceOutlook(state, petition);
  assert.match(outlook.relief, /In winter, Reedmere/);
  assert.match(outlook.requisition, /In winter, Reedmere/);
  assert.deepEqual(state, snapshot);
  const before = forecastSeason(state).shires.reedmere;
  const after = forecastSeason(rule(state, petition.id, 'relief')).shires.reedmere;
  assert.ok(after.closing.high > before.closing.high || after.shortage.high < before.shortage.high);
});

test('an absence report retains construction and a decision after old entries roll out of the chronicle', () => {
  const before = commission(newRealm(0), 'reedmere', 'drainage');
  let after = before;
  for (let season = 0; season < 100; season++) after = advanceSeason(after);
  const report = summarizeAbsence(before, after, 100);
  assert.match(report.headline, /100 seasons/);
  assert.ok(report.details.some((detail) => detail.includes('Reedmere finished its drainage works')));
  assert.ok(report.details.length <= 3);
  if (after.petitions.length) assert.ok(after.petitions.some(({ id }) => id === report.petitionId));
});
