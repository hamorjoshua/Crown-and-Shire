import test from 'node:test';
import assert from 'node:assert/strict';
import north, { LAKE_CROSSINGS, PASS, SHORE_CARRIERS, WAYSTATION_BARNS } from '../src/realms/north/index.js';

// node --test isolates each file in a child process. Select its pack before loading the engine.
process.env.CROWN_REALM = 'north';
const { newRealm, advanceSeason, setPolicy, takeRoyalAction, petitionDetails, rule, shireRoutes, commission } = await import('../src/realm.js');
const { getShire, needs, ruleTools, WORKS } = await import('../src/realm-state.js');
const { grievanceKind, matchingAnswer } = await import('../src/allegiance.js');
const { forecastSeason } = await import('../src/observatory.js');
const { grainPlea, movingAccount } = await import('../src/prose.js');
const { settleTrade, describeHarvest } = await import('../src/trade.js');

function capacity(state, [from, to]) {
  return shireRoutes(state, from).find(r => r.id === to).capacity;
}

function market() {
  const state = newRealm(0);
  for (const s of state.shires) {
    s.grain = needs(s) + 4;
    s.toll = 0;
    s.friction = 0;
    s.report = { bought: 0, sent: 0, partners: [] };
  }
  return state;
}

function shipment(state, [buyer, seller]) {
  const trade = structuredClone(state);
  getShire(trade, buyer).grain = 0;
  getShire(trade, seller).grain = 125;
  trade.turn++;
  settleTrade(trade);
  return getShire(trade, buyer).report.partners.find(p => p.id === seller)?.grain ?? 0;
}

test('lake and pass weather limits apply in both directions to badges and shipments', () => {
  for (const pair of LAKE_CROSSINGS) {
    for (const border of [pair, [...pair].reverse()]) {
      const state = market();
      state.weather = 'mild';
      const base = capacity(state, border);
      for (const [weather, badge, loads] of [
        ['mild', base, base], ['thaw', 0, 0], ['blizzard', 0, 0],
        ['snow', base - 2, base - 3 - 2], ['freeze', base + 4, base - 6 + 4],
      ]) {
        state.weather = weather;
        assert.equal(capacity(state, border), badge, weather);
        assert.equal(shipment(state, border), loads, weather);
      }
      state.embargoes[[...pair].sort().join('-')] = state.turn + 1;
      assert.equal(capacity(state, border), 0);
      assert.equal(shipment(state, border), 0);
    }
  }
  const state = market();
  for (const weather of ['snow', 'freeze']) {
    state.weather = weather;
    assert.equal(capacity(state, PASS), 5);
    assert.equal(shipment(state, PASS), Math.max(0, 5 - north.weather[weather].roadPenalty));
  }
});

function winterHearing() {
  const state = market();
  state.turn = 2;
  return advanceSeason(state, { weather: 'blizzard' });
}

test('a blizzard brings the pass warden to court and an escort clears exactly two trading seasons', () => {
  const state = winterHearing();
  const p = state.petitions.find(p => p.kind === 'passEscort');
  assert.ok(p);
  assert.equal(p.shire, 'rimegate');
  assert.equal(petitionDetails(state, p).options.length, 3);
  assert.equal(capacity(state, PASS), 0);
  assert.equal(shipment(state, PASS), 0);
  const paid = rule(state, p.id, 'arbitrate');
  assert.equal(paid.silver, state.silver - 18);
  assert.equal(getShire(paid, 'rimegate').grain, getShire(state, 'rimegate').grain + 8);
  assert.ok(!paid.petitions.some(q => q.id === p.id));
  for (const age of [0, 1, 2]) {
    paid.turn = state.turn + age;
    assert.equal(capacity(paid, PASS), age < 2 ? 6 : 0);
    assert.equal(shipment(paid, PASS), age < 2 ? 6 : 0);
  }
  paid.turn = state.turn;
  paid.embargoes['rimegate-tarnfoot'] = paid.turn + 2;
  assert.equal(capacity(paid, PASS), 0);
  assert.equal(shipment(paid, PASS), 0);
  const grain = rule(state, p.id, 'relief');
  assert.equal(grain.silver, state.silver - 12);
  assert.equal(getShire(grain, 'rimegate').grain, getShire(state, 'rimegate').grain + 14);
  assert.equal(capacity(grain, PASS), 0);
  const refused = rule(state, p.id, 'decline');
  assert.equal(refused.legitimacy, state.legitimacy - 2);
  assert.equal(getShire(refused, 'rimegate').record.at(-1).kind, 'refused');
});

