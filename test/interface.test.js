import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { forecastSeason } from '../src/observatory.js';
import { chronicleEntries, reeveRecord } from '../src/records.js';
import { REFERENCE } from '../src/reference.js';
import { advanceSeason, newRealm } from '../src/realm.js';
import { restoreSave } from '../src/save.js';

test('the eight rule sections own their rule text once', () => {
  const paragraphs = Object.values(REFERENCE).flatMap(({ paragraphs }) => paragraphs);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(REFERENCE), ['legitimacy', 'petitions', 'works', 'land', 'trade', 'reeves', 'weather', 'away']);
  assert.equal(new Set(paragraphs).size, paragraphs.length);
  for (const paragraph of paragraphs) assert.ok(!app.includes(paragraph), paragraph);
});

test('a save with first-release supplier records restores without advancing the realm', () => {
  // Season 40 from 29422d6, with an opening Reedmere granary commission.
  const raw = readFileSync(new URL('./fixtures/first-release-season-40.json', import.meta.url), 'utf8');
  const legacy = JSON.parse(raw);
  const current = restoreSave(raw, legacy.version);
  assert.equal(current.turn, 40);
  assert.equal(current.silver, legacy.silver);
  assert.equal(current.shires.find(shire => shire.id === 'reedmere').built[0], 'granary');
  assert.ok(current.shires.some(({ report }) => report.partners.length));
  assert.ok(current.shires.every(shire => shire.record.length === 0 && shire.report.partners.every(p => p.id)));
  assert.equal(forecastSeason(current).turn, 41);
  assert.equal(advanceSeason(current).turn, 41);
});

test('current saves round-trip and unreadable saves are distinguishable from a fresh realm', () => {
  const current = advanceSeason(newRealm(100));
  assert.deepEqual(restoreSave(JSON.stringify(current), current.version), current);
  assert.equal(forecastSeason(restoreSave(JSON.stringify(current), current.version)).turn, current.turn + 1);
  assert.equal(restoreSave(null, current.version), null);
  assert.throws(() => restoreSave('{', current.version), SyntaxError);
  assert.throws(() => restoreSave(JSON.stringify({ ...current, version: 99 }), current.version), /Unrecognized realm save/);
});

test('reeve records keep cited departures, hearings and outcomes in season order', () => {
  const state = newRealm(0);
  const reeve = state.shires[0];
  const departure = { turn: 2, kind: 'lost', detail: 'A household left.' };
  const evidence = { turn: 3, kind: 'lost', detail: 'Three households left.' };
  const response = { turn: 6, kind: 'response', answer: 'granted', source: 1, detail: 'The Crown granted our plea.' };
  reeve.record = [departure, evidence, response];
  const cause = 'We petitioned the Crown.';
  state.petitions = [{ opened: 4, shire: reeve.id, cause }];
  state.chronicle = [{ turn: 4, type: 'petition', shire: reeve.id, detail: cause }];
  const before = structuredClone(state);
  assert.deepEqual(reeveRecord(state, reeve).map(e => e.detail), [response.detail, cause, evidence.detail]);
  assert.equal(chronicleEntries(state).filter(e => e.detail === departure.detail).length, 1);
  assert.deepEqual(state, before);
});

test('the Chronicle preserves existing entries and lists a shared migration once', () => {
  const state = newRealm(0);
  const move = { turn: 2, detail: 'A household crossed the border.' };
  state.shires[0].record = [{ ...move, kind: 'lost' }];
  state.shires[1].record = [{ ...move, kind: 'received' }];
  const entries = chronicleEntries(state);
  assert.equal(entries.filter(e => e.detail === move.detail).length, 1);
  for (const original of state.chronicle) assert.ok(entries.includes(original));
});
