import { HIGH_AUTHORITY, LOW_AUTHORITY, REPAIR_AGE, WORN_AGE, WORKS } from './realm.js';

export const REFERENCE = {
  legitimacy: {
    title: 'Legitimacy and its thresholds',
    paragraphs: [
      'The Crown’s standing. Below 40, discontented shires withhold part of their dues.',
      `Below ${LOW_AUTHORITY}, crowded shires settle land claims locally and aggrieved reeves can refuse court orders.`,
      `From ${HIGH_AUTHORITY}, they can petition for town charters. At that standing, feeding all six shires earns 1 legitimacy. Serious shortages, harvest damage where reserves run thin, waiting disputes, failed roads and newly worn works each put that standing at risk. At 90, three shires with less than half a season in reserve also cost a point. The Chronicle records these losses.`,
    ],
  },
  petitions: {
    title: 'Petitions and hearings',
    paragraphs: [
      'Shires petition the Crown when local trade and agreements cannot settle a problem.',
      'Grain and toll-dispute hearings stay open for three live seasons. An explicit local ruling costs 1 legitimacy. If time runs out, a local settlement costs the same, while an unresolved grievance costs 4.',
      'A judgment eases friction for the winner and raises it for the loser next season. Settlement eases friction for both.',
    ],
  },
  works: {
    title: 'Works and wear',
    paragraphs: [
      `Repairs are available at age ${REPAIR_AGE}. Benefits stop at ${WORN_AGE}. Repairs occupy the works slot for two seasons.`,
      `Each shire can sponsor one road. Construction uses its works slot for ${WORKS.road.duration} seasons. Works in service cost 1 silver in local dues each season.`,
      'The Crown can issue one order every three seasons.',
    ],
  },
  land: {
    title: 'Land and commons',
    paragraphs: [
      'Opening plots uses the shire’s remaining commons. Worked expansion plots add to the harvest. Marginal plots yield less, and expansion can claim grain for winter fodder.',
    ],
  },
  trade: {
    title: 'Trade, tolls and friction',
    paragraphs: [
      'Regular trade builds trust and lets a road carry more grain. Tolls and disputes reduce its capacity.',
      'Higher friction reduces how much grain routes can carry.',
    ],
  },
  reeves: {
    title: 'Reeves and the claimant',
    paragraphs: [
      'Three seasons of weak authority can draw aggrieved reeves to a rival claimant.',
      'Each reeve’s record names the grievance they want answered. Restored authority lets them hear the Crown again.',
    ],
  },
  weather: {
    title: 'Weather and forecasts',
    paragraphs: [
      'Forecasts use the same rules as the simulation across plausible weather for the coming season.',
    ],
  },
  away: {
    title: 'Away work',
    paragraphs: [
      'Stewards add silver and grain every five minutes while the game is closed or in the background.',
      'Each block grants 3 silver and 1 grain per shire. Each season allows up to 36 silver and 2 grain per shire, or 6 in a shire with a working granary. Shires also respect their regular storage limits. Each absence counts up to eight hours, and unfinished blocks carry forward. The calendar, petitions, and commissioned works wait until live play resumes.',
    ],
  },
};
