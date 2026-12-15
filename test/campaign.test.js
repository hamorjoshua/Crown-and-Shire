import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { closingReport, depose, newCampaign, REIGN, reignEnding, restoreCampaign, succeed, unattendedLoss } from '../src/campaign.js';
import { advanceSeason, gameStats, newRealm } from '../src/realm.js';
import { defineRealm } from '../src/realms/define.js';
import { REALMS } from '../src/realms/index.js';
import vale from '../src/realms/vale/index.js';

test('a reign ends after 25 years, or when a season closes with no legitimacy', () => {
  let state = newRealm(0);
  assert.equal(reignEnding(state), null);
  assert.equal(reignEnding({ ...state, turn: REIGN.seasons }), 'served');
  // Legitimacy at zero between seasons is a warning, not yet a fall: the season's close decides.
  assert.equal(reignEnding({ ...state, legitimacy: 0 }), null);
  // Left untended, the vale's petitions go unheard until a season closes at zero.
  while (state.legitimacy > 0 && state.turn < REIGN.seasons) state = advanceSeason(state);
  assert.equal(state.legitimacy, 0);
  assert.equal(state.deposed, state.turn);
  assert.equal(reignEnding({ ...state, turn: REIGN.seasons }), 'deposed');
});

test('the next realm opens with capped silver and legitimacy pulled halfway to the anchor', () => {
  const report = closingReport({ turn: 100 }, { silver: 400, legitimacy: 95, grain: 0, homes: 0 }, 'vale', 'served');
  assert.deepEqual(report.carried, { silver: REIGN.silverCap, legitimacy: 80 });
  const poor = closingReport({ turn: 100 }, { silver: 12, legitimacy: 5, grain: 0, homes: 0 }, 'vale', 'served');
  assert.deepEqual(poor.carried, { silver: 12, legitimacy: 35 });
  const realm = newRealm(0, 1, poor.carried);
  assert.equal(realm.silver, 12);
  assert.equal(realm.legitimacy, 35);
  assert.equal(realm.realm, 'vale');
});

test('succession moves on only into an open realm, and deposition stays put', () => {
  const report = closingReport({ turn: 100 }, gameStats(newRealm(0)), 'vale', 'served');
  const campaign = newCampaign();
  const closedNext = succeed(campaign, report);
  assert.equal(closedNext.moved, REALMS[1].open);
  if (!REALMS[1].open) assert.equal(closedNext.campaign, campaign);
  const previewed = succeed({ ...campaign, preview: true }, report);
  assert.equal(previewed.moved, true);
  assert.equal(previewed.campaign.realmId, REALMS[1].pack.id);
  assert.deepEqual(previewed.campaign.carried, report.carried);
  assert.equal(previewed.campaign.closed.length, 1);
  const last = succeed({ ...campaign, realmId: REALMS.at(-1).pack.id, preview: true }, report);
  assert.equal(last.moved, false);
  assert.equal(last.next, null);
  const fallen = depose(campaign, { ...report, ending: 'deposed' });
  assert.equal(fallen.realmId, campaign.realmId);
  assert.equal(fallen.depositions.length, 1);
});

test('a damaged or unknown campaign record starts over in the first realm', () => {
  assert.deepEqual(restoreCampaign(null), newCampaign());
  assert.deepEqual(restoreCampaign('{nonsense'), newCampaign());
  assert.deepEqual(restoreCampaign(JSON.stringify({ ...newCampaign(), realmId: 'atlantis' })), newCampaign());
  // A closed realm is only kept while it is being previewed.
  if (!REALMS[1].open) assert.deepEqual(restoreCampaign(JSON.stringify({ ...newCampaign(), realmId: REALMS[1].pack.id })), newCampaign());
});

test('shire ids are unique across every realm, so art and saves never collide', () => {
  const ids = REALMS.flatMap(({ pack }) => pack.shires.map(({ id }) => id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(REALMS.map(({ pack }) => pack.saveKey)).size, REALMS.length);
});

test('a realm pack with a broken map or missing copy fails as it loads', () => {
  const broken = (change) => () => defineRealm(change(structuredClone(vale)));
  assert.throws(broken(pack => { pack.shires[0].neighbors = ['greenholt', 'reedmere']; return pack; }), /not the other way round/);
  assert.throws(broken(pack => { delete pack.voices.highfell.toll; return pack; }), /highfell's voice has no toll/);
  assert.throws(broken(pack => { pack.weatherBySeason[0][0] = 'hail'; return pack; }), /unknown weather hail/);
  assert.throws(broken(pack => { delete pack.works.court; return pack; }), /court needs sites/);
});

// Each realm runs in its own process (the realm is chosen as the modules load): a full reign, left untended.
for (const { pack } of REALMS) {
  test(`${pack.id} runs a 25-year reign`, () => {
    const script = `
      import('./src/realm.js').then(({ advanceSeason, newRealm }) => {
        let state = newRealm(0, 7);
        for (let i = 0; i < 100; i++) state = advanceSeason(state);
        const again = [...Array(100)].reduce(advanceSeason, newRealm(0, 7));
        console.log(JSON.stringify({ realm: state.realm, turn: state.turn, same: JSON.stringify(again.chronicle) === JSON.stringify(state.chronicle) }));
      });`;
    const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, CROWN_REALM: pack.id } }));
    assert.deepEqual(result, { realm: pack.id, turn: 100, same: true });
  });
}

