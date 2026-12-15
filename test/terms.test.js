import assert from 'node:assert/strict';
import test from 'node:test';
import { briefTerms } from '../src/terms.js';

test('brief terms keep the main effect and the effect on legitimacy, or else the next effect', () => {
  assert.deepEqual(briefTerms('+22 grain now · +4 each harvest for 4 seasons · +8 contentment and +4 legitimacy'),
    { shown: ['+22 grain now', '+8 contentment and +4 legitimacy'], hidden: 1 });
  assert.deepEqual(briefTerms('Move 18 grain from Barleywick · Their road closes for 3 seasons · −7 contentment there'),
    { shown: ['Move 18 grain from Barleywick', 'Their road closes for 3 seasons'], hidden: 1 });
  // A ruling whose main effect is on legitimacy says only that.
  assert.deepEqual(briefTerms('−1 legitimacy · Local trade continues'), { shown: ['−1 legitimacy'], hidden: 1 });
  assert.deepEqual(briefTerms('Begin construction'), { shown: ['Begin construction'], hidden: 0 });
});