function thawHearing() {
  const state = market();
  state.turn = 7;
  state.petitions = [];
  for (const shire of state.shires) shire.grain = 0;
  getShire(state, 'birchfold').grain = 125;
  return advanceSeason(state, { weather: 'thaw' });
}

test('thaw petitions need a short landing and spare grain, and cannot be refiled immediately', () => {
  const state = thawHearing();
  const p = state.petitions.find(p => p.kind === 'lakePassage');
  assert.equal(p?.shire, 'bellness');
  assert.match(p.cause, /Birchfold/);
  assert.equal(petitionDetails(state, p).remaining, 3);
  const plenty = newRealm(0);
  plenty.turn = 7;
  plenty.petitions = [];
  for (const s of plenty.shires) s.grain = 125;
  assert.ok(!advanceSeason(plenty, { weather: 'thaw' }).petitions.some(p => p.kind === 'lakePassage'));
  for (const s of plenty.shires) s.grain = 0;
  assert.ok(!advanceSeason(plenty, { weather: 'thaw' }).petitions.some(p => p.kind === 'lakePassage'));
  const shore = rule(state, p.id, 'shore');
  assert.equal(shore.silver, state.silver - SHORE_CARRIERS);
  for (const [, id] of LAKE_CROSSINGS) {
    assert.equal(getShire(shore, id).friction, Math.max(0, getShire(state, id).friction - 3));
  }
  assert.equal(capacity(shore, LAKE_CROSSINGS[0]), 0);
  const refused = rule(state, p.id, 'decline');
  assert.equal(refused.legitimacy, state.legitimacy - 2);
  // Another spring with hunger and surplus, only four seasons after filing.
  const repeat = structuredClone(refused);
  repeat.turn += 3;
  getShire(repeat, 'bellness').grain = 0;
  getShire(repeat, 'birchfold').grain = 125;
  assert.ok(!advanceSeason(repeat, { weather: 'thaw' }).petitions.some(q => q.kind === p.kind));
  delete getShire(repeat, 'bellness').cooldowns.lakePassage;
  assert.ok(advanceSeason(repeat, { weather: 'thaw' }).petitions.some(q => q.kind === p.kind));
});

test('skiffs serve one thaw trading season and embargoes bind even the paid crews', () => {
  const state = thawHearing();
  const p = state.petitions.find(q => q.kind === 'lakePassage');
  const paid = rule(state, p.id, 'arbitrate');
  assert.equal(paid.silver, state.silver - 14);
  assert.ok(!paid.petitions.some(q => q.id === p.id));
  for (const pair of LAKE_CROSSINGS) {
    assert.ok(capacity(paid, pair) > 0);
    assert.ok(shipment(paid, pair) > 0);
  }
  const embargo = structuredClone(paid);
  embargo.embargoes['bellness-birchfold'] = paid.turn + 2;
  assert.equal(capacity(embargo, ['bellness', 'birchfold']), 0);
  assert.equal(shipment(embargo, ['bellness', 'birchfold']), 0);
  // No charge is used in open water, snow or deep freeze.
  let next = paid;
  for (const weather of ['mild', 'snow', 'freeze']) next = advanceSeason(next, { weather });
  getShire(next, 'bellness').grain = 0;
  getShire(next, 'birchfold').grain = 125;
  const unfunded = structuredClone(next);
  delete unfunded.thawSkiffs;
  assert.equal(forecastSeason(unfunded).shires.bellness.imports.low, 0);
  assert.ok(forecastSeason(next).shires.bellness.imports.low > 0);
  next = advanceSeason(next, { weather: 'thaw' });
  assert.ok(getShire(next, 'bellness').report.bought > 0);
  assert.equal(capacity(next, ['bellness', 'birchfold']), 0);
});

