import { t } from './i18n.js';

let speakAudio = null;
let speakSession = 0;
let speakPlayWait = null;
let autoSpeakToken = 0;

export function staticAudioUrl(kind, wordId, level) {
  const id = String(wordId || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (!id || (kind !== 'w' && kind !== 'e')) return '';
  const lv = String(level || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const folder = /^p[1-6]$/.test(lv) ? lv : 'p5';
  return `/audio/${folder}/${kind}/${id}.mp3`;
}

function stopSpeakAudio() {
  if (speakAudio) {
    try {
      speakAudio.onended = null;
      speakAudio.onerror = null;
      speakAudio.pause();
      speakAudio.removeAttribute('src');
      speakAudio.load?.();
    } catch {
      /* ignore */
    }
    speakAudio = null;
  }
  if (speakPlayWait) speakPlayWait({ stopped: true });
}

export function cancelAutoSpeak() {
  autoSpeakToken += 1;
  speakSession += 1;
  stopSpeakAudio();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function webSpeech(text) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) {
      resolve(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = 0.92;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  });
}

/**
 * Play audio URL or fall back to Web Speech API.
 * @param {{ silent?: boolean, audioUrl?: string, onToast?: (msg: string) => void }} opts
 */
export async function speakText(text, opts = {}) {
  const clean = String(text || '').trim();
  if (!clean && !opts.audioUrl) return false;
  const silent = !!opts.silent;
  const session = ++speakSession;
  stopSpeakAudio();

  let url = String(opts.audioUrl || '').trim();
  if (url) {
    try {
      const head = await fetch(url, { method: 'GET', cache: 'force-cache' });
      if (session !== speakSession) return false;
      if (!head.ok) url = '';
    } catch {
      url = '';
    }
  }

  if (url) {
    const audio = new Audio(url);
    speakAudio = audio;
    const playResult = await new Promise((resolve) => {
      let settled = false;
      const finish = (info) => {
        if (settled || speakPlayWait !== finish) return;
        settled = true;
        speakPlayWait = null;
        if (speakAudio === audio) speakAudio = null;
        resolve(info);
      };
      speakPlayWait = finish;
      audio.onended = () => finish({ ok: true });
      audio.onerror = () => finish({ ok: false, error: true });
      audio.play()?.catch((err) => finish({ ok: false, error: err }));
    });
    if (session !== speakSession || playResult.stopped) return false;
    if (playResult.ok) return true;
  }

  if (!clean) return false;
  const spoke = await webSpeech(clean);
  if (session !== speakSession) return false;
  if (!spoke && !silent) opts.onToast?.(t('speakFail'));
  return spoke;
}

/** Word then example (1s gap), same flow as p5english auto-speak. */
export async function autoSpeakSequence(puzzle, guards) {
  if (!puzzle || guards.revealed?.() || guards.view?.() !== 'play') return;
  const token = ++autoSpeakToken;
  const word = String(puzzle.word || '').trim();
  const example = String(puzzle.example || '').trim();
  const id = puzzle.id || puzzle.word;
  if (!word) return;

  const played = await speakText(word, {
    silent: true,
    audioUrl: staticAudioUrl('w', id),
  });
  if (token !== autoSpeakToken || !played) return;
  if (!example) return;
  await sleep(1000);
  if (token !== autoSpeakToken) return;
  if (guards.revealed?.() || guards.view?.() !== 'play') return;
  await speakText(example, {
    silent: true,
    audioUrl: staticAudioUrl('e', id),
  });
}

export function speakWord(word, wordId, onToast) {
  autoSpeakToken += 1;
  return speakText(word, { audioUrl: staticAudioUrl('w', wordId || word), onToast });
}

export function speakExample(sentence, wordId, onToast) {
  autoSpeakToken += 1;
  return speakText(sentence, { audioUrl: staticAudioUrl('e', wordId), onToast });
}