/**
 * In-browser replacement for spell-a-pet's Go JSON API (no server required).
 */
import { buildRounds, getCharacters, roundView, checkRound } from './content.js';

let cacheDate = '';
let cacheLevel = '';
/** @type {Array<object>} */
let fullRounds = [];

async function ensureRounds(level) {
  const { hkDateString } = await import('../daily.js');
  const { normalizeLevel, getLevel } = await import('../words.js');
  const d = hkDateString();
  const lv = normalizeLevel(level || getLevel());
  if (cacheDate !== d || cacheLevel !== lv || !fullRounds.length) {
    fullRounds = await buildRounds(d, lv);
    cacheDate = d;
    cacheLevel = lv;
  }
}

export function clearRoundsCache() {
  cacheDate = '';
  cacheLevel = '';
  fullRounds = [];
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const api = {
  characters: async () => getCharacters(),
  rounds: async (level) => {
    await ensureRounds(level);
    return fullRounds.map(roundView);
  },
  check: async (id, answer, attempt) => {
    await ensureRounds();
    const round = fullRounds.find((r) => r.id === id);
    if (!round) throw new ApiError(404, 'round not found');
    return checkRound(round, answer, attempt);
  },
  metaForRoundIndex(index) {
    const r = fullRounds[index];
    return r
      ? { word: r._word, wordId: r._wordId, imageUrl: r._imageUrl || '', level: r._level || cacheLevel }
      : { word: '', wordId: '', imageUrl: '', level: cacheLevel };
  },
  /** Image URLs for the current day's rounds (for the share card). */
  sharePhotos() {
    return fullRounds.map((r) => ({
      imageUrl: r._imageUrl || '',
      thumbUrl: r._thumbUrl || r._imageUrl || '',
    }));
  },
};
