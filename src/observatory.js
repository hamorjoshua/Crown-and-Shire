import { AWAY_BLOCK_MS, advanceSeason, dateLabel, grainCapacity, nextSeasonWeather, number, petitionDetails, rule, shireInfo } from './realm.js';

function spread(values) {
  return { low: Math.min(...values), high: Math.max(...values) };
}

function labelRange({ low, high }) {
  return low === high ? String(low) : `${low}–${high}`;
}

export function forecastSeason(state) {
  const outcomes = [...new Set(nextSeasonWeather(state))].map((weather) => advanceSeason(state, { weather }));

  const shires = Object.fromEntries(state.shires.map((shire, index) => {
    const projected = outcomes.map((outcome) => outcome.shires[index]);
    const reports = projected.map(({ report }) => report);
    const { eaten, demand, shortage: sampleShortage } = reports[0];
    const shortage = spread(reports.map((report) => report.shortage));
    const harvest = spread(reports.map(report => report.harvest));
    const imports = spread(reports.map(report => report.bought));
    // A smaller harvest can be offset by larger imports in the same season.
    const available = spread(reports.map(({ opening, harvest, bought, raided = 0 }) => opening + harvest + bought - raided));
    const need = demand ?? eaten + sampleShortage;
    const possiblePartners = new Map();
    for (const report of reports) {
      for (const partner of report.partners) {
        const previous = possiblePartners.get(partner.id);
        if (!previous || previous.grain < partner.grain) possiblePartners.set(partner.id, partner);
      }
    }
    return [shire.id, {
      opening: shire.grain,
      harvest,
      imports,
      localWeatherRisks: outcomes.flatMap((outcome, i) => reports[i].localWeatherLoss
        ? [{ weather: outcome.weather, loss: reports[i].localWeatherLoss }] : []),
      seedReserve: reports[0].seedReserve,
      drained: Math.max(...reports.map(report => report.drained)),
      dried: spread(reports.map(report => report.dried)),
      tradeDemand: spread(reports.map(report => Math.max(0, -report.tradeBalance))),
      tradeSurplus: spread(reports.map(report => Math.max(0, report.tradeBalance))),
      exports: spread(reports.map((report) => report.sent)),
      // The worst and best totals that can actually happen: a poor harvest draws larger imports.
      supply: available,
      supplyRisk: available.high < need ? 'short' : available.low < need ? 'at-risk' : 'secure',
      spoilage: spread(reports.map((report) => report.loss)),
      closing: spread(reports.map((report) => report.closing)),
      closingCapacity: spread(projected.map(grainCapacity)),
      partners: [...possiblePartners.values()].sort((a, b) => b.grain - a.grain).map(partner => ({
        ...partner,
        imports: spread(reports.map(report => report.partners.find(({ id }) => id === partner.id)?.grain ?? 0)),
      })),
      // What each neighbour could take from this shire's surplus, read from the buyers' own reports.
      exportsTo: Object.fromEntries(state.shires.filter(({ id }) => id !== shire.id).flatMap(({ id }) => {
        const sent = spread(outcomes.map(outcome => outcome.shires.find(other => other.id === id)
          .report.partners.find(partner => partner.id === shire.id)?.grain ?? 0));
        return sent.high ? [[id, sent]] : [];
      })),
      need,
      shortage,
      risk: shortage.low > 0 ? 'short' : shortage.high > 0 ? 'at-risk' : 'secure',
    }];
  }));

  return { turn: state.turn + 1, wetPossible: outcomes.some(({ weather }) => ['rain', 'flood'].includes(weather)), shires };
}

function changedRange(before, after) {
  return before.low !== after.low || before.high !== after.high;
}

function winterShortfall(state, shireId, seasons) {
  let scenarios = [state];
  for (let season = 0; season < seasons; season++) {
    scenarios = scenarios.flatMap((realm) => [...new Set(nextSeasonWeather(realm))]
      .map((weather) => advanceSeason(realm, { weather })));
  }
  return spread(scenarios.map((realm) => realm.shires.find(({ id }) => id === shireId).report.shortage));
}

export function choiceOutlook(state, petition, current = forecastSeason(state)) {
  const { options } = petitionDetails(state, petition);
  const name = shireInfo(petition.shire).name;
  const untilWinter = 3 - (state.turn % 4);
  let baselineWinter;
  const forecasts = {};
  for (const option of options) {
    const ruled = rule(state, petition.id, option.id);
    if (ruled === state) continue;
    const future = forecastSeason(ruled);
    const affected = [...new Set([petition.shire, option.donor, ...Object.keys(current.shires)].filter(Boolean))];
    const atRisk = affected.find((id) => changedRange(current.shires[id].shortage, future.shires[id].shortage));
    if (atRisk) {
      forecasts[option.id] = `Next season’s projected grain shortfall in ${shireInfo(atRisk).name} goes from ${labelRange(current.shires[atRisk].shortage)} to ${labelRange(future.shires[atRisk].shortage)}.`;
      continue;
    }
    const before = current.shires[petition.shire];
    const after = future.shires[petition.shire];
    if (petition.kind === 'grain' && option.id !== 'decline' && untilWinter >= 2 && before.shortage.high === 0) {
      baselineWinter ??= winterShortfall(state, petition.shire, untilWinter);
      const projectedWinter = winterShortfall(ruled, petition.shire, untilWinter);
      if (changedRange(baselineWinter, projectedWinter)) {
        forecasts[option.id] = `In winter, ${name}’s projected grain shortfall changes from ${labelRange(baselineWinter)} to ${labelRange(projectedWinter)}. `
          + 'This assumes no further rulings.';
        continue;
      }
    }
    const change = petition.kind !== 'grain'
      ? [before.exports, after.exports, 'grain shipped to neighbors']
      : [before.closing, after.closing, 'grain left in store'];
    if (changedRange(change[0], change[1])) {
      forecasts[option.id] = `Next season, ${name} is projected to have ${labelRange(change[1])} ${change[2]}, compared with ${labelRange(change[0])} under current conditions.`;
    }
  }
  return forecasts;
}

export function summarizeAbsence(state, { blocks, silver, grain }) {
  const gains = [silver ? `+${number(silver)} silver` : '', grain ? `+${number(grain)} grain` : ''].filter(Boolean);
  return {
    headline: 'While you were away',
    details: [
      gains.length ? `${gains.join(' and ')} from ${number(blocks * AWAY_BLOCK_MS / 60_000)} minutes of away work.` : 'The stewards had reached this season’s storage and collection limits.',
      `You returned in ${dateLabel(state.turn)}. Season timers and petition deadlines stayed put.`,
    ],
  };
}
