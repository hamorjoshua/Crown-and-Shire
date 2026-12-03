// Compare investments under the same court policy and budget over 80 live seasons.
import {
  advanceSeason,
  benchDocket,
  commission,
  goodCommons,
  newRealm,
  petitionDetails,
  repair,
  rule,
  shireInfo,
  shireRoutes,
  workAge,
  WORKS,
  REPAIR_AGE,
} from '../src/realm.js';

function preferencesFor(petition, policy) {
  if (policy === 'careless' && petition.other) return [];
  if (policy === 'local' && (petition.other || petition.kind === 'toll')) return ['respondent', 'uphold'];
  if (policy === 'requisition' && petition.kind === 'grain') return ['requisition', 'relief', 'decline'];
  if (policy === 'requisition' && petition.kind === 'compensation') return ['decline'];
  if (petition.other) return ['settle', 'respondent'];
  return ['allot', 'relief', 'arbitrate', 'buyout', 'grant', 'confirm', 'requisition', 'uphold', 'decline'];
}

function hearPetitions(state, policy) {
  for (const petition of [...state.petitions]) {
    if (!state.petitions.some((p) => p.id === petition.id)) continue;
    const options = petitionDetails(state, petition).options;
    const preferences = preferencesFor(petition, policy);
    const answer = preferences.find((id) =>
      options.some((o) => o.id === id && !o.disabled && (o.cost ?? 0) <= state.silver),
    );
    if (answer) state = rule(state, petition.id, answer);
  }
  return state;
}

function investment(state, shire) {
  const { id, report } = shire;
  if (
    id === 'thornabbey' &&
    !shire.built.includes('fair') &&
    report?.sent >= 8 &&
    shireRoutes(state, id).some((r) => r.trust >= 3)
  )
    return ['fair'];
  if (
    id === 'kingsbridge' &&
    !shire.built.includes('court') &&
    benchDocket(state) >= 2
  )
    return ['court'];
  if (
    id === 'greenholt' &&
    !shire.built.includes('timber') &&
    state.shires.some(
      (s) => shireInfo(id).neighbors.includes(s.id) && s.built.some((kind) => workAge(s, kind, state.turn) >= 20),
    )
  )
    return ['timber'];
  if (
    id === 'highfell' &&
    !shire.built.includes('terraces') &&
    report?.workedPlots > 0 &&
    goodCommons(shire) === 0
  )
    return ['terraces'];
  if (
    ['reedmere', 'barleywick'].includes(id) &&
    !shire.built.includes('kiln') &&
    shire.grain > 50 &&
    state.lastRot
  ) {
    return [shire.built.includes('granary') ? 'kiln' : 'granary'];
  }
  if (id === 'reedmere' && report?.weatherLoss >= 7 && !shire.built.includes('drainage')) return ['drainage'];
  if (report && report.bought + report.sent >= 10 && !shire.built.includes('market')) return ['market'];
  if (report?.shortage && report.bought) {
    const bottleneck = shireRoutes(state, id).find((r) =>
      report.partners.some((p) => p.id === r.id && p.grain >= r.capacity),
    );
    if (bottleneck) return ['road', bottleneck.id];
  }
}

const local = (s, id) => s.shires.find((x) => x.id === id);
const firstSeed = Number(process.env.FIRST_SEED ?? 1);
const seeds = Array.from({ length: 20 }, (_, i) => Math.imul(i + firstSeed, 2654435761) >>> 0);
const metrics = (s) => [s.legitimacy, s.shires.reduce((n, x) => n + x.homes, 0), s.silver];

// Matched opening ledgers, with identical subsequent weather, court policy
// and repair costs. An inherited asset is present in BOTH arms of a pair.
const cases = {
  terraces: ['highfell', 'highfell'],
  kiln: ['reedmere', 'reedmere'],
  timber: ['greenholt', 'greenholt'],
  court: ['kingsbridge', 'kingsbridge'],
  fair: ['thornabbey', 'thornabbey'],
  market: ['kingsbridge', 'greenholt'],
  drainage: ['reedmere', 'greenholt'],
  granary: ['barleywick', 'reedmere'],
  road: ['barleywick', 'highfell'],
};

