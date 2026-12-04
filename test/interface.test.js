import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { forecastSeason } from '../src/observatory.js';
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
