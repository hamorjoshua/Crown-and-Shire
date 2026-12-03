import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceSeason, catchUp, commission, householdCapacity, newRealm, OFFLINE_LIMIT,
  petitionDetails, repair, rule, shireRoutes, workAge,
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
  assert.match(shire(local, 'highfell').record.at(-1).detail, /opens 4 plots locally/);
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
  assert.equal(repairing.silver, 84);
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
  assert.match(rain.lastRot.detail, /Barleywick lost \d+ grain to damp under its granary roof/);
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

test('successive plots yield less, wet marginal soil benefits from drainage, and pasture feeds livestock in winter', () => {
  function crop(plots, weather, drainage = false) {
    const s = newRealm(0);
    s.turn = weather === 'frost' ? 2 : 1;
    const farm = shire(s, 'barleywick');
    farm.extraPlots = plots;
    farm.homes = householdCapacity(farm);
    if (drainage) farm.built.push('drainage');
    return shire(advanceSeason(s, { weather }), farm.id).report;
  }
  const prime = crop(11, 'mild').fieldHarvest;
  const marginal = crop(22, 'mild').fieldHarvest - prime;
  assert.ok(marginal > 0 && marginal < prime);
  assert.ok(crop(22, 'flood', true).fieldHarvest > crop(22, 'flood').fieldHarvest);
  assert.equal(crop(22, 'frost').fodder, 4);
  assert.equal(crop(0, 'frost').fodder, 0);
});

test('the last grant uses only the remaining commons and exhausted shires stop filing', () => {
  const s = newRealm(0);
  const owner = shire(s, 'highfell');
  owner.extraPlots = 28; // 29 convertible plots in Highfell.
  owner.homes = householdCapacity(owner);
  owner.landPressure = 7;
  s.legitimacy = 90;
  const hearing = advanceSeason(s);
  const claim = hearing.petitions.find(p => p.kind === 'land');
  const options = petitionDetails(hearing, claim).options;
  assert.equal(options.find(o => o.id === 'allot').plots, 1);
  assert.equal(options.find(o => o.id === 'town').plots, 1);
  for (const id of ['allot', 'town']) {
    const ruled = rule(hearing, claim.id, id);
    assert.equal(shire(ruled, owner.id).extraPlots, 29);
    let next = ruled;
    for (let i = 0; i < 30; i++) {
      next = advanceSeason(next);
      assert.ok(!next.petitions.some(p => p.kind === 'land' && p.shire === owner.id));
    }
  }
});

test('a grievance recruits a claimant who refuses orders and waits for local relief', () => {
  let state = newRealm(0);
  state.legitimacy = 29;
  state = rule(state, 'reedmere-grain-0', 'decline');
  state.petitions = [];
  for (const s of state.shires) s.grain = 100;
  state = seasons(state, 2);
  assert.ok(!shire(state, 'reedmere').claimant);
  state = advanceSeason(state);
  assert.ok(shire(state, 'reedmere').claimant);
  assert.match(shire(state, 'reedmere').record.at(-1).detail, /without the grain I had asked for/);
  assert.ok(!shire(state, 'highfell').claimant);
  const returned = catchUp(state, OFFLINE_LIMIT).state;
  assert.equal(returned.weakSeasons, 3);
  assert.deepEqual(returned.shires.map(s => s.record), state.shires.map(s => s.record));

  const order = { id: 'repayment', kind: 'repayment', shire: 'barleywick', other: 'reedmere',
    opened: state.turn, amount: 4, title: 'Repayment', cause: 'The shire lent grain.' };
  state.petitions.push(order);
  state = rule(state, order.id, 'claimant');
  assert.ok(state.pendingJudgments.length);
  state = advanceSeason(JSON.parse(JSON.stringify(state)));
  assert.equal(shire(state, 'barleywick').report.recovered, undefined);
  assert.equal(shire(state, 'reedmere').record.at(-1).kind, 'disobedience');

  for (let i = 1; i <= 3; i++) {
    state.petitions.push({ id: 'aid', kind: 'grain', shire: 'highfell', opened: state.turn, cause: 'Low stores.' });
    state = rule(state, 'aid', 'relief');
    state = advanceSeason(state);
    assert.equal(shire(state, 'reedmere').claimant, true);
  }
  assert.ok(state.legitimacy >= 40);
  state.petitions.push({ id: 'local-aid', kind: 'grain', shire: 'reedmere', opened: state.turn, cause: 'Our households need seed.' });
  // The earlier adverse repayment judgment also has to cool after relief.
  state.silver += 24;
  state = seasons(rule(state, 'local-aid', 'relief'), 2);
  assert.equal(shire(state, 'reedmere').claimant, false);
  assert.match(shire(state, 'reedmere').record.findLast(e => e.kind === 'allegiance').detail, /bought 22 grain.*again/);
  state.petitions.push({ ...order, opened: state.turn });
  state = advanceSeason(rule(state, order.id, 'claimant'));
  assert.equal(shire(state, 'barleywick').report.recovered, 4);
});

test('strained roads reduce next-season carrying capacity according to local preparations', () => {
  const s = newRealm(0);
  s.roadStrain = 3;
  for (const place of s.shires) {
    place.homes = householdCapacity(place);
    place.grain = 0;
  }
  const prepared = shire(s, 'barleywick');
  prepared.built = ['market'];
  prepared.grain = 120;
  shire(s, 'reedmere').friction = 10;
  const broken = advanceSeason(s);
  assert.equal(broken.lastRoadFailure.until, broken.turn + 2);
  assert.equal(shire(broken, prepared.id).roadLoss, 0);
  assert.equal(shire(broken, 'reedmere').roadLoss, 4);
  const clear = { ...broken, lastRoadFailure: undefined };
  const capacity = realm => shireRoutes(realm, 'barleywick').find(r => r.id === 'reedmere').capacity;
  assert.equal(capacity(clear) - capacity(broken), 4);
  assert.equal(capacity({ ...broken, turn: broken.lastRoadFailure.until }), capacity(clear));
  const away = catchUp(broken, OFFLINE_LIMIT).state;
  assert.deepEqual(away.lastRoadFailure, broken.lastRoadFailure);
  assert.equal(away.roadStrain, broken.roadStrain);
  for (const place of s.shires) place.grain = 120;
  assert.equal(advanceSeason(s).lastRoadFailure, undefined);
});
