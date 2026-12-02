import { AWAY_BLOCK_MS, advanceSeason, dateLabel, nextSeasonWeather, number, petitionDetails, rule, shireInfo } from './realm.js';

function spread(values) {
  return { low: Math.min(...values), high: Math.max(...values) };
}

function labelRange({ low, high }) {
  return low === high ? String(low) : `${low}–${high}`;
}

const plausibleWeather = (state) => [...new Set(nextSeasonWeather(state))];

export function forecastSeason(state) {
  const outcomes = plausibleWeather(state).map((weather) => advanceSeason(state, { weather }));

  const shires = Object.fromEntries(state.shires.map((shire, index) => {
    const reports = outcomes.map((outcome) => outcome.shires[index].report);
    const { eaten, demand, shortage: sampleShortage } = reports[0];
    const shortage = spread(reports.map((report) => report.shortage));
    const possiblePartners = new Map();
    for (const report of reports) {
      for (const partner of report.partners) {
        const previous = possiblePartners.get(partner.id);
        if (!previous || previous.grain < partner.grain) possiblePartners.set(partner.id, partner);
      }
    }
    return [shire.id, {
      opening: shire.grain,
      harvest: spread(reports.map((report) => report.harvest)),
      imports: spread(reports.map((report) => report.bought)),
      exports: spread(reports.map((report) => report.sent)),
      closing: spread(reports.map((report) => report.closing)),
      partners: [...possiblePartners.values()].sort((a, b) => b.grain - a.grain),
      need: demand ?? eaten + sampleShortage,
      shortage,
      risk: shortage.low > 0 ? 'short' : shortage.high > 0 ? 'at-risk' : 'secure',
    }];
  }));

  return { turn: state.turn + 1, shires };
}

export function forecastCharterAppeal(state, petition) {
  if (petition.kind !== 'appeal') return null;
  const buyout = rule(state, petition.id, 'buyout');
  if (buyout === state) return null;
  const confirm = rule(state, petition.id, 'confirm');
  const shortfall = (realm, weather) => advanceSeason(realm, { weather }).shires
    .reduce((total, shire) => total + shire.report.shortage, 0);
  const scenarios = plausibleWeather(state).map((weather) => ({
    confirm: shortfall(confirm, weather), buyout: shortfall(buyout, weather),
  }));
  const avoided = scenarios.map(({ confirm, buyout }) => confirm - buyout);
  const reductions = avoided.filter((amount) => amount > 0);
  const increases = avoided.filter((amount) => amount < 0).map(Math.abs);
  const lower = reductions.length;
  const higher = increases.length;
  return {
    turn: state.turn + 1,
    confirm: spread(scenarios.map((scenario) => scenario.confirm)),
    buyout: spread(scenarios.map((scenario) => scenario.buyout)),
    lowerBy: lower ? spread(reductions) : null,
    higherBy: higher ? spread(increases) : null,
    lower, higher, same: scenarios.length - lower - higher,
    favorsBuyout: lower > 0 && higher === 0,
  };
}

function changedRange(before, after) {
  return before.low !== after.low || before.high !== after.high;
}

function winterShortfall(state, shireId, seasons) {
  let scenarios = [state];
  for (let season = 0; season < seasons; season++) {
    scenarios = scenarios.flatMap((realm) => plausibleWeather(realm)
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
