import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, catchUp, commission, householdCapacity, newRealm, OFFLINE_LIMIT,
  benchDocket, goodCommons, petitionDetails, repair, repairCost, rule, shireRoutes, workTerms, WORKS } from '../src/realm.js';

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
  assert.match(plan.text, /\+8 loads/);
  assert.equal(commission(state, 'reedmere', 'road', 'highfell'), state);
  state = commission(state, 'barleywick', 'road', 'reedmere');
  assert.equal(state.silver, 124 - WORKS.road.cost);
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
  assert.ok(crop(state).dried > 0);
  assert.equal(crop(state).harvest - crop(plainKiln).harvest, crop(state).dried);
  assert.equal(local(advanceSeason(state, {weather: 'mild'}), 'reedmere').report.dried, 0);
  assert.ok(crop(state).rot < crop(plainKiln).rot);
  assert.match(wet(state).lastRot.detail, /Reedmere lost \d+ grain to damp despite the drying kiln/);
  local(state, 'reedmere').worn = ['granary'];
  assert.equal(crop(state).dried, 0);
});

test('Greenholt trades fertile soil for cheaper repairs on roads that carry timber', () => {
  let state = newRealm(0);
  assert.equal(commission(state, 'thornabbey', 'timber'), state);
  state = advance(commission(state, 'greenholt', 'timber'), 3);
  const forest = local(state, 'greenholt');
  forest.fertilePlots = 12;
  assert.equal(goodCommons(forest), 10);
  const hill = local(state, 'highfell');
  hill.built = ['granary'];
  hill.serviced = { granary: 0 };
  state.turn = 25;
  assert.equal(repairCost('granary', state, hill.id), 2);
  assert.equal(repairCost('granary', state, 'reedmere'), 15);
  const repaired = repair(state, hill.id, 'granary');
  assert.equal(repaired.silver, state.silver - 2);
  assert.match(repaired.chronicle[0].detail, /Greenholt supplied/);
  state.embargoes['greenholt-highfell'] = state.turn + 2;
  assert.equal(repairCost('granary', state, hill.id), 15);
  forest.worn = ['timber'];
  assert.equal(goodCommons(forest), 12);
  assert.equal(repairCost('market', state, 'greenholt'), 16);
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
  assert.equal(fee(), 0);
  const settled = rule(state, hearing.id, 'settle');
  assert.equal(settled.silver, state.silver);
  assert.equal(advanceSeason(settled).summary.circuitSaving, 18);
  assert.equal(advance(settled, 4).summary.circuitSaving, 18);
  assert.equal(advance(settled, 5).summary.circuitSaving, 0);
  local(state, 'highfell').claimant = true;
  assert.equal(advanceSeason(rule(state, hearing.id, 'settle')).summary.circuitSaving, 0);
  local(state, 'highfell').claimant = false;
  assert.match(settled.chronicle[0].detail, /at the Kingsbridge bench/);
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
  assert.match(dispute.cause, /claim for payment was left to us/);
  state = advanceSeason(rule(state, dispute.id, 'claimant'));
  assert.equal(local(state, dispute.shire).report.recovered, dispute.amount);
});

test('market receipts require traffic and extra handling capacity requires route trust', () => {
  const s = newRealm(0);
  local(s, 'barleywick').built.push('market');
  const plain = structuredClone(s);
  local(plain, 'barleywick').built = [];
  assert.equal(loads(s), loads(plain));
  s.routes['barleywick-reedmere'] = plain.routes['barleywick-reedmere'] = 3;
  assert.equal(loads(s) - loads(plain), 4);
  local(s, 'reedmere').homes = 78;
  local(s, 'reedmere').grain = 0;
  const busy = local(advanceSeason(s), 'barleywick').report;
  assert.ok(busy.marketDues > 0);
  for (const sh of s.shires) sh.grain = 100;
  const quiet = local(advanceSeason(s), 'barleywick').report;
  assert.equal(quiet.marketDues, 0);
  local(s, 'barleywick').built = [];
  assert.equal(quiet.silver, local(advanceSeason(s), 'barleywick').report.silver - 1);
});

test('ditches protect flooded marshes while ordinary dry fields gain no harvest', () => {
  const s = newRealm(0);
  s.turn = 1;
  for (const sh of s.shires) sh.built.push('drainage');
  const bare = structuredClone(s);
  for (const sh of bare.shires) sh.built = [];
  for (const weather of ['mild', 'flood']) {
    const d = advanceSeason(s, { weather }),
      b = advanceSeason(bare, { weather });
    const gain = (id) => local(d, id).report.harvest - local(b, id).report.harvest;
    assert.equal(gain('reedmere'), weather === 'flood' ? 34 : 0);
    assert.equal(gain('greenholt'), 0);
  }
});

