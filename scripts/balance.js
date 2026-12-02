import { advanceSeason, gameStats, newRealm, petitionDetails, rule } from '../src/realm.js';
import { forecastCharterAppeal } from '../src/observatory.js';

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
  const forecast = { buyouts: 0, lessHunger: 0, moreHunger: 0, grainShortfallAvoided: 0, netSilverForgone: 0 };
  while (state.turn < 100) {
    // Compare only appeals whose charter can run to its natural end by season 100.
    for (const petition of state.petitions) {
      if (petition.kind === 'appeal') {
        if (!state.petitions.some(({ id }) => id === petition.id)) continue;
        const holder = state.shires.find(({ id }) => id === petition.shire);
        if (holder.tollFranchiseUntil <= 100) {
          row.appeals++;
          const outlook = forecastCharterAppeal(state, petition);
          if (outlook) {
            row.affordable++;
            const buy = finishCharter(state, petition, 'buyout');
            const keep = finishCharter(state, petition, 'confirm');
            const grain = keep.shortage - buy.shortage;
            const silver = keep.silver - buy.silver;
            row.lessHunger += Number(grain > 0);
            row.moreHunger += Number(grain < 0);
            row.grainShortfallAvoided += grain;
            row.netSilverForgone += silver;
            if (outlook.favorsBuyout) {
              forecast.buyouts++;
              forecast.lessHunger += Number(grain > 0);
              forecast.moreHunger += Number(grain < 0);
              forecast.grainShortfallAvoided += grain;
              forecast.netSilverForgone += silver;
            }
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
  return { ...row, forecast };
}

function printCharters(comparisons) {
  const baseline = comparisons.map(({ forecast, ...row }) => row);
  const sum = (rows, property) => rows.reduce((total, row) => total + row[property], 0);
  const hearings = sum(baseline, 'appeals');
  function summarize(strategy, rows, buyoutKey = 'buyouts') {
    const lessHunger = sum(rows, 'lessHunger');
    const moreHunger = sum(rows, 'moreHunger');
    return {
      strategy, buyouts: sum(rows, buyoutKey), lessHunger, moreHunger, sameHunger: hearings - lessHunger - moreHunger,
      grainShortfallAvoided: sum(rows, 'grainShortfallAvoided'), netSilverForgone: sum(rows, 'netSilverForgone'),
    };
  }
  console.table(baseline);
  console.table([
    summarize('Confirm every term', []),
    summarize('Buy out when affordable', baseline, 'affordable'),
    summarize('Buy out on a favorable forecast', comparisons.map(({ forecast }) => forecast)),
  ]);
}

const strategies = ['Ignore', 'Decline', 'Relief and arbitration'];
if (process.argv.includes('--sweep')) {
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
  printCharters(charters);
} else {
  console.table(strategies.flatMap((strategy) => simulate(strategy)));
  printCharters([compareCharters()]);
}