test('winter forecasts include ice roads and cleared passes and exclude embargoed suppliers', () => {
  let court = winterHearing();
  const p = court.petitions.find(p => p.kind === 'passEscort');
  court = advanceSeason(advanceSeason(court));
  function autumn(state) {
    state = advanceSeason(state);
    for (const s of state.shires) s.grain = needs(s) + 4;
    for (const id of ['rimegate', 'bellness']) getShire(state, id).grain = 0;
    getShire(state, 'tarnfoot').grain = 125;
    return state;
  }
  function imports(state, id) {
    return forecastSeason(state).shires[id].partners.find(p => p.id === 'tarnfoot')?.imports;
  }
  const state = autumn(court);
  assert.equal(imports(state, 'bellness').low, 0);
  assert.ok(imports(state, 'bellness').high > 0);
  assert.equal(imports(state, 'rimegate')?.low ?? 0, 0);
  const paid = autumn(rule(court, p.id, 'arbitrate'));
  assert.equal(imports(paid, 'rimegate').low, 6);
  paid.embargoes = { 'rimegate-tarnfoot': paid.turn + 1, 'bellness-tarnfoot': paid.turn + 1 };
  assert.equal(imports(paid, 'rimegate'), undefined);
  assert.equal(imports(paid, 'bellness'), undefined);
});

for (const [kind, open] of [['lakePassage', thawHearing], ['passEscort', winterHearing]]) {
  test(`${kind} expires with a local record and the four-point unheard cost`, () => {
    let state = open();
    const p = state.petitions.find(p => p.kind === kind);
    for (let i = 0; i < 2; i++) state = advanceSeason(state);
    assert.equal(petitionDetails(state, p).remaining, 1);
    const without = structuredClone(state);
    without.petitions = without.petitions.filter(q => q.id !== p.id);
    state = advanceSeason(state);
    assert.equal(state.legitimacy, advanceSeason(without).legitimacy - 4);
    assert.ok(!state.petitions.some(q => q.id === p.id));
    const expired = getShire(state, p.shire).record.find(e => e.kind === 'refused' && e.hearing === p.id);
    assert.equal(grievanceKind(expired), 'road');
  });
}

test('northern crop losses supply the testimony and the migration account', () => {
  const state = newRealm(0);
  const shire = getShire(state, 'rimegate');
  shire.report = { shortage: 1, bought: 0, weatherLoss: 2 };
  for (const weather of ['thaw', 'snow', 'freeze', 'blizzard']) {
    state.weather = weather;
    assert.ok(grainPlea(state, shire).includes(north.weather[weather].plea));
    assert.ok(movingAccount(state, shire, 'Rimegate', 'Tarnfoot', 1).includes(north.weather[weather].trouble));
  }
});

for (const [kind, open] of [['passEscort', winterHearing], ['lakePassage', thawHearing]]) {
  test(`a refused ${kind} is a road grievance and a later passage grant answers it`, () => {
    const state = open();
    const p = state.petitions.find(p => p.kind === kind);
    const refused = rule(state, p.id, 'decline');
    const shire = getShire(refused, p.shire);
    const since = shire.record.length - 1;
    const cause = shire.record[since];
    assert.equal(grievanceKind(cause), 'road');
    assert.equal(grievanceKind({ kind: 'refused', request: 'grain' }), 'hunger');

    refused.petitions.push({ ...p, id: 'renewed' });
    for (const choice of petitionDetails(refused, p).options.filter(o => o.id !== 'decline')) {
      const ruled = rule(refused, 'renewed', choice.id);
      const applicant = getShire(ruled, p.shire);
      const answer = matchingAnswer(applicant, cause, since);
      const securesRoute = choice.id === 'arbitrate' || (choice.id === 'shore' && p.shire !== 'bellness');
      assert.equal(answer, securesRoute ? applicant.record.at(-1) : undefined);
    }
  });
}

