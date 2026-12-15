// Plays the campaign in order (vale, then north, then march) for several rulers across seeded reigns. Each realm
// starts from the terms the same ruler carried out of the realm before, as the game does. A deposed reign passes on
// the terms it started with, since the player replays that realm from them. Run: npm run balance:campaign
//
// Each realm runs in its own process because the engine reads the realm once, as it loads (src/current-realm.js).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SEEDS = Number(process.env.SEEDS ?? 32);

// Rulers. `prefer` takes the fuller remedy whenever it can pay; `cheap` the cheapest helpful one; `smart` answers
// grain first, takes a toll charter for silver when poor and leaves land claims until it can afford them; `defend`
// plays like `smart` and also builds and repairs each realm's defensive work.
const RULERS = ['prefer', 'cheap', 'smart', 'defend'];
const DEFENCES = { vale: 'granary', north: 'waystation', march: 'palisade' };

async function playRealm(realmId, termsIn) {
  const R = await import('../src/realm.js');
  const { closingReport } = await import('../src/campaign.js');
  const { advanceSeason, newRealm, petitionDetails, rule, gameStats } = R;
  const PREFS = {
    grain: ['relief', 'requisition'], toll: ['arbitrate', 'uphold'], appeal: ['confirm'], land: ['town', 'allot'],
    granary: ['grant', 'relief'], compensation: ['grant'], shipment: ['settle', 'claimant'], migration: ['settle', 'claimant'],
    repayment: ['settle', 'claimant'], roadClaim: ['settle', 'claimant'],
  };
  const urgent = p => ['grain', 'wallRefugees', 'passEscort', 'crossingWatch', 'granary'].includes(p.kind);
  const affordable = (state, p) => petitionDetails(state, p).options
    .filter(o => !o.disabled && !o.refusal && (o.cost ?? 0) <= state.silver);

  function simple(state, p, cheap) {
    const opts = affordable(state, p);
    let prefs = PREFS[p.kind] ?? ['arbitrate', 'shore', 'levy', 'relief'];
    if (cheap) prefs = [...prefs].sort((a, b) => (opts.find(o => o.id === a)?.cost ?? 99) - (opts.find(o => o.id === b)?.cost ?? 99));
    return prefs.find(id => opts.some(o => o.id === id)) ?? opts.find(o => o.id === 'decline')?.id;
  }
  function smart(state, p) {
    const opts = affordable(state, p);
    const poor = state.silver < 40;
    const want = {
      grain: ['relief', 'requisition'], granary: ['relief', 'grant'], toll: poor ? ['uphold', 'arbitrate'] : ['arbitrate', 'uphold'],
      appeal: ['confirm'], land: poor ? [] : ['town', 'allot'], compensation: poor ? [] : ['grant'],
      shipment: ['settle', 'claimant'], migration: ['settle', 'claimant'], repayment: ['settle', 'claimant'], roadClaim: ['settle', 'claimant'],
      wallRefugees: ['arbitrate', 'levy'], crossingWatch: poor ? ['relief', 'arbitrate'] : ['arbitrate', 'relief'],
      passEscort: ['relief', 'arbitrate'], lakePassage: ['shore', 'arbitrate'],
    }[p.kind] ?? ['arbitrate', 'relief'];
    const choice = want.find(id => opts.some(o => o.id === id));
    if (choice) return choice;
    if (state.turn - p.opened < 2 && !urgent(p)) return null; // wait for silver until the deadline
    return opts.find(o => o.id === 'decline')?.id;
  }
  function defend(state, realm) {
    const kind = DEFENCES[realm];
    for (const shire of state.shires) {
      if (shire.built.includes(kind) && R.workAge(shire, kind, state.turn) >= R.REPAIR_AGE && state.silver >= 40) state = R.repair(state, shire.id, kind);
    }
    if (state.silver < 50) return state;
    for (const shire of state.shires) {
      if (shire.built.includes(kind) || shire.project) continue;
      const next = R.commission(state, shire.id, kind);
      if (next !== state) return next;
    }
    return state;
  }

  const results = {};
  for (const ruler of RULERS) {
    results[ruler] = [];
    for (let i = 0; i < SEEDS; i++) {
      const seed = Math.imul(i + 1, 2654435761) >>> 0;
      const terms = termsIn?.[ruler]?.[i] ?? null;
      let state = newRealm(0, seed, terms);
      const start = { silver: state.silver, legitimacy: state.legitimacy };
      let deposed = null;
      let lowest = state.legitimacy;
      while (state.turn < 100) {
        for (const p of [...state.petitions].sort((a, b) => urgent(b) - urgent(a))) {
          const choice = ruler === 'smart' || ruler === 'defend' ? smart(state, p) : simple(state, p, ruler === 'cheap');
          if (choice) state = rule(state, p.id, choice);
        }
        if (ruler === 'defend') state = defend(state, realmId);
        state = advanceSeason(state);
        lowest = Math.min(lowest, state.legitimacy);
        if (state.deposed != null) { deposed = state.turn; break; }
      }
      const stats = gameStats(state);
      results[ruler].push({ deposed, lowest, legitimacy: stats.legitimacy, silver: stats.silver,
        carried: deposed == null ? closingReport(state, stats, realmId, 'served').carried : start, start });
    }
  }
  return results;
}

// Child process: play one realm and print its results as JSON.
if (process.env.CAMPAIGN_CHILD) {
  const termsIn = JSON.parse(process.env.CAMPAIGN_TERMS || 'null');
  process.stdout.write(JSON.stringify(await playRealm(process.env.CROWN_REALM, termsIn)));
} else {
  const { REALMS } = await import('../src/realms/index.js');
  let carried = null;
  for (const { pack } of REALMS) {
    const results = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url)], {
      env: { ...process.env, CAMPAIGN_CHILD: '1', CROWN_REALM: pack.id, CAMPAIGN_TERMS: JSON.stringify(carried) },
      maxBuffer: 64 * 1024 * 1024,
    }));
    const table = {};
    for (const [ruler, rows] of Object.entries(results)) {
      const served = rows.filter(r => r.deposed == null);
      const mean = (list, pick) => (list.length ? Math.round(list.reduce((sum, r) => sum + pick(r), 0) / list.length) : '–');
      table[ruler] = {
        deposed: `${rows.length - served.length}/${rows.length}`,
        'final legitimacy (served)': mean(served, r => r.legitimacy),
        'lowest legitimacy': mean(rows, r => r.lowest),
        'final silver': mean(rows, r => r.silver),
        'starts with': carried ? `${mean(rows, r => r.start.silver)} silver, ${mean(rows, r => r.start.legitimacy)} legitimacy` : 'the opening',
      };
    }
    console.log(`\n${pack.name}`);
    console.table(table);
    carried = Object.fromEntries(Object.entries(results).map(([ruler, rows]) => [ruler, rows.map(r => r.carried)]));
  }
}
