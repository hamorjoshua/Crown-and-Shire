import assert from 'node:assert/strict';
import test from 'node:test';

import { advanceSeason, commission, newRealm, petitionDetails, rule, setPolicy, shireEffects, shireRoutes } from '../src/realm.js';
import { forecastCharterAppeal } from '../src/observatory.js';

function seasons(state, count) {
  for (let index = 0; index < count; index++) state = advanceSeason(state);
  return state;
}

const shire = (state, id) => state.shires.find((item) => item.id === id);
const road = (state, from, to) => shireRoutes(state, from).find((route) => route.id === to);

test('the first winter has an observable unattended outcome and more than one prevention', () => {
  const initial = newRealm(0);
  const winter = seasons(initial, 3);
  const winterWithDrainage = seasons(commission(initial, 'reedmere', 'drainage'), 3);
  const winterWithOpenRoads = seasons(setPolicy(initial, 'roads'), 3);
  const reedmere = shire(winter, 'reedmere');

  assert.equal(winter.weather, 'frost');
  assert.ok(reedmere.report.shortage >= 4);
  assert.ok(reedmere.report.weatherLoss > 0);
  assert.ok(winter.summary.events.some((event) => event.type === 'people' && event.shire === 'reedmere'));
  assert.equal(shire(winterWithDrainage, 'reedmere').report.shortage, 0);
  assert.equal(shire(winterWithOpenRoads, 'reedmere').report.shortage, 0);
  assert.ok(shire(winterWithOpenRoads, 'reedmere').report.bought > reedmere.report.bought);
  assert.ok(winterWithDrainage.silver < winter.silver);
});

test('buying relief changes harvests while requisition redirects trade for three seasons', () => {
  const initial = newRealm(0);
  const petition = initial.petitions.find(({ kind }) => kind === 'grain');
  const relief = rule(initial, petition.id, 'relief');
  const requisition = rule(initial, petition.id, 'requisition');

  assert.equal(road(requisition, 'reedmere', 'barleywick').capacity, 0);
  assert.equal(road(requisition, 'barleywick', 'reedmere').embargo, 3);
  assert.equal(road(relief, 'reedmere', 'barleywick').embargo, 0);
  assert.equal(shireEffects(relief, 'reedmere').find((effect) => effect.label === 'Royal seed reserve').expires, 4);
  assert.ok(shireEffects(requisition, 'barleywick').some((effect) => effect.label === 'Reedmere road closed'));

  const winterWithRelief = seasons(relief, 3);
  const winterWithRequisition = seasons(requisition, 3);
  assert.equal(shire(winterWithRelief, 'reedmere').report.seedReserve, 4);
  assert.equal(shire(winterWithRequisition, 'reedmere').report.seedReserve, 0);
  assert.ok(shire(seasons(initial, 3), 'reedmere').report.partners.some((partner) => partner.id === 'barleywick'));
  assert.equal(shire(winterWithRequisition, 'reedmere').report.partners.some((partner) => partner.id === 'barleywick'), false);
  assert.ok(shire(winterWithRequisition, 'reedmere').report.partners.some((partner) => partner.id === 'thornabbey'));
  assert.equal(road(winterWithRequisition, 'reedmere', 'barleywick').embargo, 0);
  assert.ok(winterWithRequisition.summary.events.some((event) => event.title.includes('road reopens')));
  assert.equal(shire(seasons(relief, 5), 'reedmere').report.seedReserve, 0);
});

test('a toll charter collects recurring silver while the arbiter opens more trade', () => {
  const initial = newRealm(0);
  const petition = initial.petitions.find(({ kind }) => kind === 'toll');
  const opened = rule(initial, petition.id, 'arbitrate');
  const chartered = rule(initial, petition.id, 'uphold');

  assert.equal(road(opened, 'greenholt', 'thornabbey').safePassage, 4);
  assert.ok(road(opened, 'greenholt', 'thornabbey').capacity > road(chartered, 'greenholt', 'thornabbey').capacity);
  assert.equal(shireEffects(chartered, 'greenholt').find((effect) => effect.label === 'Toll charter').expires, 6);
  assert.equal(shire(seasons(chartered, 1), 'greenholt').report.silver - shire(seasons(opened, 1), 'greenholt').report.silver, 2);
  assert.equal(shireEffects(seasons(chartered, 5), 'greenholt').find((effect) => effect.label === 'Toll charter').expires, 6);
  assert.equal(shireEffects(seasons(chartered, 6), 'greenholt').some((effect) => effect.label === 'Toll charter'), false);

  const stores = { highfell: 2, greenholt: 0, kingsbridge: 2, barleywick: 16, reedmere: 20, thornabbey: 100 };
  const poorStores = { ...initial, shires: initial.shires.map((item) => ({ ...item, grain: stores[item.id] })) };
  const drySummer = (option) => advanceSeason(rule(poorStores, petition.id, option), { weather: 'dry' });
  assert.equal(shire(drySummer('arbitrate'), 'greenholt').report.shortage, 0);
  assert.ok(shire(drySummer('uphold'), 'greenholt').report.shortage > 0);
});

test('existing saves can advance and use the new rulings without migration', () => {
  const legacy = newRealm(0);
  delete legacy.embargoes;
  const initial = structuredClone(legacy);
  const requisition = rule(legacy, legacy.petitions[0].id, 'requisition');

  assert.deepEqual(legacy, initial);
  assert.equal(road(requisition, 'reedmere', 'barleywick').embargo, 3);
  assert.ok(advanceSeason(legacy).summary.events.length);
});