test('an unattended court stops the calendar before it loses legitimacy, so an idle player is never deposed', () => {
  // Played the way an idle screen plays: nobody touches the game, so a season that would cost legitimacy is held.
  let state = newRealm(0);
  let holds = 0;
  for (let season = 0; season < 40; season++) {
    const next = advanceSeason(state);
    if (unattendedLoss(state, next, -1)) { holds++; break; }
    state = next;
  }
  assert.equal(holds, 1);
  assert.equal(state.deposed, undefined);
  assert.ok(state.legitimacy >= newRealm(0).legitimacy);
  // A player who acted this season is never held: ignoring a petition on purpose still costs what it costs.
  const next = advanceSeason(state);
  assert.ok(unattendedLoss(state, next, -1) > 0);
  assert.equal(unattendedLoss(state, next, state.turn), 0);
  // A season that costs nothing closes as usual.
  assert.equal(unattendedLoss(state, { ...next, legitimacy: state.legitimacy }, -1), 0);
});

test('a closing report tells how each shire ended and names the hardest seasons', async () => {
  const { closingFacts } = await import('../src/realm.js');
  let state = newRealm(0);
  for (let season = 0; season < 30 && state.deposed == null; season++) state = advanceSeason(state);
  const report = closingReport(state, { ...gameStats(state), ...closingFacts(state) }, 'vale', reignEnding(state) ?? 'served');
  assert.equal(state.annals.length, state.turn);
  assert.deepEqual(report.begun, { ...gameStats(newRealm(0)), turn: 0 });
  assert.equal(report.shires.length, vale.shires.length);
  for (const shire of report.shires) assert.ok(Array.isArray(shire.built) && typeof shire.claimant === 'boolean' && shire.status);
  // Untended, the realm has hard seasons; the worst come first and at most three are kept.
  assert.ok(report.hardest.length > 0 && report.hardest.length <= 3);
  const severity = s => s.shortage + 4 * Math.max(0, -s.change);
  for (let i = 1; i < report.hardest.length; i++) assert.ok(severity(report.hardest[i - 1]) >= severity(report.hardest[i]));
  assert.ok(report.low.legitimacy <= report.legitimacy);
  // The report is plain data, as the campaign record stores it.
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
});

test('the campaign ends after the last realm, and its verdict weighs falls and the closing standing', async () => {
  const { finish, campaignVerdict } = await import('../src/campaign.js');
  const report = (realmId, legitimacy) => ({ realmId, ending: 'served', turns: REIGN.seasons, legitimacy, silver: 40, grain: 0, homes: 400,
    carried: { silver: 40, legitimacy: 60 } });
  let campaign = { ...newCampaign(), realmId: 'march', closed: [report('vale', 70), report('north', 60)] };
  // The march has no successor, so its term served finishes the campaign.
  assert.equal(succeed(campaign, report('march', 65)).next, null);
  campaign = finish(campaign, report('march', 65));
  assert.deepEqual(campaign.closed.map(r => r.realmId), ['vale', 'north', 'march']);
  assert.deepEqual(campaign.finished, { realmId: 'march', turns: REIGN.seasons });
  assert.equal(finish(campaign, report('march', 10)), campaign, 'a finished campaign is not finished twice');
  assert.equal(restoreCampaign(JSON.stringify(campaign)).finished.realmId, 'march');
  assert.equal(campaignVerdict(campaign).title, 'A reign remembered as just');
  const fell = { ...campaign, depositions: [report('north', 0), report('north', 0)] };
  assert.match(campaignVerdict(fell).detail, /deposed twice/);
  assert.equal(campaignVerdict({ ...fell, closed: [...fell.closed.slice(0, 2), report('march', 30)] }).title, 'A reign that endured');
  assert.equal(campaignVerdict({ ...campaign, closed: [...campaign.closed.slice(0, 2), report('march', 30)] }).title, 'A reign that never fell');
});
