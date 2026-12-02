import { advanceSeason, gameStats, newRealm, petitionDetails, rule } from '../src/realm.js';

function simulate(strategy, seed) {
  let state = newRealm(0);
  if (seed !== undefined) state.seed = seed;
  const seen = new Set();
  const situations = new Set();
  const samples = [];
  for (;;) {
    for (const petition of state.petitions) {
      seen.add(petition.id);
      const options = petitionDetails(state, petition).options.map(({ id }) => id);
      situations.add([petition.kind, ...options].join('/'));
    }
    if (state.turn % 20 === 0) {
      const { legitimacy, silver, homes } = gameStats(state);
      samples.push({ strategy, season: state.turn, legitimacy, silver, homes, petitions: seen.size, situations: situations.size });
    }
    if (state.turn === 100) return samples;
    if (strategy !== 'Ignore') {
      for (const petition of state.petitions) {
        const intervention = petition.kind === 'grain' ? 'relief' : 'arbitrate';
        const choice = strategy === 'Decline' ? 'decline' : intervention;
        let next = rule(state, petition.id, choice);
        if (next === state && strategy === 'Use available alternatives') {
          next = rule(state, petition.id, petition.kind === 'grain' ? 'requisition' : 'uphold');
          if (next === state) next = rule(state, petition.id, 'decline');
        }
        state = next;
      }
    }
    state = advanceSeason(state);
  }
}

const strategies = ['Ignore', 'Decline', 'Relief and arbitration'];
if (process.argv.includes('--sweep')) {
  const rows = [];
  for (let i = 1; i <= 16; i++) {
    const seed = Math.imul(i, 2654435761) >>> 0;
    const [ignore, delegate, intervene, adapt] = [...strategies, 'Use available alternatives']
      .map((strategy) => simulate(strategy, seed));
    for (const season of [60, 100]) {
      const result = (run) => run.find((row) => row.season === season);
      rows.push({ seed, season, ignored: result(ignore).legitimacy, delegated: result(delegate).legitimacy,
        helped: result(intervene).legitimacy, adapted: result(adapt).legitimacy, ignoredHomes: result(ignore).homes, helpedHomes: result(intervene).homes });
    }
  }
  console.table(rows);
} else {
  console.table(strategies.flatMap((strategy) => simulate(strategy)));
}
