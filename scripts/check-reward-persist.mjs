/**
 * Focused check: reward inventories and unfinished counters survive a new daily run.
 */
import assert from 'node:assert/strict';
import {
  CARE_EVERY,
  WEATHER_EVERY,
  readRewardState,
  awardCorrectOn,
  beginNewDailyRun,
  writeRewardStash,
  readRewardStash,
  REWARDS_KEY,
} from '../src/sap/rewards.js';

// Fake storage for stash round-trip
const mem = new Map();
const storage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

let state = readRewardState(null);
// 2 correct → care 2/3, weather 2/10, no items yet
for (let i = 0; i < 2; i++) state = awardCorrectOn(state).state;
assert.equal(state.careProgress, 2);
assert.equal(state.weatherProgress, 2);
assert.equal(state.treats, 0);
assert.equal(state.weatherUnlocks, 0);

// 1 more → earn a care item; weather 3/10
state = awardCorrectOn(state).state;
assert.equal(state.treats, 1);
assert.equal(state.careProgress, 0);
assert.equal(state.weatherProgress, 3);

// 7 more → weather unlock at 10 total corrects from start... already 3, need 7 more
for (let i = 0; i < 7; i++) state = awardCorrectOn(state).state;
assert.equal(state.weatherUnlocks, 1);
assert.equal(state.weatherProgress, 0);
assert.ok(state.treats >= 1);

// Day rolls over / Again: results clear, rewards keep
const nextDay = beginNewDailyRun({
  ...state,
  results: [{ id: 1 }, { id: 2 }],
  stars: 6,
});
assert.deepEqual(nextDay.results, []);
assert.equal(nextDay.stars, 0);
assert.equal(nextDay.treats, state.treats);
assert.equal(nextDay.careProgress, state.careProgress);
assert.equal(nextDay.weatherUnlocks, state.weatherUnlocks);
assert.equal(nextDay.weatherProgress, state.weatherProgress);

// Spend one care item and one weather unlock, leave unfinished counters
nextDay.treats -= 1;
nextDay.weatherUnlocks -= 1;
nextDay.careProgress = 2;
nextDay.weatherProgress = 7;
const dayAfter = beginNewDailyRun(nextDay);
assert.equal(dayAfter.treats, nextDay.treats);
assert.equal(dayAfter.weatherUnlocks, nextDay.weatherUnlocks);
assert.equal(dayAfter.careProgress, 2);
assert.equal(dayAfter.weatherProgress, 7);

// Stash survives "new pet" clearing the pet save
writeRewardStash(dayAfter, storage);
const restored = readRewardStash(storage);
assert.equal(restored.treats, dayAfter.treats);
assert.equal(restored.weatherUnlocks, dayAfter.weatherUnlocks);
assert.equal(restored.careProgress, 2);
assert.equal(restored.weatherProgress, 7);
assert.equal(storage.getItem(REWARDS_KEY) != null, true);

// Constants match product rules
assert.equal(CARE_EVERY, 3);
assert.equal(WEATHER_EVERY, 10);

console.log('check-reward-persist: all passed');
