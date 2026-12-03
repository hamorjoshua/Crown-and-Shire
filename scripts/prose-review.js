// Run from either checkout to compare the same games with the same decisions.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const realm = await import(pathToFileURL(resolve('src/realm.js')));
const { newRealm, advanceSeason, rule, petitionDetails, crownHistory, claimantRequest, reeveMemory } = realm;
export function playGames() {
  const rows = [];
  const games = [];
  for (const seed of [614831, 42, 2026, 2654435761]) {
    let state = newRealm(0, seed);
    const mechanics = createHash('sha256');
    const seen = new Map();
    const slots = new Map();
    const add = (surface, key, words) => {
      if (!words || seen.get(key) === words) return;
      seen.set(key, words);
      rows.push({ seed, turn: state.turn, surface, key, words });
    };
    function capture() {
      // Include record indices and numerical cause references used by allegiance.
      // Only the written account, headings and lists of chronicle entries differ.
      mechanics.update(JSON.stringify(state, (key, value) => {
        if (['chronicle', 'events', 'title', 'detail', 'reply'].includes(key)) return undefined;
        if (key === 'cause' && typeof value === 'string') return undefined;
        return value;
      }));
      const entries = state.chronicle.filter(e => e.turn === state.turn).reverse();
      entries.forEach((e, i) => {
        const similar = entries.slice(0, i).filter(old => old.type === e.type && old.shire === e.shire && old.title === e.title);
        const key = [state.turn, e.shire ?? 'realm', e.type, e.title, similar.length].join('/');
        add('chronicle', key + '/title', e.title);
        add('chronicle', key, e.detail);
      });
      for (const p of state.petitions) {
        add('petition', 'petition/' + p.id, p.cause);
        for (const id of [p.shire, p.other].filter(Boolean)) {
          const s = state.shires.find(s => s.id === id);
          add('petition memory', p.id + '/' + id, realm.petitionMemory ? realm.petitionMemory(p, s) : p.other ? crownHistory(state, s) : reeveMemory(state, s));
        }
      }
      for (const s of state.shires) {
        for (let i = slots.get(s.id) ?? 0; i < s.record.length; i++) {
          add('reeve', s.id + '/' + i, s.record[i].detail);
        }
        slots.set(s.id, s.record.length);
        add('council', s.id + '/history', crownHistory(state, s));
        add('council', s.id + '/allegiance', claimantRequest(state, s));
      }
      for (const key of ['lastRot', 'lastRoadFailure']) {
        if (state[key]) add('council', key + '/' + state[key].turn, state[key].detail);
      }
    }
    let crisis = false;
    capture();
    for (let turn = 0; turn < 80; turn++) {
      crisis ||= state.shires.some(s => s.claimant);
      for (const [i, p] of [...state.petitions].entries()) {
        if ((turn + i) % 5 === 3) continue;
        const choices = petitionDetails(state, p).options.filter(o => !o.disabled && (o.cost ?? 0) <= state.silver);
        if (!choices.length) continue;
        const index = (turn + i + seed) % choices.length;
        let choice = choices[index];
        if (seed === 2654435761) {
          if (!crisis) choice = choices.find(o => o.id === 'decline');
          else choice = choices.find(o => o.redress?.length) ?? choices.find(o => !o.refusal);
        }
        if (choice) state = rule(state, p.id, choice.id);
        capture();
      }
      state = advanceSeason(state);
      capture();
    }
    games.push({ seed, mechanics: mechanics.digest('hex'), silver: state.silver, legitimacy: state.legitimacy, shires: state.shires.map(s => [s.homes, s.grain, s.friction, s.claimant]) });
  }
  return { rows, games };
}

const shireNames = new RegExp('\\b(?:' + realm.SHIRES.map(s => s.name).join('|') + ')\\b', 'gi');
const reeves = new RegExp('\\b(?:' + realm.SHIRES.map(s => s.reeve).join('|') + ')\\b', 'gi');
const small = 'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen';
const tens = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
const scale = new RegExp(`\\b(hundred|thousand) and (?=${small}|${tens})`, 'g');
const writtenNumber = new RegExp(`\\b(?:(?:${tens})(?:[- ](?:${small}))?|${small}|hundred|thousand)\\b`, 'gi');

// Collapse a list before counting so longer rolls of shires do not look like fresh prose.
export function sentenceFrame(sentence) {
  return sentence.toLowerCase()
    .replace(shireNames, '[shire]').replace(reeves, '[reeve]')
    .replace(/\[shire\](?:(?:,? and |, )\[shire\])+/g, '[list]')
    .replace(/\b(spring|summer|autumn|winter)\b/g, '[season]')
    .replace(/(?<=\[season\](?: of|,) |\bin |\bsince |\byear )\d{4}\b/g, '[year]')
    .replace(/\b\d+(?:,\d{3})*\b/g, '[n]').replace(scale, '$1 ').replace(writtenNumber, '[n]')
    .replace(/\[n\](?:[- ]\[n\])+/g, '[n]')
    .replace(/\[n\] households?\b/g, '[n] households');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { rows, games } = playGames();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ rows, games }));
  } else {
    const copies = process.argv.includes('--copies');
    const frames = !process.argv.includes('--exact');
    const documents = new Set();
    const counts = new Map();
    const sourceText = new Set(rows.filter(r => ['chronicle', 'reeve', 'petition'].includes(r.surface))
      .map(r => JSON.stringify([r.seed, r.words])));
    for (const { seed, turn, surface, key: document, words } of rows) {
      if (document.endsWith('/title') && !process.argv.includes('--titles')) continue;
      // A persistent record can also appear under the council or a later petition.
      // --copies includes each display, including histories, but never counts a repaint.
      if (!copies && ['petition memory', 'council'].includes(surface) &&
          sourceText.has(JSON.stringify([seed, words]))) continue;
      const identity = JSON.stringify([seed, turn, words]);
      if (!copies && documents.has(identity)) continue;
      documents.add(identity);
      for (const sentence of words.match(/[^.!?]+[.!?]*[”"]?/gu) ?? []) {
        const text = sentence.trim().replace(/^[“”]|[“”]$/gu, '');
        const key = frames ? sentenceFrame(text) : text;
        if (!key) continue;
        const byGame = counts.get(key) ?? {};
        byGame[seed] = (byGame[seed] ?? 0) + 1;
        counts.set(key, byGame);
      }
    }
    const sorted = [...counts].map(([sentence, byGame]) => {
      const occurrences = Object.values(byGame);
      return { sentence, ...(frames && { byGame }), peak: Math.max(...occurrences), total: occurrences.reduce((a, b) => a + b, 0) };
    }).sort((a, b) => b.peak - a.peak || b.total - a.total);
    if (process.argv.includes('--counts-json')) console.log(JSON.stringify(sorted));
    else if (frames) {
      for (const { seed } of games) {
        console.log(`Weather seed ${seed}`);
        console.table(sorted.filter(row => row.byGame[seed]).sort((a, b) => b.byGame[seed] - a.byGame[seed])
          .slice(0, 10).map(row => ({ frame: row.sentence, count: row.byGame[seed] })));
      }
    } else console.table(sorted.slice(0, 20));
  }
}
