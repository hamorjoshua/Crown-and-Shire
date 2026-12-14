import test from 'node:test';
import assert from 'node:assert/strict';
import march, { CROSSINGS, OUTER } from '../src/realms/march/index.js';

// Node runs this file in its own process. Select the pack before loading the engine.
process.env.CROWN_REALM = 'march';
const { newRealm, advanceSeason, petitionDetails, rule, shireRoutes } = await import('../src/realm.js');
const { getShire, needs, ruleTools } = await import('../src/realm-state.js');
const { grievanceKind } = await import('../src/allegiance.js');
const { grainPlea, movingAccount } = await import('../src/prose.js');
const { forecastSeason } = await import('../src/observatory.js');
const { settleTrade } = await import('../src/trade.js');

const keyOf = pair => [...pair].sort().join('-');

function market() {
  const state = newRealm(0);
  for (const s of state.shires) {
    s.grain = needs(s) + 4;
    s.toll = s.friction = 0;
    s.report = { bought: 0, sent: 0, partners: [] };
  }
  return state;
}

test('smoke raises raid risk and each garrison shields its bank and crossing', () => {
  for (const pair of CROSSINGS) {
    const state = market();
    state.turn = 4;
    const tools = { ...ruleTools(state), roll: label => label.startsWith('raid-') ? 0.28 : 0 };
    const clear = structuredClone(state);
    clear.weather = 'mild';
    march.rules.afterHarvest(clear, tools);
    assert.deepEqual(clear.shires.map(s => s.grain), state.shires.map(s => s.grain));
    const guarded = structuredClone(state);
    guarded.garrisonedCrossings = { [keyOf(pair)]: state.turn };
    march.rules.afterHarvest(guarded, tools);
    const before = getShire(state, pair[0]).grain;
    assert.equal(getShire(guarded, pair[0]).grain, before);
    assert.equal(guarded.cutCrossings?.[keyOf(pair)], undefined);
    march.rules.afterHarvest(state, tools);
    const bank = getShire(state, pair[0]);
    assert.equal(bank.grain, before - bank.report.raided);
    assert.ok(bank.report.raided > 0);
    assert.equal(state.cutCrossings[keyOf(pair)], state.turn);
    assert.match(bank.record.at(-1).detail, /turned back the carts/);
    assert.ok(state.chronicle.some(e => e.shire === bank.id && e.detail === bank.record.at(-1).detail));
    for (const s of state.shires) assert.equal(Boolean(s.report.raided), OUTER.includes(s.id));
  }
});

for (const pair of CROSSINGS) {
  test(`cuts, guards and embargoes at ${pair.join('–')} agree across routes, forecasts and trade`, () => {
    const [outer, inner] = pair;
    const state = market();
    state.seed = 1; // Neither outer bank is raided in this forecast.
    state.turn = 2; // Forecast winter, when the buyer's own crop is small.
    getShire(state, outer).grain = 125;
    getShire(state, inner).grain = 0;
    const key = keyOf(pair);
    function badge() { return shireRoutes(state, inner).find(r => r.id === outer).capacity; }
    function imports() { return forecastSeason(state).shires[inner].partners.find(p => p.id === outer)?.imports.high ?? 0; }
    function loads() {
      const live = structuredClone(state);
      live.turn++;
      settleTrade(live);
      return getShire(live, inner).report.partners.find(p => p.id === outer)?.grain ?? 0;
    }
    const clear = badge();
    assert.ok(imports() > 0);
    assert.equal(loads(), clear - march.weather.smoke.roadPenalty);
    state.cutCrossings = { [key]: state.turn + 1 };
    assert.deepEqual([badge(), imports(), loads()], [0, 0, 0]);
    state.garrisonedCrossings = { [key]: state.turn + 1 };
    assert.equal(badge(), clear + 3);
    assert.equal(loads(), clear + 3);
    assert.ok(imports() > 0);
    state.embargoes[key] = state.turn + 1;
    assert.deepEqual([badge(), imports(), loads()], [0, 0, 0]);
    state.turn++;
    assert.equal(badge(), clear);
  });
}

function hearings() {
  const state = market();
  state.turn = 4;
  state.petitions = [];
  state.cutCrossings = { [keyOf(CROSSINGS[1])]: state.turn };
  getShire(state, 'kilnfield').report.raided = 5;
  getShire(state, 'bellmarket').report.shortage = 3;
  march.rules.afterSeason(state, { ...ruleTools(state), roll: () => 0 });
  return state;
}

