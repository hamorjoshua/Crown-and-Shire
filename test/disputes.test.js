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
  assert.match(p.cause, /you took 18 grain for Reedmere.*Order Reedmere to repay us/);
  assert.match(p.reply, /We ask to keep this harvest/);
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
        if (p.kind === 'shipment' || p.kind === 'migration') {
          state = rule(state, p.id, 'respondent');
          continue;
        }
        assert.equal(p.kind, 'roadClaim');
        const losses = [shire(state, p.shire), shire(state, p.other)].flatMap(s => s.report.tollLosses ?? []);
        assert.ok(losses.some(loss => loss.holder === p.other && loss.blocked >= 3 &&
          p.cause.includes(`kept ${loss.blocked} grain off that road`)));
        const old = neighborVerdict(shire(state, p.shire), p.other);
        const settlement = petitionDetails(state, p).options.find(o => o.id === 'settle');
        if (old?.outcome === 'lost' || old?.outcome === 'won') {
          assert.equal(settlement.cost, 12);
          assert.match(settlement.text, /insists on the higher fee/);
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

test('a shortage after a shipment cut reaches both attentive and unattended courts', () => {
  for (const attentive of [true, false]) {
    for (const seed of [614831, 42, 2026]) {
      let state = newRealm(0);
      state.seed = seed;
      let hearing;
      for (let turn = 0; turn < 100 && !hearing; turn++) {
        if (attentive) {
          for (const p of [...state.petitions]) {
            const answer = { grain: 'relief', toll: 'arbitrate', granary: 'grant' }[p.kind];
            state = rule(state, p.id, answer);
          }
        }
        const previous = state;
        state = advanceSeason(state);
        hearing = state.petitions.find(p => p.kind === 'shipment');
        if (!hearing) continue;
        const { shire: buyer, other: seller } = hearing;
        const before = shire(previous, buyer).report.partners.find(p => p.id === seller).grain;
        const report = shire(state, buyer).report;
        const after = report.partners.find(p => p.id === seller)?.grain ?? 0;
        assert.ok(before - after >= 3 && report.shortage >= 3);
        assert.ok(hearing.cause.includes(`received ${before} grain`));
        assert.ok(hearing.cause.includes(after ? `only ${after}` : 'none'));
        assert.equal(hearing.amount, Math.min(before - after, report.shortage + (hearing.reserve ?? 0)));
        const fee = petitionDetails(state, hearing).options.find(o => o.id === 'settle').cost;
        if (state.silver < fee) assert.equal(rule(state, hearing.id, 'settle'), state);
        // Exercise the paid settlement on this organically generated shipment claim.
        const funded = { ...state, silver: Math.max(state.silver, fee) };
        const settlement = rule(funded, hearing.id, 'settle');
        assert.equal(shire(state, seller).grain, shire(settlement, seller).grain);
        assert.equal(settlement.pendingJudgments[0].amount, Math.ceil(hearing.amount / 2));
        const next = advanceSeason(reload(settlement));
        assert.ok(next.chronicle.some(e => e.turn === next.turn && e.title === 'The court’s shipment comes due'));
        assert.equal(next.pendingJudgments, undefined);
        for (const s of next.shires) {
          const r = s.report;
          assert.equal(r.opening + r.harvest + r.bought - r.sent - r.eaten - r.loss - r.grainDues, r.closing);
        }
      }
      assert.ok(hearing, `seed ${seed}, attentive ${attentive}`);
    }
  }
});
