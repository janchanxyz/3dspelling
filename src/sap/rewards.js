/**
 * Care items (apple/ball) and weather unlocks persist across days and restarts.
 * 1 care item every CARE_EVERY correct answers; 1 weather unlock every WEATHER_EVERY.
 * Unfinished progress and unspent items carry over when a new daily set starts.
 */

export const WEATHER_EVERY = 10;
export const CARE_EVERY = 3;
export const WRONG_ORDER = ['happiness', 'energy', 'fullness'];
export const REWARDS_KEY = '3dspelling-rewards.v1';

export function readRewardState(source) {
  const s = source || {};
  return {
    treats: Number.isFinite(s.treats) ? Math.max(0, Math.floor(s.treats)) : 0,
    careProgress: Number.isFinite(s.careProgress)
      ? Math.max(0, Math.min(CARE_EVERY - 1, Math.floor(s.careProgress)))
      : 0,
    weatherUnlocks: Number.isFinite(s.weatherUnlocks) ? Math.max(0, Math.floor(s.weatherUnlocks)) : 0,
    weatherProgress: Number.isFinite(s.weatherProgress)
      ? Math.max(0, Math.min(WEATHER_EVERY - 1, Math.floor(s.weatherProgress)))
      : 0,
    lastWrongStat: WRONG_ORDER.includes(s.lastWrongStat) ? s.lastWrongStat : null,
  };
}

export function readRewardStash(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(REWARDS_KEY));
    if (raw && typeof raw === 'object') return readRewardState(raw);
  } catch {
    /* ignore */
  }
  return readRewardState(null);
}

export function writeRewardStash(rewards, storage = globalThis.localStorage) {
  try {
    storage.setItem(REWARDS_KEY, JSON.stringify(readRewardState(rewards)));
  } catch {
    /* ignore */
  }
}

/** One correct answer advances care + weather counters. */
export function awardCorrectOn(state) {
  const next = readRewardState(state);
  let care = false;
  let weather = false;
  next.careProgress += 1;
  if (next.careProgress >= CARE_EVERY) {
    next.careProgress = 0;
    next.treats += 1;
    care = true;
  }
  next.weatherProgress += 1;
  if (next.weatherProgress >= WEATHER_EVERY) {
    next.weatherProgress = 0;
    next.weatherUnlocks += 1;
    weather = true;
  }
  return { care, weather, state: next };
}

/**
 * Starting a new daily run (or pressing Again) clears round results only.
 * Reward inventories and unfinished counters must survive.
 */
export function beginNewDailyRun(prev) {
  return {
    results: [],
    stars: 0,
    ...readRewardState(prev),
  };
}