function opening(seed, kind, fit) {
  const s = newRealm(0, seed);
  const id = cases[kind][fit ? 0 : 1];
  const host = local(s, id);
  if (kind === 'terraces' && fit) Object.assign(host, { extraPlots: 24, fertilePlots: 6, homes: 94 });
  if (kind === 'kiln') {
    host.built.push('granary');
    Object.assign(host, { homes: 90, extraPlots: 16, fertilePlots: 10 });
  }
  if (kind === 'road' && fit) {
    Object.assign(host, { extraPlots: 24, homes: 110, fertilePlots: 20 });
    Object.assign(local(s, 'reedmere'), { homes: 96, extraPlots: 18, fertilePlots: 6, grain: 3 });
  }
  if (kind === 'timber') {
    // An inherited estate needs a dated service history, including the same
    // opening docket and season of year in the control without older works.
    s.turn = 24;
    for (const p of s.petitions) p.opened = s.turn;
  }
  if (kind === 'timber' && fit) {
    for (const site of ['highfell', 'kingsbridge', 'thornabbey']) {
      const neighbor = local(s, site);
      neighbor.built.push('granary', 'market');
      neighbor.serviced = { granary: s.turn - 21, market: s.turn - 18 };
    }
  }
  if (kind === 'fair') {
    if (fit) Object.assign(host, { grain: 120, homes: 65, extraPlots: 27, fertilePlots: 22 });
    else Object.assign(host, { grain: 0, homes: 130, extraPlots: 33, fertilePlots: 9, contentment: 40 });
  }
  if (kind === 'granary' && fit) Object.assign(host, { grain: 125, extraPlots: 32, fertilePlots: 26, homes: 120 });
  return {
    s,
    id,
    policy: kind === 'court' ? (fit ? 'requisition' : 'local') : undefined,
    climate: kind === 'kiln' ? (fit ? 'wet' : 'dry') : undefined,
    to: kind === 'road' ? (fit ? 'reedmere' : 'greenholt') : undefined,
  };
}

function repairs(state) {
  for (const s of state.shires) {
    for (const kind of s.built) {
      if (workAge(s, kind, state.turn) >= REPAIR_AGE) state = repair(state, s.id, kind);
    }
  }
  return state;
}

function finish(state, policy, climate, end = state.turn + 80) {
  while (state.turn < end) {
    const season = (state.turn + 1) % 4;
    const weather =
      climate === 'wet' && season === 0 ? 'flood' : climate === 'dry' && season < 3 ? 'mild' : undefined;
    state = advanceSeason(repairs(hearPetitions(state, policy)), { weather });
  }
  return metrics(state);
}

function average(rows) {
  return rows[0].map((_, i) => rows.reduce((total, r) => total + r[i], 0) / rows.length);
}
const format = (row) => row.map((n) => n.toFixed(1)).join(' / ');
const dominates = (a, b) => a.every((n, i) => n >= b[i]) && a.some((n, i) => n > b[i]);
console.log('80 seasons, 20 matched seeds. Columns are legitimacy / households / silver.');
const results = [];
const misses = [];
for (const kind of Object.keys(cases).filter((k) => !process.argv[2] || process.argv.slice(2).includes(k))) {
  for (const fit of [true, false]) {
    const builds = [],
      skips = [];
    for (const seed of seeds) {
      const { s, id, policy, climate, to } = opening(seed, kind, fit);
      const build = commission(s, id, kind, to);
      if (build === s) throw new Error('Commission failed: ' + kind);
      builds.push(finish(build, policy, climate));
      skips.push(finish(s, policy, climate));
    }
    const build = average(builds),
      skip = average(skips);
    if (!(fit ? dominates(build, skip) : dominates(skip, build))) misses.push(kind + (fit ? ' fit' : ' poor'));
    results.push({
      kind,
      scenario: fit ? 'fit' : 'poor',
      seedWins: builds.filter((v, i) => dominates(v, skips[i])).length,
      build: format(build),
      skip: format(skip),
      delta: format(build.map((v, i) => v - skip[i])),
    });
  }
}

console.table(results);

