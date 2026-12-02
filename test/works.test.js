import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, catchUp, commission, householdCapacity, newRealm, OFFLINE_LIMIT,
  goodCommons, petitionDetails, repair, repairCost, rule, shireRoutes, workTerms } from '../src/realm.js';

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

test('Greenholt trades fertile soil for cheaper repairs on roads that carry timber', () => {
  let state = newRealm(0);
  assert.equal(commission(state, 'thornabbey', 'timber'), state);
  state = advance(commission(state, 'greenholt', 'timber'), 3);
  const forest = local(state, 'greenholt');
  forest.fertilePlots = 12;
  assert.equal(goodCommons(forest), 8);
  const hill = local(state, 'highfell');
  hill.built = ['granary'];
  hill.serviced = { granary: 0 };
  state.turn = 25;
  assert.equal(repairCost('granary', state, hill.id), 11);
  assert.equal(repairCost('granary', state, 'reedmere'), 21);
  const repaired = repair(state, hill.id, 'granary');
  assert.equal(repaired.silver, state.silver - 11);
  assert.match(repaired.chronicle[0].detail, /Greenholt supplied/);
  state.embargoes['greenholt-highfell'] = state.turn + 2;
  assert.equal(repairCost('granary', state, hill.id), 21);
  forest.worn = ['timber'];
  assert.equal(goodCommons(forest), 12);
  assert.equal(repairCost('market', state, 'greenholt'), 24);
});

test('the royal bench funds mediation only while sound and accepted by both reeves', () => {
  let state = advance(commission(newRealm(0), 'kingsbridge', 'court'), 3);
  const hearing = { id: 'repayment-bench', shire: 'greenholt', other: 'highfell', kind: 'repayment',
    title: 'Return grain', opened: state.turn, amount: 4, cause: 'A neighbor seeks repayment.' };
  state.petitions.push(hearing);
  const fee = () => petitionDetails(state, hearing).options.find(o => o.id === 'settle').cost;
  assert.equal(fee(), 0);
  local(state, 'highfell').claimant = true;
  assert.equal(fee(), 6);
  local(state, 'highfell').claimant = false;
  local(state, 'highfell').record.push({ kind: 'judgment', turn: state.turn - 1, neighbor: 'greenholt', outcome: 'lost', hearing: 'repayment-old' });
  assert.equal(fee(), 2);
  const settled = rule(state, hearing.id, 'settle');
  assert.equal(settled.silver, state.silver - 2);
  assert.match(settled.chronicle[0].detail, /courthouse covers/);
  local(state, 'kingsbridge').worn = ['court'];
  assert.equal(fee(), 12);
});

test('fair dues from real shipments can lead to a compensation hearing and an enforceable repayment', () => {
  let state = advance(commission(newRealm(0), 'thornabbey', 'fair'), 2);
  // A short winter with just one nearby exporter.
  for (const s of state.shires) {
    s.grain = s.id === 'thornabbey' ? 110 : 0;
    s.homes = householdCapacity(s);
  }
  const ordinary = structuredClone(state);
  local(ordinary, 'thornabbey').worn = ['fair'];
  const without = advanceSeason(ordinary, { weather: 'frost' });
  state = advanceSeason(state, { weather: 'frost' });
  const payer = state.shires.find(s => s.record.some(e => e.kind === 'fairDue'));
  assert.ok(payer);
  const taking = payer.record.find(e => e.kind === 'fairDue');
  assert.ok(payer.report.shortage >= 1 && taking.amount > 0);
  assert.ok(local(state, 'thornabbey').report.fairRevenue > 0);
  assert.ok(payer.report.bought < local(without, payer.id).report.bought);
  assert.ok(!state.petitions.some(p => p.kind === 'compensation' && p.shire === payer.id));
  for (let i = 0; i < 8; i++) {
    state = advanceSeason(state);
    if (state.petitions.some(p => p.shire === payer.id && p.kind === 'compensation')) break;
  }
  const claim = state.petitions.find(p => p.shire === payer.id && p.kind === 'compensation');
  assert.match(claim.cause, /Thorn Abbey’s grain fair kept/);
  const compensated = rule(state, claim.id, 'grant');
  assert.equal(compensated.silver, state.silver - taking.amount);
  state = rule(state, claim.id, 'decline');
  for (let i = 0; i < 6 && !state.petitions.some(p => p.title === 'Repayment of abbey fair dues'); i++) {
    state = advanceSeason(state);
  }
  const dispute = state.petitions.find(p => p.title === 'Repayment of abbey fair dues');
  assert.equal(dispute.other, 'thornabbey');
  assert.match(dispute.cause, /compensation claim went delegated/);
  state = advanceSeason(rule(state, dispute.id, 'claimant'));
  assert.equal(local(state, dispute.shire).report.recovered, dispute.amount);
});
