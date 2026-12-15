import { nextRealm, realmById, REALMS } from './realms/index.js';

// The campaign: the realms a reign passes through, in order. Each realm keeps its own save (its pack's saveKey);
// the campaign record says which realm is current, what the Crown carried into it, and the closing report of each
// realm left behind. Nothing here touches the DOM or the simulation, so the rules can be tested on their own.
// See docs/design/realms.md.

export const CAMPAIGN_KEY = 'crown-and-shire-campaign-v1';
const CAMPAIGN_VERSION = 1;

export const REIGN = {
  seasons: 100,          // 25 years in each realm
  silverCap: 150,        // the most silver carried into the next realm
  legitimacyAnchor: 65,  // a new realm's legitimacy starts halfway between this and the closing figure
  legitimacyShare: 0.5,
  warnBelow: 15,         // the council warns of deposition below this legitimacy
};

// An untended court. When nobody has touched the game since a season began and closing it would cost legitimacy
// (petitions left unheard, a raid, a defection), the calendar stops at the season's end instead, and waits for the
// player. Returns the legitimacy that closing the season would cost, or 0 when the season may close. A player who
// has done anything this season is never held: ignoring a petition on purpose still costs what it costs.
export function unattendedLoss(state, next, attendedTurn) {
  return attendedTurn < state.turn && next.legitimacy < state.legitimacy ? state.legitimacy - next.legitimacy : 0;
}

export function newCampaign() {
  return { version: CAMPAIGN_VERSION, realmId: REALMS[0].pack.id, preview: false, closed: [], carried: null, depositions: [] };
}

export function restoreCampaign(json) {
  if (!json) return newCampaign();
  try {
    const campaign = JSON.parse(json);
    const realm = realmById(campaign?.realmId);
    if (campaign?.version !== CAMPAIGN_VERSION || !realm || !(realm.open || campaign.preview) ||
        !Array.isArray(campaign.closed) || !Array.isArray(campaign.depositions)) return newCampaign();
    return campaign;
  } catch {
    return newCampaign();
  }
}

// How a realm's reign has ended, if it has: deposed when a season closed at no legitimacy (advanceSeason marks it),
// or the full term served. Deposition is checked first, so a reign that collapses in its last season is still lost.
export function reignEnding(state) {
  if (state.deposed != null) return 'deposed';
  if (state.turn >= REIGN.seasons) return 'served';
  return null;
}

// What the realm leaves to the record, and to the next realm. `stats` is gameStats(state) from the simulation.
export function closingReport(state, stats, realmId, ending) {
  const carried = {
    silver: Math.max(0, Math.min(REIGN.silverCap, stats.silver)),
    legitimacy: Math.round(REIGN.legitimacyAnchor + (stats.legitimacy - REIGN.legitimacyAnchor) * REIGN.legitimacyShare),
  };
  return { realmId, ending, turns: state.turn, ...stats, carried };
}

// The term was served. The realm is closed for good and its report kept; the Crown moves on only if the next realm
// is open. Until then the reign carries on where it is (`moved: false`).
export function succeed(campaign, report) {
  const next = nextRealm(campaign.realmId);
  // The last realm has no successor: its reign ends the campaign (`next` is null).
  if (!next || !(next.open || campaign.preview)) return { campaign, moved: false, next };
  return {
    campaign: { ...campaign, realmId: next.pack.id, preview: !next.open, closed: [...campaign.closed, report], carried: report.carried },
    moved: true, next,
  };
}

// Deposed: the realm starts again from its opening, on the same terms the Crown first brought into it. The fall is
// recorded; the campaign does not go back to the first realm.
export function depose(campaign, report) {
  return { ...campaign, depositions: [...campaign.depositions, report] };
}

// The opening terms for the current realm: what was carried into it, or nothing for the first realm.
export const openingTerms = campaign => campaign.carried;
