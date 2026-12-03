import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSeason, claimantRequest, commission, newRealm, petitionDetails, repair, rule, takeRoyalAction } from '../src/realm.js';

const local = (s, id) => s.shires.find(x => x.id === id);
const season = s => advanceSeason(s, { weather: 'mild' });
const back = shire => shire.record.findLast(e => e.side === 'crown');

function opening() {
  const state = newRealm(0);
  state.silver = 300;
  state.turn = 32;
  state.legitimacy = 60;
  state.petitions = [];
  for (const shire of state.shires) shire.grain = 120;
  return state;
}

function defect(state, id, grievance, earlier = []) {
  const s = local(state, id);
  s.record.push(...earlier, { turn: state.turn - 1, ...grievance });
  s.record.push({ turn: state.turn, kind: 'allegiance', side: 'claimant', cause: s.record.length - 1, detail: grievance.detail });
  s.claimant = true;
}

function hear(state, petition, choice) {
  const p = { id: 'case-' + state.turn + '-' + state.chronicle.length, opened: state.turn, cause: 'A shire petitions the Crown.', ...petition };
  state.petitions.push(p);
  const ruled = rule(state, p.id, choice);
  assert.notEqual(ruled, state, 'the ruling must be available');
  return ruled;
}

const hunger = { kind: 'refused', request: 'grain', detail: 'Our grain hearing went unheard.' };
const judgment = { kind: 'judgment', outcome: 'lost', neighbor: 'highfell', hearing: 'shipment-old', detail: 'Highfell won the case.' };
const grain = id => ({ shire: id, kind: 'grain' });
const shipment = (shire, other) => ({ kind: 'shipment', shire, other, title: 'Short shipment', amount: 4 });

test('the Crown’s first remedy changes who returns first and an overlooked open hearing delays the other', () => {
  let s = opening();
  for (const id of ['highfell', 'reedmere']) defect(s, id, hunger);
  s = season(hear(s, grain('thornabbey'), 'relief'));
  assert.ok(local(s, 'highfell').claimant && local(s, 'reedmere').claimant);
  for (const [first, second] of [['reedmere', 'highfell'], ['highfell', 'reedmere']]) {
    let replay = structuredClone(s);
    replay.petitions = [first, second].map(id => ({ ...grain(id), id, opened: s.turn, cause: 'Our stores are thin.' }));
    replay = rule(replay, first, 'relief');
    assert.ok(claimantRequest(replay, local(replay, second)).toLowerCase().includes(first));
    assert.equal(local(replay, second).record.findLast(e => e.kind === 'passedOver').beneficiary, first);
    replay = season(rule(replay, second, 'relief'));
    const firstReturn = back(local(replay, first));
    assert.match(firstReturn.detail, /grain hearing went unheard.*bought 22 grain/);
    replay = season(season(JSON.parse(JSON.stringify(replay))));
    assert.ok(local(replay, second).claimant);
    replay = season(replay);
    assert.equal(back(local(replay, second)).turn - firstReturn.turn, 3);
  }
});

test('repairing a different worn work leaves the original grievance open', () => {
  let s = opening();
  const hill = local(s, 'highfell');
  hill.built = ['market', 'granary'];
  hill.worn = [...hill.built];
  hill.serviced = { market: 0, granary: 0 };
  defect(s, hill.id, { kind: 'failure', work: 'market', detail: 'The market hall failed.' });
  s = season(season(repair(s, hill.id, 'granary')));
  assert.ok(local(s, hill.id).claimant);
  s = season(repair(s, hill.id, 'market'));
  assert.ok(local(s, hill.id).claimant);
  s = season(s);
  assert.match(back(local(s, hill.id)).detail, /Market hall restored/);
});

test('a completed granary or a productive grant can answer hunger, and a land claimant needs plots', () => {
  for (const remedy of ['granary', 'allot']) {
    let s = opening();
    defect(s, 'reedmere', hunger);
    if (remedy === 'allot') {
      const reed = local(s, 'reedmere');
      reed.homes = 78;
      reed.grain = 0;
      for (const id of ['kingsbridge', 'barleywick', 'thornabbey']) {
        s.embargoes[[id, reed.id].sort().join('-')] = s.turn + 3;
      }
      const baseline = local(season(s), reed.id).report;
      assert.ok(baseline.shortage > 0);
      reed.grain = baseline.shortage - 1;
    }
    s = remedy === 'granary' ? season(commission(s, 'reedmere', remedy)) :
      hear(s, { kind: 'land', shire: 'reedmere', plots: 4 }, remedy);
    s = season(s);
    assert.ok(back(local(s, 'reedmere')));
  }
  let s = opening();
  defect(s, 'highfell', { kind: 'land', result: 'no ruling', detail: 'We waited in vain for new plots.' });
  s = season(hear(s, grain('highfell'), 'relief'));
  assert.ok(local(s, 'highfell').claimant);
  s = season(hear(s, { kind: 'land', shire: 'highfell', plots: 4 }, 'allot'));
  assert.match(back(local(s, 'highfell')).detail, /opened 4 new farming plots/);
});

