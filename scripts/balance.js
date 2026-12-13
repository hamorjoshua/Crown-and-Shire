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
        if (petition.kind === 'appeal') {
          state = rule(state, petition.id, 'confirm');
          continue;
        }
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

// Compare both rulings at the same hearing with the same weather and no later interventions.
function finishCharter(opening, petition, choice) {
  let state = rule(opening, petition.id, choice);
  const until = opening.shires.find(({ id }) => id === petition.shire).tollFranchiseUntil;
  let shortage = 0;
  while (state.turn < until) {
    state = advanceSeason(state);
    shortage += state.shires.reduce((sum, shire) => sum + shire.report.shortage, 0);
  }
  return { shortage, silver: state.silver };
}

function compareCharters(seed) {
  let state = newRealm(0);
  if (seed !== undefined) state.seed = seed;
  const row = { charters: 0, fullTerms: 0, appeals: 0, affordable: 0, lessHunger: 0, moreHunger: 0, grainShortfallAvoided: 0, netSilverForgone: 0 };
  while (state.turn < 100) {
    // Compare only appeals whose charter can run to its natural end by season 100.
    for (const petition of state.petitions) {
      if (petition.kind === 'appeal') {
        const holder = state.shires.find(({ id }) => id === petition.shire);
        if (holder.tollFranchiseUntil <= 100) {
          row.appeals++;
          const buyout = petitionDetails(state, petition).options.find(({ id }) => id === 'buyout');
          if (state.silver >= buyout.cost) {
            row.affordable++;
            const buy = finishCharter(state, petition, 'buyout');
            const keep = finishCharter(state, petition, 'confirm');
            const grain = keep.shortage - buy.shortage;
            row.lessHunger += Number(grain > 0);
            row.moreHunger += Number(grain < 0);
            row.grainShortfallAvoided += grain;
            row.netSilverForgone += keep.silver - buy.silver;
          }
        }
        state = rule(state, petition.id, 'confirm');
      } else if (petition.kind === 'toll') {
        state = rule(state, petition.id, 'uphold');
        row.charters++;
        if (state.shires.find(({ id }) => id === petition.shire).tollFranchiseUntil <= 100) row.fullTerms++;
      } else {
        state = rule(state, petition.id, 'decline');
      }
    }
    state = advanceSeason(state);
  }
  return row;
}

const strategies = ['Ignore', 'Decline', 'Relief and arbitration'];
if (process.argv.includes('--reeves')) {
  // The reeve comparison is written for the vale's shires, so it loads only when asked for.
  (await import('./reeve-balance.js')).compareReeves();
} else if (process.argv.includes('--sweep')) {
  const rows = [];
  const charters = [];
  for (let i = 1; i <= 16; i++) {
    const seed = Math.imul(i, 2654435761) >>> 0;
    charters.push({ seed, ...compareCharters(seed) });
    const [ignore, delegate, intervene, adapt] = [...strategies, 'Use available alternatives']
      .map((strategy) => simulate(strategy, seed));
    for (const season of [60, 100]) {
      const result = (run) => run.find((row) => row.season === season);
      rows.push({ seed, season, ignored: result(ignore).legitimacy, delegated: result(delegate).legitimacy,
        helped: result(intervene).legitimacy, adapted: result(adapt).legitimacy, ignoredHomes: result(ignore).homes, helpedHomes: result(intervene).homes });
    }
  }
  console.table(rows);
  console.table(charters);
} else {
  console.table(strategies.flatMap((strategy) => simulate(strategy)));
  console.table([compareCharters()]);
}
