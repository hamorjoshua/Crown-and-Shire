import assert from 'node:assert/strict';
import test from 'node:test';

import { forecastSeason, choiceOutlook, summarizeAbsence } from '../src/observatory.js';
import { AWAY_BLOCK_MS, advanceSeason, catchUp, grainCapacity, newRealm, rule } from '../src/realm.js';

test('forecasts cover the real season and do not reveal the weather seed', () => {
  let state = newRealm(0);
  for (let season = 0; season < 18; season++) {
    const forecast = forecastSeason(state);
    assert.deepEqual(forecast, forecastSeason({ ...state, seed: state.seed + 1 }));
    const next = advanceSeason(state);
    assert.equal(forecast.turn, next.turn);
    for (const shire of next.shires) {
      const { id, report } = shire;
      const view = forecast.shires[id];
      assert.equal(view.need, report.eaten + report.shortage);
      assert.equal(view.opening, report.opening);
      for (const [range, value] of [[view.harvest, report.harvest], [view.imports, report.bought],
        [view.supply, report.opening + report.harvest + report.bought], [view.spoilage, report.loss],
        [view.shortage, report.shortage], [view.closing, report.closing], [view.closingCapacity, grainCapacity(shire)]]) {
        assert.ok(value >= range.low && value <= range.high);
      }
      assert.ok(report.partners.every((partner) => view.partners.some(({ id }) => id === partner.id)));
      for (const partner of view.partners) {
        const grain = report.partners.find(({ id }) => id === partner.id)?.grain ?? 0;
        assert.ok(grain >= partner.imports.low && grain <= partner.imports.high);
      }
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

test('a return report lists granted resources and the unchanged date', () => {
  const { state, gains } = catchUp(newRealm(0), AWAY_BLOCK_MS);
  const report = summarizeAbsence(state, gains);
  assert.equal(report.headline, 'While you were away');
  assert.match(report.details[0], /\+3 silver and \+6 grain/);
  assert.match(report.details[1], /Spring, 1284/);
});
