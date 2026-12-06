import { t } from './i18n.js';
import {
  DAILY_ROUNDS,
  hkDateString,
  pickDailyWords,
  buildPuzzle,
  readProgress,
  saveProgress,
  readDailyDone,
  saveDailyDone,
  clearProgress,
  resetToday,
  readPetChoice,
  savePetChoice,
} from './daily.js';
import { PetScene } from './pet-scene.js';
import {
  renderHome,
  renderPlayView,
  renderEnd,
  renderGameOver,
  renderSlots,
} from './ui.js';
import { cancelAutoSpeak, autoSpeakSequence, speakWord, speakExample } from './speech.js';

const MAX_HEARTS = 8;
const hud = document.getElementById('hud');
const datePill = document.getElementById('datePill');
const canvas = document.getElementById('pet-canvas');

const state = {
  dateStr: hkDateString(),
  words: [],
  puzzles: [],
  index: 0,
  answers: [],
  results: [],
  hearts: MAX_HEARTS,
  streak: 0,
  gameOver: false,
  draft: [],
  activeBlank: 0,
  revealed: false,
  lastCorrect: false,
  slotPicked: false,
  view: 'home',
  pet: readPetChoice(),
};

let scene = null;
let autoSpokeIndex = -1;

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function ensureDaily() {
  state.dateStr = hkDateString();
  datePill.textContent = state.dateStr;
  const picked = pickDailyWords(state.dateStr);
  state.words = picked;
  state.puzzles = picked.map((w, i) => buildPuzzle(w, state.dateStr, i));
}

function loadOrResetProgress() {
  const done = readDailyDone(state.dateStr);
  if (done && !done.go) {
    state.results = done.p;
    state.index = DAILY_ROUNDS;
    return 'done';
  }
  if (done?.go) {
    state.results = done.p;
    state.gameOver = true;
    return 'gameover';
  }
  const prog = readProgress(state.dateStr);
  if (prog?.gameOver) {
    state.index = prog.index;
    state.answers = prog.answers;
    state.results = prog.results;
    state.hearts = 0;
    state.streak = prog.streak || 0;
    state.gameOver = true;
    return 'gameover';
  }
  if (prog && prog.index < DAILY_ROUNDS) {
    state.index = prog.index;
    state.answers = prog.answers;
    state.results = prog.results;
    state.hearts = Number.isFinite(prog.hearts) ? prog.hearts : MAX_HEARTS;
    state.streak = prog.streak || 0;
    state.gameOver = false;
    return 'continue';
  }
  state.index = 0;
  state.answers = [];
  state.results = [];
  state.hearts = MAX_HEARTS;
  state.streak = 0;
  state.gameOver = false;
  return 'fresh';
}

function persist() {
  saveProgress(state.dateStr, {
    index: state.index,
    answers: state.answers,
    results: state.results,
    hearts: state.hearts,
    streak: state.streak,
    gameOver: state.gameOver,
    startedAt: Date.now(),
  });
}

function currentPuzzle() {
  return state.puzzles[state.index] || null;
}

function initDraft(puzzle) {
  state.draft = (puzzle?.blanks || []).map(() => '');
  state.activeBlank = 0;
  state.revealed = false;
  state.slotPicked = false;
  state.lastCorrect = false;
}

function assembledAnswer(puzzle) {
  const chars = puzzle.word.split('');
  puzzle.blanks.forEach((bi, di) => {
    const typed = (state.draft[di] || '').toLowerCase();
    chars[bi] = typed;
  });
  return chars.join('');
}

function queueAutoSpeak() {
  const puzzle = currentPuzzle();
  if (!puzzle || state.revealed || state.view !== 'play') return;
  if (autoSpokeIndex === state.index) return;
  autoSpokeIndex = state.index;
  setTimeout(() => {
    if (state.view !== 'play' || state.revealed) return;
    autoSpeakSequence(puzzle, {
      revealed: () => state.revealed,
      view: () => state.view,
    });
  }, 300);
}

