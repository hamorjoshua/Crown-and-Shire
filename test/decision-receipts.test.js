import assert from 'node:assert/strict';
import test from 'node:test';
import { carryOut, liveReceipts, recordOrder, retractOrder, UNDO_MS } from '../src/decisions.js';
import { advanceSeason, newRealm } from '../src/realm.js';
import { restoreSave } from '../src/save.js';

const realm = newRealm(0);
const petition = realm.petitions.find(item => item.kind === 'grain').id;
const relief = { action: 'rule', petition, value: 'relief', id: 'ruling', at: 100 };
const policy = { action: 'policy', value: 'roads', id: 'policy', at: 200 };
const granary = { action: 'work', shire: 'reedmere', value: 'granary', id: 'commission', at: 300 };

function decide(start, orders) {
  let state = start;
  let journal = null;
  for (const order of orders) {
    const next = carryOut(state, order);
    assert.notEqual(next, state);
    journal = recordOrder(journal, state, order);
    state = next;
  }
  return { state, journal };
}

test('each receipt retracts only its own ruling, commission or policy after reload', () => {
  const orders = [relief, policy, granary];
  const { state, journal } = decide(realm, orders);
  const saved = restoreSave(JSON.stringify({ ...state, decisionJournal: journal }), realm.version);
  const { decisionJournal, ...current } = saved;
  for (const receipt of orders) {
    const result = retractOrder(current, decisionJournal, receipt.id, 400);
    const expected = decide(realm, orders.filter(order => order !== receipt)).state;
    assert.deepEqual(JSON.parse(JSON.stringify(result.state)), JSON.parse(JSON.stringify(expected)));
    assert.equal(result.journal.orders.length, 2);
    assert.equal(retractOrder(result.state, result.journal, receipt.id, 401), null);
  }
});

test('old receipts cannot reverse a new season, a replacement, or an expired choice', () => {
  const { state, journal } = decide(realm, [relief]);
  assert.equal(liveReceipts(journal, state.turn, relief.at - 1).length, 0);
  assert.ok(retractOrder(state, journal, relief.id, relief.at + UNDO_MS - 1));
  assert.equal(retractOrder(state, journal, relief.id, relief.at + UNDO_MS), null);
  assert.equal(retractOrder(advanceSeason(state), journal, relief.id, relief.at + 1), null);
  const redo = decide(realm, [{ ...relief, id: 'replacement', at: 301 }]);
  assert.equal(retractOrder(redo.state, redo.journal, relief.id, 302), null);
});

test('retracting a decision preserves live clock settings and subsequent away income', () => {
  const start = { ...realm, awayEnabled: true, awayElapsed: 299999 };
  const income = { action: 'away-income', at: 150, savedAt: 140, awayElapsed: 299999 };
  const { state, journal } = decide(start, [relief, income]);
  Object.assign(state, { speed: 10, elapsed: 25000, awayEnabled: false });
  const result = retractOrder(state, journal, relief.id, 200);
  const expected = carryOut(start, income);
  assert.equal(result.state.silver, expected.silver);
  assert.deepEqual(result.state.shires, expected.shires);
  assert.equal(result.state.elapsed, 25000);
  assert.equal(result.state.speed, 10);
  assert.equal(result.state.awayEnabled, false);
});

test('withdrawing revenue cannot erase a commission already paid from it', () => {
  const start = { ...realm, silver: 20 };
  const toll = { ...relief, petition: realm.petitions.find(item => item.kind === 'toll').id, value: 'uphold' };
  const { state, journal } = decide(start, [toll, granary]);
  assert.equal(retractOrder(state, journal, toll.id, 400).blocked, true);
  const refunded = retractOrder(state, journal, granary.id, 401);
  assert.equal(retractOrder(refunded.state, refunded.journal, toll.id, 402).state.silver, 20);
});

test('undo cannot change the supplier promised in a later requisition', () => {
  const start = structuredClone(realm);
  const requested = { ...start.petitions.find(item => item.id === petition), shire: 'kingsbridge', id: 'second-grain' };
  start.petitions.push(requested);
  for (const shire of start.shires) {
    const surplus = { barleywick: 6, reedmere: 3 }[shire.id] ?? 0;
    shire.grain = Math.ceil(shire.homes * .46) + surplus;
  }
  const requisition = { ...relief, petition: requested.id, value: 'requisition', id: 'carts', at: 200 };
  const { state, journal } = decide(start, [relief, requisition]);
  assert.equal(retractOrder(state, journal, relief.id, 400).dependentReceipt, requisition.id);
});
