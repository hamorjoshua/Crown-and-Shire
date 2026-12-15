import { CAMPAIGN_KEY, restoreCampaign } from './campaign.js';
import { REALMS, realmById } from './realms/index.js';

// The realm this page runs. It is chosen once, as the page loads, and every module reads it from here: moving to
// another realm saves the campaign and reloads the page. In order:
//   1. CROWN_REALM in the environment (Node: tests and balance scripts), e.g. CROWN_REALM=north npm test
//   2. ?realm=<id> in the address, a preview that opens any realm, closed or not, without touching the campaign
//   3. the campaign record's current realm
//   4. the first realm
// An address naming no realm (a typo, or a realm since renamed) is ignored rather than leaving a blank page.
function chosen() {
  const fromEnv = globalThis.process?.env?.CROWN_REALM;
  if (fromEnv) return { id: fromEnv, source: 'environment' };
  try {
    const fromAddress = new URLSearchParams(globalThis.location?.search ?? '').get('realm');
    if (fromAddress && realmById(fromAddress)) return { id: fromAddress, source: 'address' };
  } catch { /* no address */ }
  try {
    const campaign = restoreCampaign(globalThis.localStorage?.getItem(CAMPAIGN_KEY));
    return { id: campaign.realmId, source: 'campaign' };
  } catch {
    return { id: REALMS[0].pack.id, source: 'default' };
  }
}

const choice = chosen();
const entry = realmById(choice.id);
if (!entry) throw new Error(`Unknown realm ${choice.id}`);

export const REALM = entry.pack;
// True when the realm was opened from the address or environment rather than reached in the campaign. A preview
// never ends its reign into the campaign record.
export const PREVIEW = choice.source === 'environment' || choice.source === 'address';
