/**
 * In-browser replacement for spell-a-pet's Go JSON API (no server required).
 */
import { hkDateString } from '../daily.js';
import { buildRounds, getCharacters, roundView, checkRound } from './content.js';

let cacheDate = '';
/** @type {Array<import('./content.js').buildRounds extends () => infer R ? R : never>} */
let fullRounds = [];

function ensureRounds() {
  const d = hkDateString();
  if (cacheDate !== d || !fullRounds.length) {
    fullRounds = buildRounds(d);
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
    ensureRounds();
    return fullRounds.map(roundView);
  },
  check: async (id, answer, attempt) => {
    ensureRounds();
    const round = fullRounds.find((r) => r.id === id);
    if (!round) throw new ApiError(404, 'round not found');
    return checkRound(round, answer, attempt);
  },
  metaForRoundIndex(index) {
    ensureRounds();
    const r = fullRounds[index];
    return r ? { word: r._word, wordId: r._wordId } : { word: '', wordId: '' };
  },
};