function bindPetPicker() {
  hud.querySelectorAll('[data-pet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pet;
      state.pet = id;
      savePetChoice(id);
      scene?.setPet(id);
      hud.querySelectorAll('.pet-btn').forEach((b) => b.classList.toggle('active', b.dataset.pet === id));
    });
  });
  hud.querySelector('[data-act="rotate-pet"]')?.addEventListener('click', () => {
    const next = scene?.cyclePet(1) || state.pet;
    state.pet = next;
    savePetChoice(next);
    render();
  });
}

function render() {
  if (state.view === 'home') {
    cancelAutoSpeak();
    const status = loadOrResetProgress();
    hud.innerHTML = renderHome(state, status);
    bindPetPicker();
    hud.querySelector('[data-act="play"]')?.addEventListener('click', () => startPlay());
    hud.querySelector('[data-act="continue"]')?.addEventListener('click', () => startPlay());
    hud.querySelector('[data-act="review"]')?.addEventListener('click', () => showEnd(false));
    hud.querySelector('[data-act="gameover"]')?.addEventListener('click', () => showGameOver());
    hud.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      if (window.confirm(t('resetConfirm'))) {
        resetToday(state.dateStr);
        toast(t('resetDone'));
        render();
      }
    });
    scene?.setIdle();
    return;
  }

  if (state.view === 'play') {
    const puzzle = currentPuzzle();
    if (!puzzle) {
      showEnd(true);
      return;
    }
    hud.innerHTML = renderPlayView(state, puzzle, state.pet);
    bindPetPicker();
    bindPlayHandlers();
    return;
  }

  if (state.view === 'end') {
    const score = state.results.filter(Boolean).length;
    hud.innerHTML = renderEnd(state, score);
    hud.querySelector('[data-act="home"]')?.addEventListener('click', () => {
      state.view = 'home';
      render();
    });
    scene?.setIdle();
    return;
  }

  if (state.view === 'gameover') {
    const score = state.results.filter(Boolean).length;
    hud.innerHTML = renderGameOver(state, score);
    hud.querySelector('[data-act="home"]')?.addEventListener('click', () => {
      state.view = 'home';
      render();
    });
    scene?.playWrong();
  }
}

function bindPlayHandlers() {
  const puzzle = currentPuzzle();
  hud.querySelector('[data-act="speak"]')?.addEventListener('click', () => {
    const p = currentPuzzle();
    if (p) speakWord(p.word, p.id || p.word, toast);
  });
  hud.querySelector('[data-act="speak-example"]')?.addEventListener('click', () => {
    const p = currentPuzzle();
    if (p?.example) speakExample(p.example, p.id || p.word, toast);
  });

  if (!state.revealed) {
    hud.querySelectorAll('.slot.blank').forEach((el) => {
      el.addEventListener('click', () => {
        const di = Number(el.dataset.di);
        if (Number.isNaN(di)) return;
        state.activeBlank = di;
        state.slotPicked = true;
        updateSlotsDom();
      });
    });
    hud.querySelectorAll('.kbd-key').forEach((btn) => {
      btn.addEventListener('click', () => onKey(btn.dataset.key));
    });
    hud.querySelector('[data-act="check"]')?.addEventListener('click', onCheck);
    document.onkeydown = onPhysicalKey;
  } else {
    document.onkeydown = null;
    hud.querySelector('[data-act="next"]')?.addEventListener('click', onNext);
  }

  if (!state.revealed && autoSpokeIndex !== state.index) {
    queueAutoSpeak();
  }
}

function updateSlotsDom() {
  const puzzle = currentPuzzle();
  if (!puzzle || state.revealed) return;
  const slots = hud.querySelector('#slots');
  if (!slots) return;
  slots.innerHTML = renderSlots(puzzle, state, 'input');
  hud.querySelectorAll('.slot.blank').forEach((el) => {
    el.addEventListener('click', () => {
      const di = Number(el.dataset.di);
      if (Number.isNaN(di)) return;
      state.activeBlank = di;
      state.slotPicked = true;
      updateSlotsDom();
    });
  });
}