test('a famine or repeated unheard petitions need both grain and lasting provision', () => {
  for (const repeated of [false, true]) {
    let s = opening();
    defect(s, 'reedmere', repeated ? hunger : { kind: 'famine', detail: 'A third of our grain was missing.' },
      repeated ? [{ ...hunger, turn: 29 }] : []);
    s = season(hear(s, grain('reedmere'), 'relief'));
    assert.ok(local(s, 'reedmere').claimant);
    assert.match(claimantRequest(s, local(s, 'reedmere')), /sound storage/);
    for (let i = 0; i < 3; i++) s = season(s);
    assert.ok(local(s, 'reedmere').claimant, 'time alone cannot supply the second remedy');
    s = commission(s, 'reedmere', 'granary');
    for (let i = 0; i < 4; i++) s = season(s);
    const returned = back(local(s, 'reedmere'));
    assert.match(returned.detail, /bought 22 grain/);
    assert.match(returned.detail, /finished the granary/);
  }
});

test('the bench can settle a lost case after authority recovers, an ordinary settlement cannot', () => {
  let s = opening();
  defect(s, 'greenholt', judgment);
  s = season(hear(s, shipment('greenholt', 'highfell'), 'settle'));
  assert.ok(local(s, 'greenholt').claimant);
  local(s, 'kingsbridge').built.push('court');
  s = season(hear(s, shipment('greenholt', 'highfell'), 'settle'));
  assert.match(back(local(s, 'greenholt')).detail, /at the Kingsbridge bench/);
});

test('a repayment ordered for one defector deepens the other’s grievance, and only delivered grain counts', () => {
  let s = opening();
  defect(s, 'barleywick', { kind: 'requisition', amount: 8, to: 'reedmere', detail: 'Eight grain were taken for Reedmere.' });
  defect(s, 'reedmere', judgment);
  const p = { kind: 'repayment', shire: 'barleywick', other: 'reedmere', title: 'Repay our grain', amount: 8, debt: 0 };
  const ordered = hear(s, p, 'claimant');
  const refused = structuredClone(ordered);
  refused.legitimacy = 20;
  assert.equal(local(season(refused), 'barleywick').record.some(e => e.kind === 'repayment'), false);
  s = season(ordered);
  assert.match(back(local(s, 'barleywick')).detail, /returned 8 grain/);
  assert.ok(local(s, 'reedmere').claimant);
  assert.match(claimantRequest(s, local(s, 'reedmere')), /answered Barleywick at our expense/);
  assert.equal(local(s, 'reedmere').record.filter(e => e.kind === 'rivalRemedy').length, 1);
  s = season(hear(s, shipment('reedmere', 'highfell'), 'claimant'));
  assert.ok(local(s, 'reedmere').claimant, 'the additional adverse judgment lengthens reconciliation');
  assert.match(claimantRequest(s, local(s, 'reedmere')), /hear us/);
  s = season(takeRoyalAction(s, 'reedmere', 'visit'));
  s = season(s);
  assert.ok(local(s, 'reedmere').claimant, 'the transfer delays a reeve who has since received justice');
  for (let i = 0; i < 3; i++) s = season(s);
  assert.ok(back(local(s, 'reedmere')));
});

test('relief offered for an outstanding justice grievance is refused once, without spending the full relief cost', () => {
  let s = opening();
  defect(s, 'greenholt', judgment);
  const p = { ...grain('greenholt'), id: 'wrong-offer', opened: s.turn, cause: 'The grain hearing remains open.' };
  s.petitions.push(p);
  const offer = petitionDetails(s, p).options.find(o => o.id === 'relief');
  assert.equal(offer.refusal, true);
  const refused = rule(s, p.id, offer.id);
  assert.equal(refused.silver, s.silver - 2);
  assert.equal(refused.legitimacy, s.legitimacy - 1);
  assert.equal(refused.helpfulRuling, s.helpfulRuling);
  assert.equal(local(refused, 'greenholt').grain, local(s, 'greenholt').grain);
  assert.ok(refused.petitions.some(x => x.id === p.id));
  assert.equal(rule(refused, p.id, offer.id), refused);
  assert.match(refused.chronicle[0].detail, /turned down a delivery of relief grain.*hearing of the case with Highfell/);
  assert.doesNotMatch(refused.chronicle[0].detail, /Buy relief grain|while their grievance stood/);
});

