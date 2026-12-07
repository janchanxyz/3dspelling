/**
 * Typing guards for fill-in blanks (ported from p5english).
 *
 * Once every blank has a letter, an accidental extra key must not overwrite
 * a correct answer. Overwrite is allowed only after the player deliberately
 * picks a slot (tap / click).
 */

/** @param {string[]} values letter (or '') in each blank */
export function blanksComplete(values) {
  return Array.isArray(values) && values.length > 0 && values.every((v) => Boolean(v));
}

/**
 * Whether a newly typed letter should be applied.
 * @param {{ values: string[], slotPicked: boolean }} state
 */
export function shouldAcceptLetter(state) {
  if (blanksComplete(state?.values) && !state?.slotPicked) return false;
  return true;
}
