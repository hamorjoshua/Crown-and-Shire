import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, neighborVerdict, newRealm, petitionDetails, rule } from '../src/realm.js';

const shire = (state, id) => state.shires.find(s => s.id === id);
const reload = state => JSON.parse(JSON.stringify(state));

function repaymentHearing() {
  let state = newRealm(0);
  state = advanceSeason(rule(state, state.petitions[0].id, 'requisition'));
  const compensation = state.petitions.find(p => p.kind === 'compensation');
  return advanceSeason(rule(state, compensation.id, 'decline'));
}

test('a delegated requisition goes to both reeves and transfers grain once at the next harvest', () => {
  const state = repaymentHearing();
  const p = state.petitions.find(p => p.other);
  assert.deepEqual([p.kind, p.shire, p.other], ['repayment', 'barleywick', 'reedmere']);
  assert.match(p.cause, /Martin.*18 grain for Reedmere.*Agnes/);
  assert.ok(state.chronicle.some(e => e.detail === p.cause));
  const terms = petitionDetails(state, p).options;
  assert.deepEqual(terms.map(o => o.id), ['claimant', 'respondent', 'settle', 'decline']);
  for (const [answer, amount] of [['claimant', 18], ['respondent', 0], ['settle', 9], ['decline', 0]]) {
    const ruled = rule(state, p.id, answer);
    for (const id of [p.shire, p.other]) {
      assert.equal(shire(ruled, id).grain, shire(state, id).grain);
      assert.equal(shire(ruled, id).friction, shire(state, id).friction);
      assert.equal(shire(ruled, id).record.at(-1).hearing, p.id);
    }
    assert.equal(rule(ruled, p.id, answer), ruled);
    const next = advanceSeason(reload(ruled));
    assert.equal(shire(next, p.shire).report.recovered ?? 0, amount);
    assert.equal(shire(next, p.other).report.repaid ?? 0, amount);
    assert.equal(shire(advanceSeason(next), p.other).report.repaid, undefined);
  }
  let unheard = reload(state);
  for (let i = 0; i < 3; i++) unheard = advanceSeason(unheard);
  assert.equal(neighborVerdict(shire(unheard, p.other), p.shire).outcome, 'unheard');
});

test('charter play creates a different pair and the losing reeve changes a later mediation fee', () => {
  let state = newRealm(0);
  let repeat = false;
  for (let i = 0; i < 100 && !repeat; i++) {
    for (const p of [...state.petitions]) {
      if (!state.petitions.some(item => item.id === p.id)) continue;
      if (p.other) {
        assert.equal(p.kind, 'roadClaim');
        const old = neighborVerdict(shire(state, p.shire), p.other);
        const settlement = petitionDetails(state, p).options.find(o => o.id === 'settle');
        if (old?.outcome === 'lost') {
          assert.equal(settlement.cost, 12);
          assert.match(settlement.text, /cites the loss/);
          repeat = true;
        } else {
          assert.equal(settlement.cost, 6);
          const ruled = rule(state, p.id, 'settle');
          assert.equal(shire(ruled, p.other).roadAllowances?.[p.shire], undefined);
          assert.equal(shire(advanceSeason(reload(ruled)), p.other).roadAllowances[p.shire], 3);
        }
        state = rule(state, p.id, 'respondent');
      } else {
        const answer = { grain: 'relief', toll: 'uphold', appeal: 'confirm', granary: 'grant' }[p.kind];
        state = rule(state, p.id, answer);
      }
    }
    state = advanceSeason(state);
  }
  assert.ok(repeat);
});

test('a shire can take relief in place of a granary before a lean season', () => {
  let state = newRealm(0);
  state = rule(state, state.petitions[0].id, 'relief');
  state = advanceSeason(advanceSeason(state));
  const p = state.petitions.find(p => p.kind === 'granary' && p.shire === 'reedmere');
  assert.ok(p);
  const relieved = rule(state, p.id, 'relief');
  assert.equal(relieved.silver, state.silver - 24);
  assert.equal(shire(relieved, p.shire).project, null);
  assert.equal(shire(relieved, p.shire).grain, shire(state, p.shire).grain + 22);
  assert.equal(shire(relieved, p.shire).record.at(-1).answer, 'answered with relief');
});