test('a compromise can still delay the paying reeve when the grain actually leaves their shire', () => {
  let s = opening();
  defect(s, 'barleywick', { kind: 'requisition', amount: 8, to: 'reedmere', detail: 'Eight grain were taken for Reedmere.' });
  defect(s, 'reedmere', { kind: 'refused', request: 'toll', detail: 'No safe passage.' });
  const p = { kind: 'repayment', shire: 'barleywick', other: 'reedmere', title: 'Repay our grain', amount: 8, debt: 0 };
  s = hear(s, p, 'settle');
  assert.equal(local(s, 'reedmere').record.some(e => e.kind === 'rivalRemedy'), false);
  s = season(s);
  assert.ok(local(s, 'barleywick').record.some(e => e.kind === 'repayment' && e.amount === 4));
  assert.equal(s.summary.authority.repaymentCost, 1);
  assert.match(claimantRequest(s, local(s, 'reedmere')), /answered Barleywick at our expense/);
});

test('a fresh refusal of the same kind can trigger re-defection in the first weak season', () => {
  let s = opening();
  defect(s, 'greenholt', { kind: 'refused', request: 'toll', detail: 'No safe passage.' });
  s = season(hear(s, { kind: 'toll', shire: 'greenholt' }, 'arbitrate'));
  assert.ok(back(local(s, 'greenholt')));
  s.legitimacy = 28;
  s = hear(s, { kind: 'toll', shire: 'greenholt' }, 'decline');
  s = hear(s, grain('reedmere'), 'decline');
  s = season(s);
  assert.ok(local(s, 'greenholt').claimant);
  assert.equal(!!local(s, 'reedmere').claimant, false);
  assert.match(local(s, 'greenholt').record.at(-1).detail, /wronged this way before/);
});

test('a royal visit reopens a specific old debt, with partial repayment credited and other debts excluded', () => {
  let s = opening();
  defect(s, 'barleywick', { kind: 'requisition', amount: 10, to: 'reedmere', heard: true, detail: 'Ten grain were taken for Reedmere.' });
  const shire = local(s, 'barleywick');
  shire.record.push({ kind: 'repayment', turn: 32, source: 0, amount: 4, detail: 'Four grain came back.' });
  s = season(takeRoyalAction(s, shire.id, 'visit'));
  const claim = s.petitions.find(p => p.kind === 'compensation' && p.shire === shire.id);
  const paid = rule(s, claim.id, 'grant');
  assert.equal(s.silver - paid.silver, 6);
  assert.match(back(local(season(paid), shire.id)).detail, /granted us payment/i);
});

test('an old save recovers the named cause and a fresh unrelated wrong cannot replace it', () => {
  let s = opening();
  const hill = local(s, 'highfell');
  hill.claimant = true;
  s.trustSeasons = 99;
  hill.record = [{ ...hunger, turn: 28 }, { kind: 'allegiance', turn: 31, detail: 'The reeve backed the claimant. ' + hunger.detail },
    { ...judgment, turn: 32 }];
  assert.match(claimantRequest(s, hill), /feed|relief/);
  s = season(s);
  assert.ok(local(s, hill.id).claimant);
});

test('paying one grain claim leaves a fresh taking outstanding', () => {
  let s = opening();
  const id = 'barleywick';
  defect(s, id, { kind: 'requisition', amount: 8, to: 'reedmere', heard: true, detail: 'Eight grain for Reedmere.' });
  const shire = local(s, id);
  const second = shire.record.length;
  shire.record.push({ kind: 'requisition', turn: 32, amount: 6, to: 'greenholt', heard: true, detail: '6 grain for Greenholt.' });
  s = season(hear(s, { kind: 'compensation', shire: id, source: 0 }, 'grant'));
  assert.ok(local(s, id).claimant);
  s = season(takeRoyalAction(s, id, 'visit'));
  const claim = s.petitions.find(p => p.kind === 'compensation' && p.shire === id);
  assert.equal(claim.source, second);
  s = season(rule(s, claim.id, 'grant'));
  s = season(s);
  assert.match(back(local(s, id)).detail, /6 grain for Greenholt/);
});

test('severe hunger and expired ordinary grain hearings leave evidence for the reeve', () => {
  const s = opening();
  const reed = local(s, 'reedmere');
  reed.homes = 145;
  reed.grain = 0;
  for (const id of ['kingsbridge', 'barleywick', 'thornabbey']) {
    s.embargoes[[id, 'reedmere'].sort().join('-')] = s.turn + 3;
  }
  s.petitions = [{ ...grain(reed.id), opened: s.turn - 2, id: 'hungry', cause: 'Our stores are empty.' }];
  const harvest = season(s);
  const record = local(harvest, reed.id).record;
  assert.ok(record.some(e => e.kind === 'famine' && e.detail.includes(String(local(harvest, reed.id).report.shortage))));
  assert.ok(record.some(e => e.kind === 'refused' && e.request === 'grain' && /unheard/.test(e.detail)));
});

