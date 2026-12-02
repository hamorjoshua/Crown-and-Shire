import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, catchUp, commission, householdCapacity, newRealm, OFFLINE_LIMIT,
  repair, shireRoutes, workTerms } from '../src/realm.js';

const local = (state, id) => state.shires.find(s => s.id === id);
function advance(state, count) {
  for (let i = 0; i < count; i++) state = advanceSeason(state);
  return state;
}
const loads = state => shireRoutes(state, 'barleywick').find(r => r.id === 'reedmere').capacity;

test('a sponsored road uses one slot, opens once and changes just its route during failure', () => {
  let state = newRealm(0);
  local(state, 'barleywick').built.push('market');
  const plan = workTerms(state, local(state, 'barleywick'), 'road', 'reedmere');
  assert.match(plan.text, /\+5 loads/);
  assert.equal(commission(state, 'reedmere', 'road', 'highfell'), state);
  state = commission(state, 'barleywick', 'road', 'reedmere');
  assert.equal(state.silver, 72);
  assert.equal(commission(state, 'reedmere', 'road', 'barleywick'), state);
  assert.equal(commission(state, 'barleywick', 'granary'), state);
  state = advance(state, 3);
  assert.equal(local(state, 'barleywick').roadTo, undefined);
  for (const s of state.shires) {
    s.grain = 0;
    s.homes = householdCapacity(s);
  }
  state.roadStrain = 3;
  state = advanceSeason(JSON.parse(JSON.stringify(state)));
  assert.equal(local(state, 'barleywick').roadTo, 'reedmere');
  assert.match(state.lastRoadFailure.detail, /royal road from Barleywick to Reedmere/);
  assert.match(local(state, 'reedmere').record.find(e => e.kind === 'roadOpening').detail, /objects to sending crews/);
  const unpaved = structuredClone(state);
  delete local(unpaved, 'barleywick').roadTo;
  assert.ok(loads(state) >= loads(unpaved) + 5);
  assert.equal(loads(state), loads({ ...state, lastRoadFailure: undefined }));
  assert.ok(loads(unpaved) < loads({ ...unpaved, lastRoadFailure: undefined }));
  assert.deepEqual(shireRoutes(state, 'highfell'), shireRoutes(unpaved, 'highfell'));
  state = advance(state, 32);
  assert.ok(local(state, 'barleywick').worn.includes('road'));
  state.silver = 100;
  state = repair(state, 'barleywick', 'road');
  assert.equal(catchUp(state, OFFLINE_LIMIT).state.turn, state.turn);
  state = advance(state, 2);
  assert.ok(!local(state, 'barleywick').worn.includes('road'));
  assert.equal(local(state, 'reedmere').record.filter(e => e.kind === 'roadOpening').length, 1);
});

test('upland terraces benefit worked marginal plots and the kiln depends on local granary service', () => {
  let state = newRealm(0);
  assert.equal(commission(state, 'highfell', 'kiln'), state);
  assert.equal(commission(state, 'barleywick', 'terraces'), state);
  assert.equal(commission(state, 'reedmere', 'kiln'), state);
  const hill = local(state, 'highfell');
  hill.extraPlots = 18;
  hill.fertilePlots = 6;
  hill.homes = householdCapacity(hill);
  state = advance(commission(state, 'highfell', 'terraces'), 3);
  state.turn = 5;
  const plain = structuredClone(state);
  local(plain, 'highfell').built = [];
  const harvest = realm => local(advanceSeason(realm, { weather: 'flood' }), 'highfell').report.fieldHarvest;
  assert.ok(harvest(state) > harvest(plain));
  local(state, 'highfell').extraPlots = local(plain, 'highfell').extraPlots = 4;
  assert.equal(harvest(state), harvest(plain));

  state = advance(commission(state, 'reedmere', 'granary'), 2);
  state = advance(commission(state, 'reedmere', 'kiln'), 2);
  state.turn = 9;
  state.dampHarvests = 2;
  for (const s of state.shires) {
    s.grain = 90;
    s.homes = householdCapacity(s);
  }
  local(state, 'reedmere').extraPlots = 12;
  const plainKiln = structuredClone(state);
  local(plainKiln, 'reedmere').built = ['granary'];
  const wet = realm => advanceSeason(realm, { weather: 'rain' });
  const crop = realm => local(wet(realm), 'reedmere').report;
  assert.equal(crop(state).fieldHarvest - crop(plainKiln).fieldHarvest, 3);
  assert.ok(crop(state).rot < crop(plainKiln).rot);
  assert.match(wet(state).lastRot.detail, /sound granary, drying kiln/);
  local(state, 'reedmere').worn = ['granary'];
  assert.equal(crop(state).fieldHarvest, crop(plainKiln).fieldHarvest);
});