test('the ferry watch offers three trading seasons, immediate grain or a road grievance', () => {
  const state = hearings();
  const p = state.petitions.find(p => p.kind === 'crossingWatch');
  assert.equal(p.shire, 'kilnfield');
  assert.match(petitionDetails(state, p).title, /ferry/);
  const key = keyOf(CROSSINGS[1]);
  const paid = rule(state, p.id, 'arbitrate');
  assert.equal(paid.silver, state.silver - 18);
  assert.equal(paid.garrisonedCrossings[key], state.turn + 3);
  const escort = rule(state, p.id, 'relief');
  assert.equal(escort.silver, state.silver - 9);
  assert.equal(getShire(escort, p.shire).grain, getShire(state, p.shire).grain + 12);
  assert.equal(escort.garrisonedCrossings?.[key], undefined);
  const refused = rule(state, p.id, 'decline');
  assert.equal(refused.legitimacy, state.legitimacy - 2);
  assert.equal(grievanceKind(getShire(refused, p.shire).record.at(-1)), 'road');
});

test('the host reeve can secure Crown billets or levy rooms on both gate wards', () => {
  const state = hearings();
  const p = state.petitions.find(p => p.kind === 'wallRefugees');
  const host = getShire(state, p.shire);
  host.friction = 4;
  assert.equal(petitionDetails(state, p).options.length, 3);
  const paid = rule(state, p.id, 'arbitrate');
  assert.equal(paid.silver, state.silver - 14);
  assert.equal(paid.legitimacy, state.legitimacy + 1);
  assert.equal(getShire(paid, host.id).grain, host.grain + 12);
  assert.equal(getShire(paid, host.id).friction, 1);
  const levy = rule(state, p.id, 'levy');
  assert.equal(levy.silver, state.silver);
  assert.equal(getShire(levy, host.id).grain, host.grain + 5);
  for (const [, id] of CROSSINGS) assert.equal(getShire(levy, id).friction, getShire(state, id).friction + 2);
  const refused = rule(state, p.id, 'decline');
  assert.equal(refused.legitimacy, state.legitimacy - 2);
  assert.equal(grievanceKind(getShire(refused, host.id).record.at(-1)), 'hunger');
});

for (const kind of ['crossingWatch', 'wallRefugees']) {
  test(`an unheard ${kind} costs four legitimacy and leaves a dated refusal`, () => {
    let state = hearings();
    const p = state.petitions.find(p => p.kind === kind);
    state = advanceSeason(advanceSeason(state));
    assert.equal(petitionDetails(state, p).remaining, 1);
    const without = structuredClone(state);
    without.petitions = without.petitions.filter(q => q.id !== p.id);
    state = advanceSeason(state);
    assert.equal(state.legitimacy, advanceSeason(without).legitimacy - 4);
    assert.ok(!state.petitions.some(q => q.kind === kind));
    assert.ok(getShire(state, p.shire).record.some(e => e.kind === 'refused' && e.hearing === p.id && e.turn === state.turn));
  });
}

test('March crop losses reach grain testimony and accounts of households leaving', () => {
  const state = market();
  const s = getShire(state, 'westlea');
  s.report = { shortage: 1, bought: 0, weatherLoss: 2 };
  for (const weather of ['smoke', 'frost', 'dry', 'rain']) {
    state.weather = weather;
    assert.ok(grainPlea(state, s).includes(march.weather[weather].plea));
    assert.ok(movingAccount(state, s, 'Westlea', 'Chalkford', 1).includes(march.weather[weather].trouble));
  }
});

test('a forecast deducts raided stores from the grain available at the outer bank', () => {
  const state = market();
  state.turn = 2;
  state.seed = 0;
  const reports = [...new Set(march.weatherBySeason[3])].map(weather =>
    getShire(advanceSeason(state, { weather }), 'chalkford').report);
  assert.ok(reports.some(r => r.raided));
  const supply = reports.map(r => r.opening + r.harvest + r.bought - (r.raided ?? 0));
  assert.deepEqual(forecastSeason(state).shires.chalkford.supply, { low: Math.min(...supply), high: Math.max(...supply) });
});

test('smoke and shortage can bring a watch plea without a cut, and both pleas respect cooldowns', () => {
  let state = market();
  state.petitions = [];
  getShire(state, 'westlea').report.shortage = 2;
  getShire(state, 'bellmarket').report.shortage = 1;
  const file = () => march.rules.afterSeason(state, { ...ruleTools(state), roll: () => 0 });
  file();
  assert.deepEqual(state.petitions.map(p => p.kind), ['crossingWatch', 'wallRefugees']);
  for (const p of state.petitions) state = rule(state, p.id, 'decline');
  state.turn++;
  file();
  assert.equal(state.petitions.length, 0);
  state.turn += 4;
  file();
  assert.equal(state.petitions.length, 2);
});