test('granary receipts debit surplus grain only after feeding households and retaining a reserve', () => {
  const s = newRealm(0);
  const host = local(s, 'barleywick');
  host.built.push('granary');
  host.grain = 125;
  const rich = local(advanceSeason(s), 'barleywick').report;
  assert.equal(rich.grainDues, 4);
  assert.equal(
    rich.opening + rich.harvest + rich.bought - rich.sent - rich.eaten - rich.loss - rich.grainDues,
    rich.closing,
  );
  host.grain = 55;
  const ordinary = local(advanceSeason(s), 'barleywick').report;
  assert.ok(ordinary.closing > ordinary.demand);
  assert.equal(ordinary.grainDues, 0);
  host.grain = 0;
  const lean = local(advanceSeason(s), 'barleywick').report;
  assert.equal(lean.grainDues, 0);
});

test('a paved road pays its sponsor for grain carried on that road only', () => {
  const s = newRealm(0);
  const farm = local(s, 'barleywick');
  farm.built = ['road'];
  farm.roadTo = 'reedmere';
  farm.grain = 125;
  local(s, 'reedmere').homes = 78;
  local(s, 'reedmere').grain = 0;
  const busy = advanceSeason(s);
  const receipts = local(busy, 'barleywick').report;
  const shipped = local(busy, 'reedmere').report.partners.find((p) => p.id === 'barleywick').grain;
  assert.equal(receipts.roadRevenue, Math.min(12, shipped));
  for (const sh of s.shires) sh.grain = 100;
  assert.equal(local(advanceSeason(s), 'barleywick').report.roadRevenue ?? 0, 0);
});

test('the fair takes neither grain nor rents without an ordinary abbey shipment', () => {
  const state = newRealm(0);
  local(state, 'thornabbey').built.push('fair');
  for (const shire of state.shires) shire.grain = 110;
  const quiet = advanceSeason(state);
  assert.equal(local(quiet, 'thornabbey').report.fairRevenue ?? 0, 0);
  assert.ok(quiet.shires.every((s) => !s.report.fairDue));
});

test('a local toll hearing still pays for its own arbiter when the courthouse is open', () => {
  const state = newRealm(0);
  const toll = state.petitions.find((p) => p.kind === 'toll');
  local(state, 'kingsbridge').built.push('court');
  const fee = () => petitionDetails(state, toll).options.find((o) => o.id === 'arbitrate').cost;
  assert.equal(fee(), 16);
  local(state, toll.shire).claimant = true;
  assert.equal(fee(), 16);
});

test('seasonal authority reflects an outstanding joint dispute and identifies its cost', () => {
  const opening = newRealm(0);
  const hearing = { id: 'repayment-standing', shire: 'greenholt', other: 'highfell', kind: 'repayment',
    title: 'Return grain', opened: 0, amount: 4, cause: 'A neighbor seeks repayment.' };
  opening.legitimacy = 90;
  opening.petitions = [hearing];
  for (const shire of opening.shires) shire.grain = 100;
  const waiting = advanceSeason(opening, { weather: 'mild' });
  const settled = advanceSeason(rule(opening, hearing.id, 'settle'), { weather: 'mild' });
  assert.equal(settled.legitimacy, 91);
  assert.equal(waiting.legitimacy, 90);
  assert.ok(waiting.summary.events.some(e => e.detail.includes('Greenholt and Highfell are still waiting to be heard over the missing grain')));
});

test('the circuit follows a returning party through distinct mediations at a working courthouse', () => {
  let state = newRealm(0);
  const seat = local(state, 'kingsbridge');
  seat.built = ['court'];
  const claim = { id: 'shipment-first', kind: 'shipment', shire: 'highfell', other: 'greenholt',
    opened: 0, title: 'Short shipment', amount: 4, cause: 'The buyer fell short.' };
  state.petitions = [claim];
  const first = rule(state, claim.id, 'settle');
  assert.equal(benchDocket(first), 1);
  assert.equal(advanceSeason(first).summary.circuitSaving, 0);
  state = advanceSeason(first);
  const next = { ...claim, id: 'shipment-second', other: 'barleywick', opened: state.turn };
  state.petitions = [next];
  assert.equal(benchDocket(state), 2);
  const seated = rule(state, next.id, 'settle');
  assert.equal(advanceSeason(seated).summary.circuitSaving, 18);
  local(seated, 'kingsbridge').worn = ['court'];
  assert.equal(advanceSeason(seated).summary.circuitSaving, 0);
});
