import assert from 'node:assert/strict';
import { playGames, sentenceFrame } from '../scripts/prose-review.js';
import test from 'node:test';
import { newRealm, advanceSeason, petitionDetails, petitionMemory, rule } from '../src/realm.js';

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

test('frame counting recognizes a sentence after its people, dates, lists and quantities change', () => {
  assert.equal(sentenceFrame('In the spring of 1284 Reeve Hugh sent twenty-one grain from Thorn Abbey to Greenholt.'),
    sentenceFrame('In the winter of 1300 Reeve Alys sent 14 grain from Kingsbridge to Reedmere.'));
  assert.equal(sentenceFrame('One household settled in Thorn Abbey and Highfell.'),
    sentenceFrame('Three households settled in Kingsbridge, Barleywick, and Reedmere.'));
  assert.equal(sentenceFrame('One hundred and twelve grain reached the market.'), sentenceFrame('240 grain reached the market.'));
  assert.notEqual(sentenceFrame('The Crown granted free passage.'), sentenceFrame('The Crown let the toll stand.'));
});

test('the named pressure stays in the accounts and its aftermath is told in ordinary words', () => {
  const state = newRealm(0);
  state.legitimacy = 95;
  for (const shire of state.shires) shire.grain = 15;
  const next = advanceSeason(state, { weather: 'dry' });
  assert.ok(next.summary.authority.setbacks.includes('thin reserves in at least three shires'));
  const banned = /thin reserves in at least|waiting dispute between shires|serious grain shortages|word reached court .* of road failure|challenged the way the Crown had handled|while their grievance stood|refused “/i;
  for (const { words } of [...rows, ...next.summary.events.map(e => ({ words: e.detail }))]) {
    assert.doesNotMatch(words, banned);
  }
});

test('the petitioning reeve owns the plea and ends it with a concrete request', () => {
  const petitions = rows.filter(r => r.surface === 'petition');
  for (const p of petitions) {
    assert.match(p.words, /\b(?:we|us|our|I|my|me)\b/i);
    assert.doesNotMatch(p.words, /Reeve (?:Edith|Agnes|Oswin|Martin|Hugh|Alys) (?:cites|asks|seeks|received|invokes)/);
    assert.match(p.words.split('.').at(-2), /\b(?:give|let|grant|hear|send|set|order|pay|return|restore|lift|bring|put|fill|keep|build|make|settle|authorize|renew|rule)\b/i);
    if (p.key.startsWith('petition/land-')) {
      const entry = rows.find(r => r.seed === p.seed && r.turn === p.turn && r.surface === 'chronicle' && r.words === p.words);
      assert.ok(entry, p.key + ' lost its request in the chronicle');
    }
  }
});

test('a party can read its own side of a joint hearing', () => {
  let state = newRealm(0);
  state = advanceSeason(rule(state, state.petitions[0].id, 'requisition'));
  const claim = state.petitions.find(p => p.kind === 'compensation');
  state = advanceSeason(rule(state, claim.id, 'decline'));
  const hearing = state.petitions.find(p => p.kind === 'repayment');
  assert.match(hearing.cause, /claim for payment was left to us.*repay us/);
  const respondent = state.shires.find(s => s.id === hearing.other);
  assert.match(petitionMemory(hearing, respondent), /We ask to keep this harvest/);
  assert.doesNotMatch(hearing.cause, /keep this harvest/);
  const grievance = state.summary.events.find(e => e.type === 'people' && e.shire === claim.shire && e.detail.includes('payment for our grain'));
  assert.match(grievance.detail, /payment for our grain.*left the matter to us.*cost of the 18 grain/);
});

test('the movement of a hungry household and its cause share a chronicle entry', () => {
  let state = newRealm(0);
  let observed = 0;
  for (let turn = 0; turn < 80; turn++) {
    state = advanceSeason(state);
    const hardest = state.shires.reduce((a, b) => a.report.shortage >= b.report.shortage ? a : b);
    for (const s of state.shires) {
      const departure = s.record.findLast(e => e.turn === state.turn && e.kind === 'lost');
      if (!departure) continue;
      assert.ok(state.summary.events.some(e => e.shire === s.id && e.detail === departure.detail));
      if (s === hardest) assert.ok(!state.summary.events.some(e => e.shire === s.id && e.type === 'weather'));
      observed++;
    }
  }
  assert.ok(observed > 10);
});