test('an older claimant save can honor compensation that was paid before the generic defection', () => {
  const s = opening();
  const shire = local(s, 'barleywick');
  shire.claimant = true;
  shire.record = [
    { kind: 'requisition', amount: 8, to: 'reedmere', turn: 28, detail: 'Eight grain for Reedmere.' },
    { kind: 'response', request: 'compensation', answer: 'granted', source: 0, turn: 29, detail: 'The Crown paid eight silver.' },
    { kind: 'allegiance', turn: 30, detail: 'The reeve recalls: Eight grain for Reedmere.' },
  ];
  assert.match(back(local(season(s), shire.id)).detail, /paid eight silver/);
});

test('a paper land grant whose fields produce no grain cannot answer a food grievance', () => {
  let s = opening();
  defect(s, 'reedmere', hunger);
  s = season(hear(s, { kind: 'land', shire: 'reedmere', plots: 4 }, 'allot'));
  const shire = local(s, 'reedmere');
  assert.equal(shire.report.workedPlots, 0);
  assert.ok(shire.claimant);
  assert.ok(!shire.record.some(e => e.kind === 'grantHarvest'));
});

test('a visited shire can accept a completed local investment in place of a failed work', () => {
  let s = opening();
  const hill = local(s, 'highfell');
  hill.built.push('market');
  hill.worn = ['market'];
  hill.serviced = { market: 0 };
  defect(s, hill.id, { kind: 'failure', work: 'market', detail: 'Our market failed.' });
  s = season(season(commission(s, hill.id, 'terraces')));
  assert.ok(local(s, hill.id).claimant);
  s = season(takeRoyalAction(s, hill.id, 'visit'));
  assert.ok(local(s, hill.id).worn.includes('market'));
  assert.match(back(local(s, hill.id)).detail, /finished the hillside terraces/i);
  assert.ok(local(s, 'greenholt').record.some(e => e.action === 'visit' && e.surcharge > 0));
});

test('a famine can be answered by a neighbor’s grain and an inquiry that actually saves stocks', () => {
  let s = opening();
  defect(s, 'reedmere', { kind: 'famine', detail: 'We went hungry.' });
  s = hear(s, grain('reedmere'), 'requisition');
  const delivery = local(s, 'reedmere').record.find(e => e.kind === 'grainDelivery');
  assert.ok(delivery.amount > 0);
  assert.equal(local(s, delivery.from).record.at(-1).amount, delivery.amount);
  s = season(takeRoyalAction(s, 'reedmere', 'inquiry'));
  assert.ok(local(s, 'reedmere').record.some(e => e.kind === 'audit' && e.saved > 0));
  s = season(s);
  assert.match(back(local(s, 'reedmere')).detail, /sent us .* grain/);
  assert.match(back(local(s, 'reedmere')).detail, /salvaged/);
});

test('repeated visits cannot substitute for reopening a road after repeated refusals', () => {
  let s = opening();
  const toll = { kind: 'refused', request: 'toll', detail: 'The toll stands.' };
  defect(s, 'greenholt', toll, [{ ...toll, turn: 29 }]);
  s = season(takeRoyalAction(s, 'greenholt', 'visit'));
  for (let i = 0; i < 3; i++) s = season(s);
  s = season(takeRoyalAction(s, 'greenholt', 'visit'));
  assert.ok(local(s, 'greenholt').claimant);
  assert.match(claimantRequest(s, local(s, 'greenholt')), /carriers/);
  s = season(hear(s, { kind: 'toll', shire: 'greenholt' }, 'arbitrate'));
  s = season(s);
  assert.ok(back(local(s, 'greenholt')));
});

test('recognizing a shire’s own land settlement requires plots and a subsequent royal visit', () => {
  let s = opening();
  s.legitimacy = 30;
  const hill = local(s, 'highfell');
  hill.homes = 73;
  hill.landPressure = 8;
  defect(s, hill.id, { kind: 'land', result: 'no ruling', detail: 'We sought plots.' });
  s = season(s);
  assert.ok(local(s, hill.id).record.some(e => e.kind === 'land' && e.plots > 0));
  assert.ok(local(s, hill.id).localDuesUntil > s.turn);
  s.legitimacy = 50;
  s = season(s);
  assert.ok(local(s, hill.id).claimant);
  s = season(takeRoyalAction(s, hill.id, 'visit'));
  assert.match(back(local(s, hill.id)).detail, /plots locally/);
});
