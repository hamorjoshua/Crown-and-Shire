// The realms of the campaign, in the order a reign passes through them, one way only. A realm that is not open can
// be previewed (?realm=<id>) but is never reached by succession: the reign carries on where it is until it opens.
import vale from './vale/index.js';
import north from './north/index.js';
import march from './march/index.js';

export const REALMS = [
  { pack: vale, open: true },
  { pack: north, open: false },
  { pack: march, open: false },
];

export const realmById = id => REALMS.find(({ pack }) => pack.id === id);
export const nextRealm = id => REALMS[REALMS.findIndex(({ pack }) => pack.id === id) + 1] ?? null;
