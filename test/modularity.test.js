import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { defineRealm } from '../src/realms/define.js';
import { realmById } from '../src/realms/index.js';

// Load the engine against a fixture pack, just as each realm preview loads its own pack.
// Node runs this test file in its own process.
const entry = realmById('vale');
const vale = entry.pack;
const border = 'highfell-kingsbridge';
const ferry = {
  details(state, petition, tools) {
    return { title: `Ferry at ${tools.shireInfo(petition.shire).name}`, subject: 'Lake crossing',
      hearing: 'The ferryman leaves.', options: [
        { id: 'hire', name: 'Hire the ferry', text: 'Reserve passage', cost: 5 },
        { id: 'wait', name: 'Wait for ice', text: 'Too early', disabled: true },
      ] };
  },
  resolve(state, petition, option, tools) {
    tools.getShire(state, petition.shire).ferryOrder = option;
    petition.answered = true;
    state.legitimacy += 120;
  },
  expire(state, petition, tools) {
    tools.remember(state, tools.getShire(state, petition.shire), 'ferryLost', 'The ferryman left.');
    state.petitions.push({ ...petition, id: 'follow-up', kind: 'fare', opened: state.turn });
  },
};
const delayedInspection = {
  name: 'Inspect the ferry', icon: 'waves', cost: 5, text: 'Inspect the landing next season.',
  deed: 'sent an inspector to', delayed: true,
  execute(state, shire, tools) {
    tools.remember(state, shire, 'inspection', 'The inspector examined the landing.');
  },
};
entry.pack = defineRealm({ ...vale,
  royalActions: { inspectFerry: delayedInspection },
  weather: { ...vale.weather, squall: { name: 'Lake squall', factor: 0.8,
    plea: 'The lake drowned our crop', trouble: 'lake water covered the fields' } },
  petitions: { ferry, fare: { details: ferry.details, resolve: ferry.resolve } },
  rules: {
    routeCapacity(state, route, tools) {
      if (route.key !== border) return;
      assert.equal(tools.getShire(state, route.from).id, route.from);
      return state.borderCapacity;
    },
    afterHarvest(state) {
      if (state.fileFerry && state.turn === 1) {
        state.petitions.push({ id: 'ferry-1', kind: 'ferry', shire: 'highfell', opened: state.turn, cause: 'The ferry needs a crew.' });
      }
    },
  },
});
const { newRealm, shireRoutes, advanceSeason, rule, petitionDetails, takeRoyalAction } = await import('../src/realm.js');
const { settleTrade } = await import('../src/trade.js');
const { forecastSeason } = await import('../src/observatory.js');
const { grainPlea, movingAccount } = await import('../src/prose.js');
after(() => { entry.pack = vale; });

test('border capacity limits the route list and deliveries, and cannot reopen an embargo', t => {
  const hook = t.mock.method(entry.pack.rules, 'routeCapacity');
  function market() {
    const state = newRealm(0);
    state.weather = 'mild';
    for (const shire of state.shires) {
      shire.grain = Math.ceil(shire.homes * 0.55);
      shire.report = { partners: [], bought: 0, sent: 0 };
    }
    state.shires.find(s => s.id === 'highfell').grain = 0;
    state.shires.find(s => s.id === 'kingsbridge').grain = 150;
    return state;
  }
  const routes = state => shireRoutes(state, 'highfell');
  const lookup = state => routes(state).find(r => r.id === 'kingsbridge').capacity;
  const base = lookup(market());
  assert.ok(base > 0);
  const cases = [
    [undefined, base], [null, base], [NaN, base], [Infinity, base], [-Infinity, base],
    [base + 4.9, base + 4], [-2, 0], [0, 0],
  ];
  for (const [override, expected] of cases) {
    const state = market();
    state.borderCapacity = override;
    assert.equal(lookup(state), expected);
    const untouched = routes(state).find(r => r.id === 'greenholt');
    assert.deepEqual(untouched, routes(market()).find(r => r.id === 'greenholt'));
    state.turn++;
    settleTrade(state);
    const buyer = state.shires.find(s => s.id === 'highfell');
    assert.equal(buyer.report.partners.find(p => p.id === 'kingsbridge')?.grain ?? 0, expected);
  }
  const payload = { from: 'highfell', to: 'kingsbridge', key: border, turn: 1, season: 1, weather: 'mild', capacity: base, paved: false };
  assert.deepEqual(hook.mock.calls.find(c => c.arguments[1].key === border).arguments[1], payload);
  const state = market();
  state.embargoes[border] = 3;
  state.borderCapacity = 20;
  hook.mock.resetCalls();
  assert.equal(lookup(state), 0);
  assert.ok(!hook.mock.calls.some(c => c.arguments[1].key === border));
});

