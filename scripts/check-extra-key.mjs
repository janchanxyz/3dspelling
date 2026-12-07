/**
 * Focused check: ignore extra keys after a complete fill unless a slot was picked.
 * Mirrors p5english commit c681482 / 3dspelling src/sap/typing.js.
 */
import assert from 'node:assert/strict';
import { blanksComplete, shouldAcceptLetter } from '../src/sap/typing.js';

assert.equal(blanksComplete(['c', 'h', 'a', 'p']), true);
assert.equal(blanksComplete(['c', 'h', '', 'p']), false);
assert.equal(blanksComplete([]), false);

// Accidental extra key after a full correct board — reject
assert.equal(
  shouldAcceptLetter({ values: ['c', 'h', 'a', 'p'], slotPicked: false }),
  false,
  'full board + no slot pick must ignore extra key',
);

// Player tapped a slot to replace — allow
assert.equal(
  shouldAcceptLetter({ values: ['c', 'h', 'a', 'p'], slotPicked: true }),
  true,
  'full board + slot pick must allow overwrite',
);

// Still filling — allow
assert.equal(
  shouldAcceptLetter({ values: ['c', 'h', '', ''], slotPicked: false }),
  true,
  'incomplete board must accept letters',
);

// Simulate: fill chap, accidental x ignored, still chap; tap mid + x → chxp
function simulate(keys) {
  const values = ['', '', '', ''];
  let selected = 0;
  let slotPicked = false;
  for (const key of keys) {
    if (key.startsWith('tap:')) {
      selected = Number(key.slice(4));
      slotPicked = true;
      continue;
    }
    if (key === 'back') {
      if (!values[selected]) {
        for (let k = 1; k < values.length; k++) {
          const j = (selected - k + values.length) % values.length;
          if (values[j]) {
            selected = j;
            break;
          }
        }
      }
      values[selected] = '';
      slotPicked = false;
      continue;
    }
    if (!shouldAcceptLetter({ values: [...values], slotPicked })) continue;
    values[selected] = key;
    slotPicked = false;
    const n = values.length;
    for (let k = 1; k <= n; k++) {
      const i = (selected + k) % n;
      if (!values[i]) {
        selected = i;
        break;
      }
    }
  }
  return values.join('');
}

assert.equal(simulate(['c', 'h', 'a', 'p']), 'chap');
assert.equal(simulate(['c', 'h', 'a', 'p', 'x']), 'chap', 'extra x must not overwrite');
assert.equal(simulate(['c', 'h', 'a', 'p', 'tap:2', 'x']), 'chxp', 'tap mid then x overwrites');
assert.equal(simulate(['c', 'h', 'a', 'p', 'back', 'p']), 'chap', 'back then retype still ok');

console.log('check-extra-key: all passed');
