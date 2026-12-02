import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceSeason, catchUp, commission, householdCapacity, newRealm, OFFLINE_LIMIT,
  petitionDetails, repair, rule, workAge,
} from '../src/realm.js';

const shire = (s, id) => s.shires.find(item => item.id === id);
const seasons = (s, n) => {
  for (let i = 0; i < n; i++) s = advanceSeason(s);
  return s;
};

test('the same crowded shire has different land rights on each side of the legitimacy thresholds', () => {
  function arrive(legitimacy) {
    const s = newRealm(0);
    s.legitimacy = legitimacy;
    const highfell = shire(s, 'highfell');
    highfell.homes = householdCapacity(highfell);
    highfell.landPressure = 7;
    highfell.grain = 80;
    return advanceSeason(s);
  }
  const local = arrive(39);
  assert.ok(!local.petitions.some(p => p.kind === 'land'));
  assert.equal(shire(local, 'highfell').localDuesUntil, local.turn + 6);
  assert.match(shire(local, 'highfell').record.at(-1).detail, /legitimacy at 39/);
  for (const authority of [40, 79, 80]) {
    const s = arrive(authority);
    const p = s.petitions.find(p => p.kind === 'land');
    assert.equal(p.charter, authority === 80);
    const terms = petitionDetails(s, p).options;
    assert.equal(terms.some(o => o.id === 'town'), authority === 80);
    const choice = authority === 80 ? 'town' : 'allot';
    const result = rule(s, p.id, choice);
    const gain = p.plots * (choice === 'town' ? 2 : 1);
    assert.equal(householdCapacity(shire(result, p.shire)), householdCapacity(shire(s, p.shire)) + gain);
    assert.equal(s.silver - result.silver, terms.find(o => o.id === choice).cost);
    assert.equal(rule(result, p.id, choice), result);
  }
});

test('a dated work can be repaired before failure or restored afterwards in the same slot', () => {
  let state = seasons(commission(newRealm(0), 'highfell', 'market'), 3);
  state = seasons(state, 24);
  const owner = shire(state, 'highfell');
  assert.equal(workAge(owner, 'market', state.turn), 24);
  state.silver = 100;
  const repairing = repair(state, owner.id, 'market');
  assert.equal(repairing.silver, 76);
  assert.equal(commission(repairing, owner.id, 'granary'), repairing);
  const restored = seasons(JSON.parse(JSON.stringify(repairing)), 2);
  assert.equal(workAge(shire(restored, owner.id), 'market', restored.turn), 0);
  assert.deepEqual(shire(restored, owner.id).built, ['market']);
  const worn = seasons(state, 8);
  assert.ok(shire(worn, owner.id).worn.includes('market'));
  const fixed = seasons(repair(worn, owner.id, 'market'), 2);
  assert.ok(!shire(fixed, owner.id).worn.includes('market'));
  const legacy = newRealm(0);
  legacy.turn = 120;
  shire(legacy, owner.id).built = ['market'];
  const inspected = advanceSeason(legacy);
  assert.equal(workAge(shire(inspected, owner.id), 'market', inspected.turn), 0);
});

test('a wet, crowded realm loses grain according to stores, upkeep and earlier rulings', () => {
  const state = newRealm(0);

  state.dampHarvests = 2;
  for (const s of state.shires) {
    s.homes = householdCapacity(s);
    s.grain = 90;
  }
  // Autumn admits both rain and mild weather.
  state.turn = 5;
  const good = shire(state, 'barleywick');
  good.built = ['granary'];
  good.record.push({ kind: 'response', turn: 1, answer: 'granted' });
  const rain = advanceSeason(state, { weather: 'rain' });
  const dry = advanceSeason(state, { weather: 'mild' });
  assert.equal(dry.lastRot, undefined);
  assert.equal(rain.lastRot.turn, rain.turn);
  const saved = shire(rain, good.id).report;
  assert.equal(saved.rot, Math.floor((saved.closing + saved.rot) / 14));
  const exposed = shire(rain, 'highfell').report;
  assert.equal(exposed.rot, Math.floor((exposed.closing + exposed.rot) / 4));
  assert.match(rain.lastRot.detail, /sound granary, reeve helped after the hearing/);
  const returned = catchUp(rain, OFFLINE_LIMIT).state;
  assert.equal(returned.turn, rain.turn);
  assert.equal(returned.dampHarvests, rain.dampHarvests);
  assert.deepEqual(returned.lastRot, rain.lastRot);
  assert.deepEqual(returned.petitions, rain.petitions);
  assert.deepEqual(returned.shires.map(s => s.landPressure), rain.shires.map(s => s.landPressure));
  assert.deepEqual(returned.shires.map(s => s.serviced), rain.shires.map(s => s.serviced));
});

