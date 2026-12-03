import assert from 'node:assert/strict';
import { playGames } from '../scripts/prose-review.js';
import test from 'node:test';
import { newRealm, advanceSeason, petitionDetails, rule } from '../src/realm.js';

const { rows } = playGames();

test('generated petitions close with the plea and never the generic request for help', () => {
  const grain = rows.filter(r => r.surface === 'petition' && /-grain-/.test(r.key) && r.turn > 0);
  assert.ok(grain.length > 50);
  for (const { words } of grain) {
    assert.doesNotMatch(words, /The shire is asking the Crown for help/i);
    assert.match(words, /\d+ grain|grain short/);
    assert.match(words.split('.').at(-2), /send|bring|give|order|set aside|fill|put/i);
  }
});

test('chronicles, petitions and reeve accounts omit zero counts and begin sentences with words', () => {
  for (const { words } of rows) {
    assert.doesNotMatch(words, /\b0\b/);
    assert.doesNotMatch(words, /(?:^|[.!?]\s+)[“"]?\d/);
    assert.doesNotMatch(words, /\bone households\b|\b(?:two|three|four) household\b/);
  }
});

test('effects stay on the option when the Crown delegates the opening grain plea', () => {
  const state = newRealm(0);
  const p = state.petitions[0];
  assert.match(petitionDetails(state, p).options.find(o => o.id === 'decline').text, /−1 legitimacy/);
  assert.doesNotMatch(rule(state, p.id, 'decline').chronicle[0].detail, /legitimacy|·|[+−]\d/);
  for (const row of rows.filter(r => r.surface === 'chronicle')) {
    assert.doesNotMatch(row.words, /[+−]\d|\blegitimacy\b|\bfriction\b|works slot|\s·\s/i);
  }
});

test('a dry summer has a plural weather subject', () => {
  const state = advanceSeason(newRealm(0), { weather: 'dry' });
  assert.ok(state.summary.events.some(e => /^Dry skies cut /.test(e.title)));
  for (const { words } of rows) assert.doesNotMatch(words, /Dry skies cuts\b/);
});
