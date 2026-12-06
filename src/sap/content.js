/**
 * Client-side spelling content from 3dspelling / p5english daily puzzles.
 */

const CHARACTERS = [
  { id: 'bear', name: 'Bear', defaultName: 'Mochi', tagline: 'Cuddly and calm', color: '#b9824f' },
  { id: 'cat', name: 'Cat', defaultName: 'Miso', tagline: 'Curious and playful', color: '#f6a04d' },
  { id: 'penguin', name: 'Penguin', defaultName: 'Pip', tagline: 'Cool and cheerful', color: '#4f9bd9' },
  { id: 'rabbit', name: 'Rabbit', defaultName: 'Bunbun', tagline: 'Bouncy and sweet', color: '#f08fb0' },
];

const MAX_ATTEMPTS = 2;

function blankExampleSentence(example, word) {
  const ex = String(example || '');
  const w = String(word || '').trim();
  if (!ex || !w) return ex;
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\b' + escaped + '\\b', 'gi');
  return ex.replace(re, (matched) => '_'.repeat(matched.length));
}

function patternFromMask(mask) {
  return mask.map((ch) => (ch === null ? '_' : ch)).join('');
}

function normalizeAnswer(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** @returns {Promise<Array<object>>} full round records including _word, _wordId */
export async function buildRounds(dateStr) {
  // Words JSON is large — load it only when rounds are needed, not in the entry chunk.
  const { hkDateString, pickDailyWords, buildPuzzle, DAILY_ROUNDS } = await import('../daily.js');
  const day = dateStr || hkDateString();
  const words = pickDailyWords(day);
  return words.slice(0, DAILY_ROUNDS).map((entry, roundIndex) => {
    const puzzle = buildPuzzle(entry, day, roundIndex);
    return {
      id: roundIndex + 1,
      pattern: patternFromMask(puzzle.mask),
      blanks: puzzle.blanks.length,
      sentence: String(puzzle.example || ''),
      sentenceBlank: blankExampleSentence(puzzle.example, puzzle.word),
      hint: String(puzzle.zh || ''),
      _word: puzzle.word,
      _wordId: puzzle.id || puzzle.word,
    };
  });
}

export function getCharacters() {
  return CHARACTERS.map((c) => ({ ...c }));
}

export function roundView(round) {
  const { _word, _wordId, ...view } = round;
  void _word;
  void _wordId;
  return view;
}

/** Grades one attempt (same rules as spell-a-pet Go backend). */
export function checkRound(round, answer, attempt) {
  const att = Math.max(1, Number(attempt) || 1);
  const missing = [];
  for (let i = 0; i < round.pattern.length; i++) {
    if (round.pattern[i] === '_') missing.push((round._word[i] || '').toLowerCase());
  }
  const got = normalizeAnswer(answer).split('');

  const wrongIndexes = [];
  for (let i = 0; i < Math.max(missing.length, got.length); i++) {
    if (missing[i] !== got[i]) wrongIndexes.push(i);
  }
  const correct = wrongIndexes.length === 0 && got.length === missing.length;

  if (correct) {
    return { correct: true, attempt: att, word: round._word };
  }
  if (att >= MAX_ATTEMPTS) {
    return { correct: false, attempt: att, wrongIndexes, word: round._word, revealed: true };
  }
  return { correct: false, attempt: att, wrongIndexes };
}