test('a closed border also removes that supplier from the grain forecast', () => {
  const state = newRealm(0);
  const buyer = state.shires.find(s => s.id === 'highfell');
  buyer.grain = 0;
  buyer.homes = vale.shires.find(s => s.id === buyer.id).capacity;
  state.shires.find(s => s.id === 'kingsbridge').grain = 200;
  const suppliers = () => forecastSeason(state).shires.highfell.partners.map(p => p.id);
  assert.ok(suppliers().includes('kingsbridge'));
  state.borderCapacity = 0;
  assert.ok(!suppliers().includes('kingsbridge'));
});

function openFerry() {
  const state = newRealm(0);
  state.fileFerry = true;
  return advanceSeason(state);
}

test('custom hearing validates the chosen option, charges once and resolves on a copy', () => {
  const state = openFerry();
  const petition = state.petitions.find(p => p.id === 'ferry-1');
  assert.equal(petitionDetails(state, petition).title, 'Ferry at Highfell');
  assert.equal(rule(state, petition.id, 'missing'), state);
  assert.equal(rule(state, petition.id, 'wait'), state);
  const poor = { ...state, silver: 4 };
  assert.equal(rule(poor, petition.id, 'hire'), poor);
  const next = rule(state, petition.id, 'hire');
  assert.equal(next.silver, state.silver - 5);
  assert.equal(next.shires.find(s => s.id === petition.shire).ferryOrder, 'hire');
  assert.equal(next.legitimacy, 100);
  assert.ok(!next.petitions.some(p => p.id === petition.id));
  assert.ok(state.petitions.includes(petition));
  assert.equal(petition.answered, undefined);
});

test('custom hearings expire after three seasons, with a handler or the standard unheard cost', () => {
  let state = openFerry();
  state = advanceSeason(advanceSeason(state));
  assert.ok(state.petitions.some(p => p.id === 'ferry-1'));
  const expired = advanceSeason(state);
  assert.ok(!expired.petitions.some(p => p.id === 'ferry-1'));
  assert.ok(expired.petitions.some(p => p.id === 'follow-up'));
  assert.ok(expired.shires.find(s => s.id === 'highfell').record.some(e => e.kind === 'ferryLost'));
  const ordinary = structuredClone(state);
  ordinary.petitions.find(p => p.id === 'ferry-1').kind = 'fare';
  const fallback = advanceSeason(ordinary);
  assert.equal(fallback.summary.authority.hearingCost, expired.summary.authority.hearingCost + 4);
  assert.equal(fallback.legitimacy, expired.legitimacy - 4);
  assert.ok(!fallback.petitions.some(p => p.id === 'ferry-1'));
});

test('realm packs reject malformed hooks, petition registries and weather phrases', () => {
  assert.throws(() => defineRealm({ ...vale, rules: { routeCapacity: 1 } }), /routeCapacity/);
  for (const kind of ['grain', 'toll', 'land', 'appeal', 'compensation', 'granary', 'migration', 'shipment', 'repayment', 'roadClaim']) {
    assert.throws(() => defineRealm({ ...vale, petitions: { [kind]: ferry } }), /built-in/);
  }
  for (const petitions of [null, [], 'ferry', { ferry: null }, { ferry: { resolve() {} } },
    { ferry: { details() {} } }, { ferry: { ...ferry, expire: 1 } }]) {
    assert.throws(() => defineRealm({ ...vale, petitions }), /petitions/);
  }
  for (const field of ['plea', 'trouble']) {
    for (const bad of [2, '', '   ', null]) {
      const weather = { ...vale.weather, mild: { ...vale.weather.mild, [field]: bad } };
      assert.throws(() => defineRealm({ ...vale, weather }), new RegExp(field));
    }
  }
});

