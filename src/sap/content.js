/**
 * Client-side spelling content from 3dspelling / p5english daily puzzles.
 */

const CHARACTERS = [
  { id: 'bear', name: 'Bear', defaultName: 'Mochi', tagline: 'Cuddly and calm', color: '#b9824f' },
  { id: 'cat', name: 'Cat', defaultName: 'Miso', tagline: 'Curious and playful', color: '#f6a04d' },
  { id: 'penguin', name: 'Penguin', defaultName: 'Pip', tagline: 'Cool and cheerful', color: '#4f9bd9' },
  { id: 'rabbit', name: 'Rabbit', defaultName: 'Bunbun', tagline: 'Bouncy and sweet', color: '#f08fb0' },
  { id: 'chicken', name: 'Chicken', defaultName: 'Nugget', tagline: 'Cheerful and peckish', color: '#f2b632' },
  { id: 'dog', name: 'Dog', defaultName: 'Biscuit', tagline: 'Loyal and bouncy', color: '#ef6f6c' },
];

const MAX_ATTEMPTS = 1;

/**
 * p5english mid-size (Unsplash "regular", typically w=1080).
 * Not the thumbnail (thumbUrl, w=400) and not a raw/full original.
 */
function midSizeImageUrl(entry) {
  const raw =
    (entry && entry.imageUrl) ||
    (entry && Array.isArray(entry.imageUrls) && entry.imageUrls[0]) ||
    '';
  if (raw) return unsplashWidth(raw, 1080) || String(raw);
  const thumb = (entry && entry.thumbUrl) || '';
  return thumb ? unsplashWidth(thumb, 1080) || String(thumb) : '';
}

function unsplashWidth(url, width) {
  try {
    const u = new URL(url);
    if (!/unsplash\.com$/i.test(u.hostname) && !u.hostname.endsWith('.unsplash.com')) return url;
    u.searchParams.set('w', String(width));
    return u.toString();
  } catch {
    return url;
  }
}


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
export async function buildRounds(dateStr, level) {
  // Words JSON is large — load only the chosen Primary level when rounds are needed.
  const { hkDateString, pickDailyWords, buildPuzzle, DAILY_ROUNDS } = await import('../daily.js');
  const { loadLevel, normalizeLevel, getLevel } = await import('../words.js');
  const day = dateStr || hkDateString();
  const lv = normalizeLevel(level || getLevel());
  await loadLevel(lv);
  const words = pickDailyWords(day, lv);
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
      _level: lv,
      _imageUrl: midSizeImageUrl(entry),
      _thumbUrl: String(entry.thumbUrl || entry.imageUrl || ''),
    };
  });
}

export function getCharacters() {
  return CHARACTERS.map((c) => ({ ...c }));
}

export function roundView(round) {
  const { _word, _wordId, _imageUrl, _thumbUrl, ...view } = round;
  void _word;
  void _wordId;
  void _thumbUrl;
  return { ...view, imageUrl: _imageUrl || '' };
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
