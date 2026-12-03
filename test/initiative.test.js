import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, newRealm, petitionDetails, rule, takeRoyalAction } from '../src/realm.js';

const shire = (state, id) => state.shires.find(s => s.id === id);
const reload = state => JSON.parse(JSON.stringify(state));

test('an inquiry creates a hearing from the next harvest and respects the Crown-wide limit', () => {
  const opening = newRealm(0);
  const ordered = takeRoyalAction(opening, 'barleywick', 'inquiry');
  assert.equal(ordered.silver, opening.silver - 9);
  assert.deepEqual(ordered.petitions, opening.petitions);
  assert.equal(takeRoyalAction(ordered, 'reedmere', 'visit'), ordered);
  const empty = { ...opening, silver: 8 };
  assert.equal(takeRoyalAction(empty, 'barleywick', 'inquiry'), empty);
  const summer = advanceSeason(reload(ordered));
  const autumn = advanceSeason(reload(summer));
  const hearing = autumn.petitions.find(p => p.kind === 'granary' && p.shire === 'barleywick');
  assert.match(hearing.cause, /summer of 1284.*inquiry salvaged 4 grain/);
  assert.ok(autumn.chronicle.some(e => e.detail === hearing.cause));
  assert.equal(shire(autumn, 'barleywick').record.filter(e => e.kind === 'audit').length, 1);
  assert.ok(!advanceSeason(advanceSeason(opening)).petitions.some(p => p.kind === 'granary'));
  const winter = advanceSeason(autumn);
  assert.notEqual(takeRoyalAction(winter, 'reedmere', 'visit'), winter);
});

test('appointing a keeper before winter can make a neighboring shortage worse', () => {
  const autumn = advanceSeason(advanceSeason(newRealm(0)));
  const ordered = takeRoyalAction(autumn, 'kingsbridge', 'keeper');
  assert.equal(shire(ordered, 'kingsbridge').keeperUntil, undefined);
  const winter = advanceSeason(reload(ordered));
  assert.equal(shire(winter, 'reedmere').report.shortage, 6);
  assert.equal(shire(advanceSeason(autumn), 'reedmere').report.shortage, 4);
  assert.match(shire(winter, 'kingsbridge').record.find(e => e.kind === 'royalResponse').detail, /reeve objects/);
});

test('a visit changes bilateral mediation terms beginning the next season', () => {
  let state = newRealm(0);
  state = advanceSeason(rule(state, state.petitions[0].id, 'requisition'));
  state = rule(state, state.petitions.find(p => p.kind === 'compensation').id, 'decline');
  const ordinary = advanceSeason(state);
  const visited = advanceSeason(reload(takeRoyalAction(state, 'barleywick', 'visit')));
  const hearing = ordinary.petitions.find(p => p.kind === 'repayment');
  const fee = s => petitionDetails(s, hearing).options.find(o => o.id === 'settle');
  assert.equal(fee(ordinary).cost, 6);
  assert.equal(fee(visited).cost, 5);
  assert.match(fee(visited).text, /royal visit/);
  assert.match(fee(visited).text, /passed us by/);
  const settled = rule(visited, hearing.id, 'settle');
  assert.equal(settled.silver, visited.silver - 5);
  assert.match(settled.chronicle[0].detail, /agreed to return part of the grain/);
});

test('relief and arbitration produce shipment and migration hearings grounded in both ledgers', () => {
  for (const seed of [614831, 42, 2026]) {
    let state = newRealm(0);
    state.seed = seed;
    const seen = new Set();
    for (let turn = 0; turn < 100; turn++) {
      for (const p of [...state.petitions]) {
        if (p.other) seen.add(p.kind);
        if (p.kind === 'migration') {
          const bill = shire(state, p.shire).record.findLast(e => e.kind === 'boarding' && e.from === p.other && e.disputed);
          assert.equal(bill.amount, p.amount);
          assert.ok(p.cause.includes(`with ${bill.amount} grain from our stores`));
          assert.ok(p.reply.includes(`Our shortfall of ${bill.shortage} grain`));
          assert.ok(shire(state, p.other).record.some(e => e.kind === 'lost' && e.to === p.shire));
          const paid = advanceSeason(reload(rule(state, p.id, 'claimant')));
          assert.equal(shire(paid, p.shire).report.recovered ?? 0, shire(paid, p.other).report.repaid ?? 0);
          assert.ok(shire(paid, p.shire).record.some(e => e.hearing === p.id && e.outcome === 'won'));
        }
        state = rule(state, p.id, p.other ? 'respondent' :
          { grain: 'relief', toll: 'arbitrate', granary: 'grant', appeal: 'confirm' }[p.kind]);
      }
      state = advanceSeason(state);
    }
    assert.ok(seen.has('migration') && seen.has('shipment'), String(seed));
  }
});

test('the cost of passing over neighbors applies once even when no dispute is mediated', () => {
  const opening = newRealm(0);
  const ordinary = advanceSeason(opening);
  for (const [host, neighbors] of [
    ['reedmere', ['barleywick', 'kingsbridge', 'thornabbey']],
    ['kingsbridge', ['highfell', 'greenholt', 'barleywick', 'reedmere', 'thornabbey']],
  ]) {
    const ordered = takeRoyalAction(opening, host, 'visit');
    for (const s of ordered.shires) assert.equal(s.contentment, shire(opening, s.id).contentment);
    const visited = advanceSeason(reload(ordered));
    const later = advanceSeason(reload(visited));
    for (const s of visited.shires) {
      const expected = s.id === host ? 6 : neighbors.includes(s.id) ? -2 : 0;
      assert.equal(s.contentment - shire(ordinary, s.id).contentment, expected);
      const slights = shire(later, s.id).record.filter(e => e.kind === 'royalResponse' && e.detail.includes('passed us by'));
      assert.equal(slights.length, Number(neighbors.includes(s.id)));
    }
  }
});