test('Alderwater disables drainage, and either end can shelter the pass', () => {
  const state = market();
  for (const shire of state.shires) assert.equal(commission(state, shire.id, 'drainage'), state);
  for (const site of PASS) {
    const paid = commission(state, site, 'waystation');
    assert.equal(paid.silver, state.silver - 24);
    const built = advanceSeason(advanceSeason(paid));
    const gate = getShire(built, 'rimegate');
    for (const s of built.shires) s.grain = needs(s) + 4;
    built.weather = 'blizzard';
    assert.equal(capacity(built, PASS), 3);
    assert.equal(shipment(built, PASS), 3);
    built.passEscortUntil = built.turn + 1;
    assert.equal(shipment(built, PASS), 6);
    delete built.passEscortUntil;
    for (const [weather, loss] of [['snow', 3], ['freeze', 5]]) {
      built.weather = weather;
      assert.equal(describeHarvest(built, gate).localWeatherLoss, site === gate.id ? loss - 2 : loss);
      const sheltered = capacity(built, PASS);
      getShire(built, site).worn = ['waystation'];
      assert.equal(capacity(built, PASS), sheltered - 2);
      assert.equal(describeHarvest(built, gate).localWeatherLoss, loss);
      getShire(built, site).worn = [];
    }
    built.embargoes['rimegate-tarnfoot'] = built.turn + 1;
    assert.equal(shipment(built, PASS), 0);
  }
});

test('a thaw boathouse serves its own crossings and hired skiffs retain full capacity', () => {
  const state = market();
  state.weather = 'thaw';
  for (const pair of LAKE_CROSSINGS) {
    const [seat, shore] = pair;
    getShire(state, shore).built = ['boathouse'];
    for (const border of [pair, [...pair].reverse()]) {
      assert.equal(capacity(state, border), 4);
      assert.equal(shipment(state, border), 4);
    }
    const other = LAKE_CROSSINGS.find(([, id]) => id !== shore);
    assert.equal(capacity(state, other), 0);
    getShire(state, shore).toll = 2;
    assert.equal(shipment(state, pair), 2);
    getShire(state, shore).toll = 0;
    state.thawSkiffs = true;
    assert.equal(shipment(state, pair), 6);
    state.embargoes[[seat, shore].sort().join('-')] = 1;
    assert.equal(shipment(state, pair), 0);
    state.embargoes = {};
    state.thawSkiffs = false;
    getShire(state, shore).worn = ['boathouse'];
    assert.equal(shipment(state, pair), 0);
  }
  getShire(state, 'bellness').built = ['boathouse'];
  for (const pair of LAKE_CROSSINGS) assert.equal(shipment(state, pair), 4);
});

test('winter reserves take effect next season, leave eight more grain and cost one silver per shire', () => {
  const state = market();
  for (const s of state.shires) s.grain = 80;
  const chosen = setPolicy(state, 'winterReserve');
  assert.equal(chosen.policy, 'customary');
  assert.match(chosen.chronicle[0].detail, /hold back grain for winter/);
  const ordinary = advanceSeason(state, { weather: 'mild' });
  const winter = advanceSeason(chosen, { weather: 'mild' });
  assert.equal(winter.policy, 'winterReserve');
  for (const s of winter.shires) {
    const report = getShire(ordinary, s.id).report;
    assert.equal(s.report.silver, report.silver - 1);
    assert.equal(s.report.tradeBalance, report.tradeBalance - 8);
  }
  // A cart of eight is available above Tarnfoot's usual reserve, with no other suppliers.
  for (const policy of ['customary', 'winterReserve']) {
    const m = market();
    m.weather = 'mild';
    m.policy = policy;
    const seller = getShire(m, 'tarnfoot');
    seller.grain = Math.ceil(needs(seller) * 1.38) + 8;
    getShire(m, 'rimegate').grain = 0;
    settleTrade(m);
    assert.equal(seller.report.sent, policy === 'customary' ? 8 : 0);
  }
});

