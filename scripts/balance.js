import { advanceSeason, gameStats, newRealm, petitionDetails, rule } from '../src/realm.js';

function simulate(strategy) {
  let state = newRealm(0);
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
        state = rule(state, petition.id, choice);
      }
    }
    state = advanceSeason(state);
  }
}

console.table(['Ignore', 'Decline', 'Relief and arbitration'].flatMap(simulate));