// Revisit the original season-eight test as a cross-check on unprepared
// starts. Count actual affordable commissions; never top up the treasury or
// silently count a refused build as a loss. A kiln still needs a granary.
function seasonEight() {
  const openings = seeds.map((seed) => {
    let s = newRealm(0, seed);
    while (s.turn < 8) s = advanceSeason(repairs(hearPetitions(s)));
    return { s, skip: finish(s, undefined, undefined, 80) };
  });
  return Object.entries(cases).map(([kind, [id]]) => {
    const differences = [];
    for (const { s, skip } of openings) {
      const build = commission(s, id, kind, kind === 'road' ? 'reedmere' : undefined);
      if (build === s) continue;
      const result = finish(build, undefined, undefined, 80);
      differences.push(result.map((n, i) => n - skip[i]));
    }
    return { kind, eligible: differences.length, delta: differences.length ? format(average(differences)) : '—' };
  });
}

// Same three commissions and sites, in all six orders, in ordinary new games.
// Start at seasons 0, 8 and 16, waiting for funds or a free slot if necessary.
const projects = { market: 'kingsbridge', drainage: 'reedmere', court: 'kingsbridge' };
function portfolio(seed, order, policy) {
  let s = newRealm(0, seed),
    started = 0,
    seasonsAtCap = 0;
  while (s.turn < 80) {
    if (order) {
      const kind = order[started];
      if (kind && s.turn >= 8 * started) {
        const next = commission(s, projects[kind], kind);
        if (next !== s) started++;
        s = next;
      }
    } else {
      for (const shire of s.shires) {
        if (shire.project) continue;
        const next = investment(s, shire);
        if (next && s.silver >= WORKS[next[0]].cost + 18) s = commission(s, shire.id, ...next);
      }
    }
    const ruled = hearPetitions(s, policy);
    s = advanceSeason(policy === 'careless' ? ruled : repairs(ruled));
    if (s.legitimacy === 100) seasonsAtCap++;
  }
  return {
    values: metrics(s),
    seasonsAtCap,
    started,
    court: local(s, 'kingsbridge').built.includes('court'),
    benchUsed: s.lastBenchSession != null,
  };
}

if (!process.argv[2]) {
  console.log('Unprepared season-eight commissions, measured at season 80');
  console.table(seasonEight());
  const orders = [];
  for (const a of Object.keys(projects))
    for (const b of Object.keys(projects)) {
      if (a !== b) orders.push([a, b, Object.keys(projects).find((k) => k !== a && k !== b)]);
    }
  const runs = orders.map((order) => seeds.map((seed) => portfolio(seed, order)));
  const rankings = runs.map((row, i) => ({
    order: orders[i].join(' → '),
    finished: row.filter((r) => r.started === 3).length,
    frontier: row.filter((r, j) => !runs.some((other) => dominates(other[j].values, r.values))).length,
    mean: format(average(row.map((r) => r.values))),
    atCap: row.filter(r => r.values[0] === 100).length,
    capSeasons: (row.reduce((n, r) => n + r.seasonsAtCap, 0) / row.length).toFixed(1),
  }));
  console.table(rankings);
  const spreads = seeds.map((_, i) => {
    const outcomes = runs.map(row => row[i].values[0]);
    return Math.max(...outcomes) - Math.min(...outcomes);
  }).sort((a, b) => a - b);
  console.log('Median same-seed legitimacy gap between orders:', (spreads[9] + spreads[10]) / 2);
  if (rankings.some((row) => row.frontier === seeds.length)) misses.push('one order on every seed frontier');
  const careless = seeds.map((seed) => portfolio(seed, orders[0], 'careless'));
  console.log('Same market → drainage → court, leave joint hearings unanswered and skip repairs:', format(average(careless.map(r => r.values))));
  const adaptive = seeds.map((seed) => portfolio(seed));
  const courts = adaptive.filter((r) => r.court).length;
  console.log(
    'Adaptive policy:',
    format(average(adaptive.map((r) => r.values))),
    'courthouses:',
    courts,
    'of',
    seeds.length,
  );
  const sessions = adaptive.filter((r) => r.benchUsed).length;
  console.log('Seeds with an actual joint settlement at the bench:', sessions);
  if (!sessions) misses.push('adaptive policy never used the bench');
}
if (misses.length) throw new Error('Balance targets missed: ' + misses.join(', '));