test('live growth produces late land claims under managed and unattended play', () => {
  for (const managed of [false, true]) {
    let state = newRealm(0);
    state.seed = 42;
    let lateCharter = false;
    let lateLocalSettlement = false;
    for (let i = 0; i < 80; i++) {
      if (managed) {
        for (const s of state.shires) {
          for (const kind of s.built) {
            if (state.silver > 70 && workAge(s, kind, state.turn) >= 26) state = repair(state, s.id, kind);
          }
          if (state.silver > 85) state = commission(state, s.id, s.built.includes('drainage') ? 'market' : 'drainage');
        }
        for (const p of [...state.petitions]) {
          if (i >= 40 && p.kind === 'land' && p.charter) lateCharter = true;
          const options = petitionDetails(state, p).options;
          const preferences = p.other ? ['respondent'] : ['allot', 'relief', 'arbitrate', 'buyout', 'grant', 'requisition', 'uphold', 'decline'];
          const affordable = preferences.find(id => options.some(o => o.id === id && !o.disabled && (o.cost ?? 0) <= state.silver));
          state = rule(state, p.id, affordable);
        }
      }
      state = advanceSeason(state);
      if (state.turn <= 8) assert.ok(!state.petitions.some(p => p.kind === 'land'));
      if (state.turn > 40 && state.summary.events.some(e => e.title === 'The shire settles its own land claim')) lateLocalSettlement = true;
    }
    assert.ok(managed ? lateCharter : lateLocalSettlement, managed ? 'managed' : 'unattended');
  }
});

test('farming plots add weather-dependent grain only while households can work them', () => {
  const state = newRealm(0);
  const owner = shire(state, 'barleywick');
  owner.homes = householdCapacity(owner);
  state.turn = 1;
  const ordinary = advanceSeason(state, { weather: 'mild' });
  owner.extraPlots = 18;
  const crop = s => shire(s, owner.id).report;
  const autumn = crop(advanceSeason(JSON.parse(JSON.stringify(state)), { weather: 'mild' }));
  assert.equal(autumn.workedPlots, 18);
  assert.ok(autumn.fieldHarvest > 0);
  assert.equal(autumn.harvest - crop(ordinary).harvest, autumn.fieldHarvest);
  state.turn = 2;
  assert.ok(crop(advanceSeason(state, { weather: 'frost' })).fieldHarvest < autumn.fieldHarvest);
  owner.homes = 35;
  assert.equal(crop(advanceSeason(state)).fieldHarvest, 0);
});

test('a full shire needs a changed case to repeat a refused land claim', () => {
  const s = newRealm(0);
  const owner = shire(s, 'barleywick');
  owner.homes = householdCapacity(owner);
  owner.grain = 100;
  owner.landPressure = 7;
  const first = advanceSeason(s);
  const p = first.petitions.find(p => p.kind === 'land');
  const refused = rule(first, p.id, 'decline');
  const next = seasons(refused, 12);
  assert.ok(!shire(next, owner.id).record.some(e => e.kind === 'land' && e.turn > first.turn));
  assert.ok(!next.petitions.some(p => p.kind === 'land' && p.shire === owner.id));
});