test('an unanswered hearing closes in its third live season according to the local issue', () => {
  const initial = newRealm(0);
  const autumn = seasons(initial, 2);
  assert.deepEqual(autumn.petitions, initial.petitions);
  assert.match(petitionDetails(autumn, autumn.petitions[0]).hearing, /1 season\./);

  const winter = advanceSeason(autumn);
  const withoutHearings = advanceSeason({ ...autumn, petitions: [] });
  assert.equal(winter.petitions.length, 0);
  assert.equal(winter.legitimacy, withoutHearings.legitimacy - 4 - 1);
  const notices = winter.summary.events.filter(({ type }) => type === 'petition');
  assert.ok(notices.some(({ shire, detail }) => shire === 'reedmere' && detail.includes('4 legitimacy')));
  assert.ok(notices.some(({ shire, detail }) => shire === 'greenholt' && detail.includes('1 legitimacy')));
  assert.equal(rule(winter, initial.petitions[0].id, 'relief'), winter);
});

test('delegating a persistent grievance before the hearing closes costs one legitimacy', () => {
  const autumn = seasons(newRealm(0), 2);
  const petition = autumn.petitions.find(({ shire }) => shire === 'reedmere');
  const delegated = rule(autumn, petition.id, 'decline');
  assert.equal(delegated.legitimacy, autumn.legitimacy - 1);
  assert.equal(advanceSeason(delegated).legitimacy, advanceSeason(autumn).legitimacy + 3);
});

function charterWinter(ruling) {
  const autumn = seasons(rule(newRealm(0), 'greenholt-toll-0', ruling), 2);
  for (const shire of autumn.shires) shire.grain = 0;
  return advanceSeason(autumn, { weather: 'frost' });
}

test('an appeal requires both a royal charter at midterm and a local grain shortage', () => {
  const wellFed = seasons(rule(newRealm(0), 'greenholt-toll-0', 'uphold'), 3);
  assert.ok(!wellFed.petitions.some(({ kind }) => kind === 'appeal'));
  assert.ok(!charterWinter('arbitrate').petitions.some(({ kind }) => kind === 'appeal'));
  const winter = charterWinter('uphold');
  const appeal = winter.petitions.find(({ kind }) => kind === 'appeal');
  assert.equal(appeal.shire, 'greenholt');
  assert.ok(appeal.cause.includes(`Kingsbridge finished ${shire(winter, 'kingsbridge').report.shortage} grain short`));
  assert.deepEqual(petitionDetails(winter, appeal).options.map(({ id }) => id), ['buyout', 'confirm']);
  assert.deepEqual(advanceSeason(winter).petitions.filter(({ kind }) => kind === 'appeal'), [appeal]);
});

test('charter forecasts distinguish lower, mixed and unchanged shortfalls without using the weather seed', () => {
  const winter = charterWinter('uphold');
  const appeal = winter.petitions.find(({ kind }) => kind === 'appeal');
  const snapshot = structuredClone(winter);
  const unchanged = forecastCharterAppeal(winter, appeal);
  assert.equal(unchanged.same, 3);
  assert.equal(unchanged.favorsBuyout, false);
  assert.deepEqual(unchanged.confirm, unchanged.buyout);

  const stores = (stock) => ({ ...winter, shires: winter.shires.map((item) => ({ ...item, grain: stock[item.id] ?? item.grain })) });
  const favorableState = stores({ highfell: 28 });
  const favorable = forecastCharterAppeal(favorableState, appeal);
  assert.equal(favorable.lower, 2);
  assert.equal(favorable.higher, 0);
  assert.equal(favorable.favorsBuyout, true);
  assert.deepEqual(favorable.lowerBy, { low: 1, high: 2 });
  assert.deepEqual(favorable, forecastCharterAppeal({ ...favorableState, seed: favorableState.seed + 1 }, appeal));

  const mixed = forecastCharterAppeal(stores({ highfell: 20, kingsbridge: 32 }), appeal);
  assert.equal(mixed.lower, 1);
  assert.equal(mixed.higher, 1);
  assert.equal(mixed.same, 1);
  assert.equal(mixed.favorsBuyout, false);
  assert.equal(forecastCharterAppeal({ ...winter, silver: 11 }, appeal), null);
  assert.deepEqual(winter, snapshot);
});

test('buyout removes the toll immediately while confirmation preserves the original end date and payments', () => {
  const winter = charterWinter('uphold');
  const appeal = winter.petitions.find(({ kind }) => kind === 'appeal');
  const empty = { ...winter, silver: 11 };
  assert.equal(rule(empty, appeal.id, 'buyout'), empty);
  const buy = rule(winter, appeal.id, 'buyout');
  const keep = rule(winter, appeal.id, 'confirm');
  assert.equal(buy.silver, winter.silver - 12);
  assert.equal(keep.silver, winter.silver);
  assert.equal(shire(keep, 'greenholt').tollFranchiseUntil, 6);
  assert.equal(shireEffects(buy, 'greenholt').some(({ label }) => label === 'Toll charter'), false);
  assert.equal(road(buy, 'greenholt', 'highfell').capacity - road(keep, 'greenholt', 'highfell').capacity, 5);
  assert.equal(rule(buy, appeal.id, 'buyout'), buy);
  assert.equal(rule(keep, appeal.id, 'uphold'), keep);
  const expiry = seasons(winter, 3);
  assert.equal(expiry.legitimacy, seasons(keep, 3).legitimacy - 1);
  assert.ok(!expiry.petitions.some(({ id }) => id === appeal.id));
  assert.ok(expiry.summary.events.some(({ detail }) => detail.includes('unanswered appeal costs 1')));
});