function onKey(key) {
  const puzzle = currentPuzzle();
  if (!puzzle || state.revealed) return;
  if (key === 'clear') {
    state.draft = puzzle.blanks.map(() => '');
    state.activeBlank = 0;
    state.slotPicked = false;
    updateSlotsDom();
    return;
  }
  if (key === 'back') {
    if (state.draft[state.activeBlank]) state.draft[state.activeBlank] = '';
    else if (state.activeBlank > 0) {
      state.activeBlank -= 1;
      state.draft[state.activeBlank] = '';
    }
    state.slotPicked = false;
    updateSlotsDom();
    return;
  }
  if (/^[a-z]$/.test(key)) {
    const complete = state.draft.length === puzzle.blanks.length && !state.draft.some((x) => !x);
    if (complete && !state.slotPicked) return;
    state.draft[state.activeBlank] = key;
    state.slotPicked = false;
    const after = state.draft.findIndex((x, i) => i > state.activeBlank && !x);
    const firstEmpty = state.draft.findIndex((x) => !x);
    if (after >= 0) state.activeBlank = after;
    else if (firstEmpty >= 0) state.activeBlank = firstEmpty;
    updateSlotsDom();
  }
}

function onPhysicalKey(ev) {
  if (state.view !== 'play' || state.revealed) return;
  const k = ev.key;
  if (k === 'Backspace') {
    ev.preventDefault();
    onKey('back');
  } else if (k.length === 1 && /[a-zA-Z]/.test(k)) {
    onKey(k.toLowerCase());
  } else if (k === 'Enter') {
    onCheck();
  }
}

function onCheck() {
  const puzzle = currentPuzzle();
  if (!puzzle) return;
  if (state.draft.some((x) => !x)) {
    toast('請填晒所有空格先～');
    return;
  }
  cancelAutoSpeak();
  const ans = assembledAnswer(puzzle);
  const ok = ans.toLowerCase() === puzzle.word.toLowerCase();
  state.answers[state.index] = ans;
  state.results[state.index] = ok ? 1 : 0;
  state.lastCorrect = ok;
  if (ok) {
    state.streak += 1;
    scene?.playCorrect();
  } else {
    state.streak = 0;
    state.hearts = Math.max(0, state.hearts - 1);
    scene?.playWrong();
  }
  state.revealed = true;
  persist();
  render();
}

function onNext() {
  cancelAutoSpeak();
  if (state.hearts <= 0 && state.revealed && !state.lastCorrect) {
    finalizeGameOver();
    showGameOver();
    return;
  }
  state.index += 1;
  persist();
  if (state.index >= DAILY_ROUNDS) {
    const score = state.results.filter(Boolean).length;
    saveDailyDone(state.dateStr, { sc: score, p: state.results, n: DAILY_ROUNDS });
    clearProgress(state.dateStr);
    showEnd(true);
    return;
  }
  autoSpokeIndex = -1;
  initDraft(currentPuzzle());
  scene?.setIdle();
  render();
}

function finalizeGameOver() {
  state.gameOver = true;
  state.hearts = 0;
  while (state.results.length < DAILY_ROUNDS) state.results.push(0);
  const score = state.results.filter(Boolean).length;
  saveDailyDone(state.dateStr, { sc: score, p: state.results, n: DAILY_ROUNDS, go: true });
  clearProgress(state.dateStr);
}

function startPlay(fromContinue = false) {
  ensureDaily();
  if (!fromContinue) {
    const status = loadOrResetProgress();
    if (status === 'fresh') {
      state.index = 0;
      state.results = [];
      state.hearts = MAX_HEARTS;
      state.streak = 0;
    }
  }
  state.view = 'play';
  if (!currentPuzzle()) return;
  if (!fromContinue || !state.draft.length) initDraft(currentPuzzle());
  autoSpokeIndex = -1;
  scene?.setIdle();
  render();
}

function showEnd(justFinished) {
  state.view = 'end';
  if (justFinished) scene?.playCorrect();
  render();
}

function showGameOver() {
  state.view = 'gameover';
  if (!state.gameOver) finalizeGameOver();
  render();
}

function boot() {
  ensureDaily();
  scene = new PetScene(canvas);
  scene.setPet(state.pet);
  state.view = 'home';
  render();
}

boot();