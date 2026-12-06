/**
 * In-browser replacement for spell-a-pet's Go JSON API (no server required).
 */
import { buildRounds, getCharacters, roundView, checkRound } from './content.js';

let cacheDate = '';
/** @type {Array<object>} */
let fullRounds = [];

async function ensureRounds() {
  const { hkDateString } = await import('../daily.js');
  const d = hkDateString();
  if (cacheDate !== d || !fullRounds.length) {
    fullRounds = await buildRounds(d);
    cacheDate = d;
  }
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
  rounds: async () => {
    await ensureRounds();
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
    return r ? { word: r._word, wordId: r._wordId, imageUrl: r._imageUrl || '' } : { word: '', wordId: '', imageUrl: '' };
  },
  /** Image URLs for the current day's rounds (for the share card). */
  sharePhotos() {
    return fullRounds.map((r) => ({
      imageUrl: r._imageUrl || '',
      thumbUrl: r._thumbUrl || r._imageUrl || '',
    }));
  },
};