test('ice crews clear the pass for two seasons or one landing through its next thaw', () => {
  const original = market();
  for (const id of PASS) {
    const paid = takeRoyalAction(original, id, 'breakIce');
    assert.equal(paid.silver, original.silver - 12);
    assert.equal(getShire(paid, id).record.at(-1).action, 'breakIce');
    assert.equal(takeRoyalAction(paid, 'bellness', 'breakIce'), paid);
    paid.weather = 'blizzard';
    for (const turn of [0, 1, 2]) {
      paid.turn = turn;
      assert.equal(shipment(paid, PASS), turn < 2 ? 6 : 0);
    }
  }
  const border = LAKE_CROSSINGS.find(pair => pair.includes('birchfold'));
  let paid = takeRoyalAction(original, 'birchfold', 'breakIce');
  paid = advanceSeason(paid, { weather: 'mild' });
  paid.weather = 'thaw';
  assert.equal(capacity(paid, border), 8);
  assert.equal(capacity(paid, LAKE_CROSSINGS[0]), 0);
  paid.embargoes[[...border].sort().join('-')] = paid.turn + 1;
  assert.equal(shipment(paid, border), 0);
  paid.embargoes = {};
  assert.ok(shipment(paid, border) > 0);
  paid = advanceSeason(advanceSeason(advanceSeason(paid), { weather: 'freeze' }), { weather: 'thaw' });
  assert.equal(paid.weather, 'thaw');
  assert.equal(capacity(paid, border), 0);
  const seat = takeRoyalAction(original, 'bellness', 'breakIce');
  seat.weather = 'thaw';
  for (const pair of LAKE_CROSSINGS) assert.ok(capacity(seat, pair) > 0);
});

test('scarce grain makes relief dear and earns little standing', () => {
  const state = newRealm(0);
  state.petitions = [{ id: 'sillwick-grain-0', shire: 'sillwick', kind: 'grain', opened: 0, cause: 'We need bread.' }];
  const option = petitionDetails(state, state.petitions[0]).options.find(o => o.id === 'relief');
  assert.equal(option.cost, north.reliefCost);
  assert.match(option.text, new RegExp(`\\+${north.reliefLegitimacy} legitimacy`));
  const relieved = rule(state, 'sillwick-grain-0', 'relief');
  assert.equal(relieved.silver, state.silver - north.reliefCost);
  assert.equal(relieved.legitimacy, state.legitimacy + north.reliefLegitimacy);
});

test('a waystation keeps the crews working through a blizzard and its Rimegate barns add grain outside winter', () => {
  assert.equal(WORKS.waystation.upkeep, 0);
  const pleas = (site, { weather, turn, shortage }) => {
    const state = market();
    state.turn = turn;
    state.weather = weather;
    if (site) getShire(state, site).built.push('waystation');
    for (const s of state.shires) s.report = { ...s.report, shortage: 0, harvest: 0 };
    getShire(state, 'rimegate').report.shortage = shortage;
    north.rules.afterSeason(state, { ...ruleTools(state), roll: () => 0 });
    return state.petitions.filter(p => p.kind === 'passEscort');
  };
  // A blizzard brings Rimegate to court only while no waystation shelters the pass.
  assert.equal(pleas(null, { weather: 'blizzard', turn: 6, shortage: 0 }).length, 1);
  for (const site of PASS) assert.equal(pleas(site, { weather: 'blizzard', turn: 6, shortage: 0 }).length, 0);
  // A winter shortage still does.
  const [winter] = pleas('rimegate', { weather: 'blizzard', turn: 7, shortage: 5 });
  assert.match(winter.cause, /5 grain short/);

  for (const [site, turn, added] of [['rimegate', 5, WAYSTATION_BARNS], ['rimegate', 7, 0], ['tarnfoot', 5, 0]]) {
    const state = market();
    state.turn = turn;
    getShire(state, site).built.push('waystation');
    for (const s of state.shires) s.report = { ...s.report, harvest: 10 };
    const before = getShire(state, 'rimegate').grain;
    north.rules.afterHarvest(state, ruleTools(state));
    assert.equal(getShire(state, 'rimegate').grain, before + added);
    assert.equal(getShire(state, 'rimegate').report.harvest, 10 + added);
  }
});