test('grain pleas and crop trouble use the realm weather wording only when crops were lost', () => {
  const state = newRealm(0);
  const shire = state.shires[0];
  shire.report = { shortage: 4, bought: 0, weatherLoss: 3 };
  state.weather = 'squall';
  assert.match(grainPlea(state, shire), /The lake drowned our crop/);
  const accounts = () => Array.from({ length: 12 }, (_, turn) =>
    movingAccount({ ...state, turn }, shire, 'Highfell', 'Kingsbridge', 3)).join('\n');
  assert.match(accounts(), /lake water covered the fields/);
  shire.report.weatherLoss = 0;
  assert.doesNotMatch(accounts(), /lake water covered the fields/);
  assert.match(grainPlea(state, shire, { bought: 3 }), /No grain came down the road/);
  state.weather = 'mild';
  shire.report.weatherLoss = 3;
  assert.match(grainPlea(state, shire, { bought: 3 }), /No grain came down the road/);
});

test('custom works require a complete commission and valid sites', () => {
  const work = { name: 'Ford watch', icon: 'shield', description: 'A watch at the ford.',
    cost: 12, duration: 2, upkeep: 0, sites: [vale.seat] };
  const pack = watch => defineRealm({ ...vale, works: { ...vale.works, watch } });
  assert.doesNotThrow(() => pack(work));
  for (const field of Object.keys(work)) {
    const missing = { ...work };
    delete missing[field];
    assert.throws(() => pack(missing), new RegExp(field));
  }
  for (const [field, value] of Object.entries({ cost: 0, duration: NaN, upkeep: -1, sites: 'a ford',
    name: ' ', icon: {}, description: '', shortName: false, art: [] })) {
    assert.throws(() => pack({ ...work, [field]: value }), new RegExp(field));
  }
  assert.throws(() => pack({ ...work, sites: ['absent'] }), /unknown shire/);
});

test('realm laws and orders reject reserved keys, incomplete definitions and invalid amounts', () => {
  const law = { name: 'Store grain', description: 'Keep grain for winter.', chronicle: 'the shires will hold back grain',
    effect: 'Hold +8 grain', art: 'sheaf', silver: '−1 silver' };
  for (const [group, item, builtIn] of [
    ['policies', law, 'roads'], ['royalActions', delayedInspection, 'keeper'],
  ]) {
    const pack = (key, definition) => defineRealm({ ...vale, [group]: { [key]: definition } });
    assert.throws(() => pack(builtIn, item), /built-in/);
    assert.throws(() => defineRealm({ ...vale, [group]: [] }), /map/);
    assert.doesNotThrow(() => pack('local', item));
    for (const field of Object.keys(item).filter(k => k !== 'delayed')) {
      const missing = { ...item };
      delete missing[field];
      assert.throws(() => pack('local', missing), new RegExp(field));
    }
  }
  for (const field of ['taxDelta', 'contentmentDelta', 'reserveExtra']) {
    assert.throws(() => defineRealm({ ...vale, policies: { local: { ...law, [field]: NaN } } }), new RegExp(field));
  }
  assert.throws(() => defineRealm({ ...vale, royalActions: { local: { ...delayedInspection, cost: 0 } } }), /cost/);
});

test('a delayed custom order survives serialization and executes once the next season', () => {
  const start = newRealm(0);
  const ordered = takeRoyalAction(start, 'highfell', 'inspectFerry');
  const records = state => state.shires.find(s => s.id === 'highfell').record;
  assert.equal(ordered.silver, start.silver - 5);
  assert.match(records(ordered).at(-1).detail, /sent an inspector to Highfell/);
  assert.ok(!records(ordered).some(e => e.kind === 'inspection'));
  const received = advanceSeason(JSON.parse(JSON.stringify(ordered)));
  assert.deepEqual(records(advanceSeason(received)).filter(e => e.kind === 'inspection').map(e => e.turn), [1]);
});
