import test from 'node:test';
import assert from 'node:assert/strict';
import { newRealm, advanceSeason, rule, petitionDetails, reeveMemory, commission, WORKS } from '../src/realm.js';

const barleywick = state => state.shires.find(s => s.id === 'barleywick');
const reload = state => JSON.parse(JSON.stringify(state));

test('Martin cites the opening requisition and remembers the answer after reload', () => {
  const opening = newRealm(0);
  const relief = advanceSeason(rule(opening, opening.petitions[0].id, 'relief'));
  assert.ok(!relief.petitions.some(p => p.kind === 'compensation'));
  const summer = advanceSeason(rule(opening, opening.petitions[0].id, 'requisition'));
  const hearing = summer.petitions.find(p => p.kind === 'compensation');
  const event = barleywick(summer).record[hearing.source];
  assert.equal(event.amount, 18);
  assert.match(hearing.cause, /spring of 1284.*18 grain for Reedmere.*Barleywick–Reedmere road/);
  assert.ok(summer.chronicle.some(e => e.title.includes('Martin') && e.detail === hearing.cause));
  const paid = rule(summer, hearing.id, 'grant');
  const delegated = rule(summer, hearing.id, 'decline');
  assert.equal(paid.silver, summer.silver - event.amount);
  assert.equal(delegated.legitimacy, summer.legitimacy - 1);
  assert.equal(barleywick(paid).friction, barleywick(delegated).friction);
  const next = advanceSeason(reload(delegated));
  assert.match(reeveMemory(next, barleywick(next)), /18 grain.*left us to secure payment/);
  assert.ok(barleywick(next).friction > barleywick(advanceSeason(paid)).friction);
  let expired = summer;
  for (let i = 0; i < 3; i++) expired = advanceSeason(expired);
  assert.equal(barleywick(expired).record.at(-1).answer, 'unheard');
  assert.ok(!expired.petitions.some(p => p.id === hearing.id));
});

test('migration petitions use actual households and share the existing works slot', () => {
  let state = newRealm(0);
  for (let i = 0; i < 4; i++) state = advanceSeason(state);
  const hearing = state.petitions.find(p => p.kind === 'granary');
  const host = barleywick(state);
  const event = host.record[hearing.source];
  assert.equal(event.from, 'reedmere');
  assert.equal(event.households, 1);
  assert.match(hearing.cause, /one household from Reedmere/);
  const lost = state.shires.find(s => s.id === event.from).record.find(e => e.kind === 'lost');
  assert.equal(lost.households, event.households);
  assert.equal(lost.to, host.id);
  const busy = commission(state, host.id, 'market');
  assert.equal(rule(busy, hearing.id, 'grant'), busy);
  assert.equal(rule({ ...state, silver: 0 }, hearing.id, 'grant').silver, 0);
  assert.equal(petitionDetails(state, hearing).options[0].cost, WORKS.granary.cost);
  const granted = rule(reload(state), hearing.id, 'grant');
  assert.equal(granted.silver, state.silver - WORKS.granary.cost);
  assert.equal(barleywick(granted).project.completes, state.turn + WORKS.granary.duration);
  const finished = advanceSeason(advanceSeason(reload(granted)));
  assert.ok(barleywick(finished).built.includes('granary'));
  assert.ok(barleywick(finished).record.some(e => e.kind === 'completed' && e.work === 'granary'));
});

test('relief and arbitration produce later hearings and cooperation changes the renewal fee', () => {
  let state = newRealm();
  state = rule(state, state.petitions[0].id, 'relief');
  state = rule(state, state.petitions[0].id, 'arbitrate');
  let reliefHearing = false;
  const fees = [];
  for (let i = 0; i < 100 && fees.length < 2; i++) {
    state = advanceSeason(state);
    for (const hearing of [...state.petitions]) {
      if (hearing.source == null) continue;
      const shire = state.shires.find(s => s.id === hearing.shire);
      const event = shire.record[hearing.source];
      if (event.kind === 'relief') {
        assert.ok(state.turn - event.turn >= 2);
        assert.match(hearing.cause, /relief grain|needed relief again/);
        reliefHearing = true;
      }
      if (hearing.kind === 'toll' && hearing.shire === 'greenholt') {
        if (event.kind === 'arbitrate') assert.ok(state.turn - event.turn > 4);
        const option = petitionDetails(state, hearing).options[0];
        fees.push(option.cost);
        const renewed = rule(state, hearing.id, option.id);
        assert.equal(renewed.silver, state.silver - option.cost);
        state = reload(renewed);
      }
    }
  }
  assert.equal(reliefHearing, true);
  assert.deepEqual(fees, [16, 8]);
});

test('a delegated compensation claim blocks the same donor at a later grain hearing', () => {
  let state = newRealm();
  const grain = state.petitions[0];
  state = advanceSeason(rule(state, grain.id, 'requisition'));
  const claim = state.petitions.find(p => p.kind === 'compensation');
  for (const answer of ['grant', 'decline']) {
    let later = reload(rule(state, claim.id, answer));
    for (let i = 0; i < 5; i++) later = advanceSeason(later);
    for (const shire of later.shires) shire.grain = shire.id === claim.shire ? 100 : 0;
    later.petitions.push(grain);
    const offer = petitionDetails(later, grain).options.find(o => o.id === 'requisition');
    assert.equal(offer.disabled, answer === 'decline');
    if (answer === 'decline') {
      assert.match(offer.text, /Martin objects.*delegated/);
      assert.equal(rule(later, grain.id, 'requisition'), later);
    }
  }
});

test('neglected shires change their plea when later losses make grain roads matter', () => {
  for (const seed of [614831, 42, 2026]) {
    let state = newRealm();
    state.seed = seed;
    const pleas = new Set();
    let changedPlea = false;
    for (let turn = 1; turn <= 100; turn++) {
      state = advanceSeason(state);
      for (const hearing of state.petitions.filter(p => p.source != null && p.opened === turn)) {
        const shire = state.shires.find(s => s.id === hearing.shire);
        const source = shire.record[hearing.source];
        assert.ok(turn - source.turn <= 8);
        if (source.kind !== 'lost') continue;
        const key = shire.id + hearing.kind;
        assert.ok(!pleas.has(key), key);
        if (hearing.kind === 'toll') {
          assert.ok(pleas.has(shire.id + 'granary'));
          assert.ok(shire.report.bought > 0);
          assert.match(hearing.cause, /granary plea went unheard/);
          const charter = rule(state, hearing.id, 'uphold');
          assert.ok(charter.silver > state.silver);
          assert.ok(charter.shires.find(s => s.id === hearing.shire).tollFranchiseUntil > turn);
          changedPlea = true;
        }
        pleas.add(key);
      }
    }
    assert.ok(changedPlea);
  }
});
