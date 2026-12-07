/**
 * Primary 1–6 word banks (merged from p1english…p6english).
 * Only one level is loaded at a time so the first paint stays light.
 */

export const LEVELS = [
  { id: 'p1', label: 'P1', zh: '小一', primary: 1 },
  { id: 'p2', label: 'P2', zh: '小二', primary: 2 },
  { id: 'p3', label: 'P3', zh: '小三', primary: 3 },
  { id: 'p4', label: 'P4', zh: '小四', primary: 4 },
  { id: 'p5', label: 'P5', zh: '小五', primary: 5 },
  { id: 'p6', label: 'P6', zh: '小六', primary: 6 },
];

const LEVEL_IDS = new Set(LEVELS.map((l) => l.id));

/** @type {Record<string, () => Promise<{ default: any }>>} */
const LOADERS = {
  p1: () => import('./words/p1.json'),
  p2: () => import('./words/p2.json'),
  p3: () => import('./words/p3.json'),
  p4: () => import('./words/p4.json'),
  p5: () => import('./words/p5.json'),
  p6: () => import('./words/p6.json'),
};

/** @type {string} */
let currentLevel = 'p5';
/** @type {Array<object>} */
let WORDS = [];
const byId = new Map();

export function normalizeLevel(level) {
  const raw = String(level || '')
    .trim()
    .toLowerCase();
  if (LEVEL_IDS.has(raw)) return raw;
  const n = Number(raw.replace(/^p/, ''));
  if (n >= 1 && n <= 6) return `p${n}`;
  return 'p5';
}

export function getLevel() {
  return currentLevel;
}

export function levelInfo(level = currentLevel) {
  const id = normalizeLevel(level);
  return LEVELS.find((l) => l.id === id) || LEVELS[4];
}

function rebuildIndex(list) {
  byId.clear();
  for (const w of list) {
    if (w?.id || w?.word) byId.set(w.id || w.word, w);
  }
}

/**
 * Load (or reuse) one level's word list. Safe to call repeatedly.
 * @param {string} level
 */
export async function loadLevel(level) {
  const id = normalizeLevel(level);
  if (id === currentLevel && WORDS.length) return WORDS;
  const mod = await LOADERS[id]();
  const data = mod && (mod.default ?? mod);
  WORDS = Array.isArray(data) ? data : [];
  currentLevel = id;
  rebuildIndex(WORDS);
  return WORDS;
}

export function getWords() {
  return WORDS;
}

export function getWord(id) {
  return byId.get(id) || null;
}

/** Commons-allowed mobile thumb width (see https://w.wiki/GHai). */
const THUMB_WIDTH = 500;

/**
 * Rewrite Wikimedia Commons originals / large thumbs to a mobile-sized thumb URL.
 * Leaves non-Commons URLs unchanged.
 */
export function toMobileThumb(absoluteUrl, width = THUMB_WIDTH) {
  if (!absoluteUrl) return '';
  let u;
  try {
    u = new URL(absoluteUrl);
  } catch {
    return absoluteUrl;
  }
  const host = u.hostname.toLowerCase();
  if (host !== 'upload.wikimedia.org' && host !== 'thumb.wikimedia.org') {
    return absoluteUrl;
  }
  u.search = '';
  u.hash = '';
  const path = u.pathname;

  const thumbMatch = path.match(
    /^\/wikipedia\/([^/]+)\/thumb\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)\/((?:lossy-page\d+-)?\d+px-.+)$/i,
  );
  if (thumbMatch) {
    const [, wiki, a, ab, fname, thumbfile] = thumbMatch;
    const resized = thumbfile.replace(/\d+px-/, `${width}px-`);
    return `https://upload.wikimedia.org/wikipedia/${wiki}/thumb/${a}/${ab}/${fname}/${resized}`;
  }

  const origMatch = path.match(
    /^\/wikipedia\/([^/]+)\/(?!thumb\/)([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i,
  );
  if (origMatch) {
    const [, wiki, a, ab, fname] = origMatch;
    return `https://upload.wikimedia.org/wikipedia/${wiki}/thumb/${a}/${ab}/${fname}/${width}px-${fname}`;
  }
  return absoluteUrl;
}

function collectRawUrls(entry) {
  if (!entry) return [];
  const list = [];
  if (Array.isArray(entry.imageUrls) && entry.imageUrls.length) {
    list.push(...entry.imageUrls);
  }
  if (entry.thumbUrl) list.unshift(entry.thumbUrl);
  if (entry.imageUrl) list.unshift(entry.imageUrl);
  return list.filter(Boolean);
}

/** Prefer entries with images for daily pool. */
export function imageablePool() {
  const withImg = WORDS.filter((w) => w?.imageUrl || (Array.isArray(w?.imageUrls) && w.imageUrls.length));
  return withImg.length >= 10 ? withImg : WORDS;
}

/**
 * All displayable image URLs for a word (2–4 preferred), normalized to mobile thumbs.
 */
export function displayImages(entry) {
  if (!entry) return { urls: [], credits: [], imageUrl: '', thumbUrl: '', credit: '' };
  const raw = collectRawUrls(entry);
  const seen = new Set();
  const urls = [];
  for (const u of raw) {
    const n = toMobileThumb(u);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    urls.push(n);
    if (urls.length >= 4) break;
  }
  const creditsRaw = Array.isArray(entry.imageCredits) && entry.imageCredits.length
    ? entry.imageCredits
    : entry.imageCredit
      ? [entry.imageCredit]
      : [];
  const credits = urls.map((_, i) => creditsRaw[i] || creditsRaw[0] || '');
  return {
    urls,
    credits,
    imageUrl: urls[0] || '',
    thumbUrl: urls[0] || '',
    credit: credits[0] || '',
  };
}

export function displayImage(entry) {
  return displayImages(entry);
}

/** Same-origin proxy URL for display / canvas. */
export function proxiedImageUrl(absoluteUrl) {
  if (!absoluteUrl) return '';
  try {
    const normalized = toMobileThumb(absoluteUrl);
    const u = new URL(
      normalized,
      typeof window !== 'undefined' ? window.location.origin : 'https://3dspelling.chanplanet.workers.dev',
    );
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return `/api/img?u=${encodeURIComponent(u.toString())}`;
  } catch {
    return '';
  }
}

// Back-compat named export used by older daily import sites.
export { WORDS };
