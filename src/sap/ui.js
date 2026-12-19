// Everything that lives in the DOM: screens, the pet status bar, the spelling
// panel and the pet's speech bubble. The 3D side of the game calls into this
// class; it calls back through the `handlers` object for user actions.

import { shouldAcceptLetter } from './typing.js';

const $ = (selector) => document.querySelector(selector);

const STAR_TITLES = { 3: 'Correct first try', 2: 'Correct second try', 1: 'Revealed' };

/**
 * True on phones and tablets, where the on-screen keyboard replaces the
 * device's own keyboard (which would cover the word and shove the page
 * around). Add ?keys=1 or ?keys=0 to the address to force either mode.
 */
function wantsOnScreenKeys() {
  const forced = new URLSearchParams(window.location.search).get('keys');
  if (forced === '1') return true;
  if (forced === '0') return false;
  if (!window.matchMedia) return false;
  const mq = window.matchMedia.bind(window);
  // Touch is the main way of using the device (phones, tablets, even with a
  // mouse or trackpad attached), or it is the only pointer there is.
  return mq('(pointer: coarse)').matches || (mq('(any-pointer: coarse)').matches && !mq('(any-pointer: fine)').matches);
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.el = {
      loading: $('#loading'),
      stageLoading: $('#stageLoading'),
      title: $('#title'),
      titleHead: $('.title-head'),
      titleFoot: $('.title-foot'),
      levelPicker: $('#levelPicker'),
      eggChoices: $('#eggChoices'),
      btnContinue: $('#btnContinue'),
      naming: $('#naming'),
      nameCard: $('.name-card'),
      nameForm: $('#nameForm'),
      nameTitle: $('#nameTitle'),
      nameInput: $('#petNameInput'),
      hud: $('#hud'),
      petIcon: $('#petIcon'),
      petName: $('#petName'),
      treats: $('#treats'),
      stars: $('#stars'),
      btnSound: $('#btnSound'),
      btnWeather: $('#btnWeather'),
      btnWeatherTitle: $('#btnWeatherTitle'),
      weatherMenu: $('#weatherMenu'),
      btnFeed: $('#btnFeed'),
      btnPlay: $('#btnPlay'),
      btnRest: $('#btnRest'),
      panel: $('#panel'),
      roundNo: $('#roundNo'),
      roundTotal: $('#roundTotal'),
      dots: $('#dots'),
      word: $('#word'),
      roundPic: $('#roundPic'),
      roundPicImg: $('#roundPicImg'),
      sentence: $('#sentence'),
      btnWord: $('#btnWord'),
      btnSentence: $('#btnSentence'),
      btnHint: $('#btnHint'),
      hint: $('#hint'),
      feedback: $('#feedback'),
      btnCheck: $('#btnCheck'),
      btnNext: $('#btnNext'),
      keys: $('#keys'),
      bubble: $('#bubble'),
      end: $('#end'),
      endCard: $('.end-card'),
      endTitle: $('#endTitle'),
      endScore: $('#endScore'),
      endStars: $('#endStars'),
      reviewBox: $('#reviewBox'),
      reviewList: $('#reviewList'),
      btnAgain: $('#btnAgain'),
      btnNewPet: $('#btnNewPet'),
      endCorrect: $('#endCorrect'),
      endGrid: $('#endGrid'),
      shareBox: $('#shareBox'),
      btnShare: $('#btnShare'),
      btnWhatsApp: $('#btnWhatsApp'),
      btnCopyShare: $('#btnCopyShare'),
      shareStatus: $('#shareStatus'),
    };
    this.inputs = [];
    this.bubbleTimer = 0;
    this.anchor = { x: 0, y: 0 };
    this.topLimit = 0; // bottom of the status bar, for the speech bubble

    // Touch devices type on the on-screen keyboard; the letter boxes are then
    // read-only and "selected" instead of focused, so the phone's keyboard
    // never opens and the page cannot be scrolled.
    this.touchMode = wantsOnScreenKeys();
    this.selected = 0;
    this.userMoved = false; // true once the player has picked a box themselves
    this.slotPicked = false; // true after a deliberate blank tap/click (allows overwrite)
    this.phase = 'input';
    this.isLast = false;
    document.body.classList.toggle('touch-keys', this.touchMode);
    this.buildKeys();
    this.applyLayout();
    this.buildWeather(handlers.weatherList || []);

    this.bind();
  }

  bind() {
    const { el, h } = this;

    el.eggChoices.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-id]');
      if (btn) h.onChooseEgg(btn.dataset.id);
    });
    el.btnContinue.addEventListener('click', () => h.onContinue());
    if (el.levelPicker) {
      el.levelPicker.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-level]');
        if (!btn || !h.onLevel) return;
        h.onLevel(btn.dataset.level);
      });
    }
    el.nameForm.addEventListener('submit', (e) => {
      e.preventDefault();
      h.onNamed(el.nameInput.value);
    });

    el.btnWord.addEventListener('click', () => h.onHearWord());
    el.btnSentence.addEventListener('click', () => h.onHearSentence());
    el.btnHint.addEventListener('click', () => h.onHint());
    el.btnCheck.addEventListener('click', () => h.onCheck());
    el.btnNext.addEventListener('click', () => h.onNext());

    el.btnFeed.addEventListener('click', () => h.onFeed());
    el.btnPlay.addEventListener('click', () => h.onPlay());
    el.btnRest.addEventListener('click', () => h.onRest());
    el.btnSound.addEventListener('click', () => h.onToggleSound());
    for (const button of [el.btnWeather, el.btnWeatherTitle]) {
      button.addEventListener('click', () => {
        if (h.onWeatherOpen && !h.onWeatherOpen()) {
          if (h.onWeatherLocked) h.onWeatherLocked();
          return;
        }
        this.toggleWeatherMenu(button);
      });
    }
    el.weatherMenu.addEventListener('click', (e) => {
      const option = e.target.closest('[data-weather]');
      if (!option) return;
      h.onWeather(option.dataset.weather);
      this.toggleWeatherMenu(null, false);
    });
    document.addEventListener('pointerdown', (e) => {
      if (el.weatherMenu.hidden || el.weatherMenu.contains(e.target) || e.target.closest('.weather-fab, #btnWeather')) return;
      this.toggleWeatherMenu(null, false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.toggleWeatherMenu(null, false);
    });

    el.btnAgain.addEventListener('click', () => h.onAgain());
    el.btnNewPet.addEventListener('click', () => h.onNewPet());
    el.btnShare.addEventListener('click', () => h.onShare && h.onShare());
    el.btnWhatsApp.addEventListener('click', () => h.onWhatsApp && h.onWhatsApp());
    el.btnCopyShare.addEventListener('click', () => h.onCopyShare && h.onCopyShare());

    el.word.addEventListener('input', (e) => this.onInput(e));
    el.word.addEventListener('keydown', (e) => this.onKeydown(e));
    el.word.addEventListener('focusin', (e) => {
      if (!e.target.matches('input')) return;
      if (this.touchMode) e.target.blur();
      else e.target.select();
    });
    el.word.addEventListener('paste', (e) => this.onPaste(e));

    // Touch mode: a tap selects a letter box. Focus and scrolling are
    // suppressed in every way a browser might try to start them.
    const noFocus = (e) => {
      if (this.touchMode) e.preventDefault();
    };
    el.word.addEventListener('mousedown', (e) => {
      noFocus(e);
      if (this.touchMode || this.phase !== 'input') return;
      const tile = e.target.closest('.tile.blank');
      if (!tile) return;
      // Desktop click on a box: allow overwrite when the board is already full.
      this.slotPicked = true;
      this.userMoved = true;
    });
    el.word.addEventListener('touchstart', noFocus, { passive: false });
    el.word.addEventListener('pointerdown', (e) => {
      if (!this.touchMode || this.phase !== 'input') return;
      const tile = e.target.closest('.tile.blank');
      if (!tile) return;
      e.preventDefault();
      this.selectBlank(this.inputs.indexOf(tile.firstElementChild), true);
    });

    // Enter checks or moves on, unless the user is on a button (where Enter
    // already means "click me").
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.repeat) return;
      const tag = e.target.tagName;
      if (tag === 'BUTTON' || (tag === 'INPUT' && !e.target.closest('#word'))) return;
      e.preventDefault();
      h.onEnter();
    });

    window.addEventListener('resize', () => this.applyLayout());
  }

  // ---- layout ------------------------------------------------------------

  /**
   * Chooses the page layout: the compact one for narrow windows and all
   * touch devices, plus a sideways variant for phones held in landscape.
   */
  applyLayout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const compact = w <= 860 || this.touchMode;
    const landscape = this.touchMode && w > h * 1.25 && h < 540;
    document.body.classList.toggle('compact', compact);
    document.body.classList.toggle('landscape', landscape);
    document.body.classList.toggle('short', compact && h < 700);
    // Reserve the height of the on-screen keyboard below the panel.
    const keys = this.touchMode && !this.el.keys.hidden ? this.el.keys.offsetHeight : 0;
    document.documentElement.style.setProperty('--keys', `${keys}px`);
  }

  // ---- on-screen keyboard ------------------------------------------------

  buildKeys() {
    const { keys } = this.el;
    const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    const makeKey = (label, key, className = 'key') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = className;
      b.dataset.key = key;
      b.textContent = label;
      return b;
    };

    rows.forEach((letters, r) => {
      const row = document.createElement('div');
      row.className = 'keys-row';
      for (const ch of letters) row.append(makeKey(ch, ch));
      if (r === rows.length - 1) {
        const back = makeKey('⌫', 'Backspace', 'key key--wide');
        back.setAttribute('aria-label', 'Backspace');
        row.append(back);
      }
      keys.append(row);
    });

    const last = document.createElement('div');
    last.className = 'keys-row';
    this.keyAction = makeKey('Check ✓', 'Action', 'btn btn-primary keys-action');
    last.append(this.keyAction);
    keys.append(last);

    keys.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.key === 'Action') this.h.onEnter();
      else if (b.dataset.key === 'Backspace') this.pressBackspace();
      else this.pressKey(b.dataset.key);
    });
  }

  /** Types a letter into the selected box, then moves to the next empty one. */
  pressKey(ch) {
    if (this.phase !== 'input') return;
    // p5english: once every box is filled, ignore accidental extra keys unless
    // the player just tapped a slot to replace that letter.
    const values = this.inputs.map((input) => input.value);
    if (!shouldAcceptLetter({ values, slotPicked: this.slotPicked })) return;
    this.userMoved = true;
    const input = this.inputs[this.selected];
    if (!input) return;
    input.value = ch;
    input.parentElement.classList.remove('ok', 'bad');
    this.slotPicked = false;
    this.h.onType();
    if (navigator.vibrate) navigator.vibrate(8);

    const n = this.inputs.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.selected + k) % n;
      if (!this.inputs[i].value) {
        this.selectBlank(i);
        return;
      }
    }
  }

  pressBackspace() {
    if (this.phase !== 'input') return;
    this.userMoved = true;
    const n = this.inputs.length;
    let i = this.selected;
    if (!this.inputs[i].value) {
      // Nothing here: step back to the previous box that has a letter.
      for (let k = 1; k < n; k++) {
        const j = (i - k + n) % n;
        if (this.inputs[j].value) {
          i = j;
          break;
        }
      }
    }
    this.inputs[i].value = '';
    this.inputs[i].parentElement.classList.remove('ok', 'bad');
    this.slotPicked = false;
    this.selectBlank(i);
    this.h.onType();
  }

  /** Marks one letter box as the one the next key press goes into. */
  selectBlank(index, byUser = false) {
    if (index < 0 || index >= this.inputs.length) return;
    if (byUser) {
      this.userMoved = true;
      // Deliberate pick: allow replacing this letter even when the board is full.
      this.slotPicked = true;
    }
    this.selected = index;
    this.inputs.forEach((input, i) => input.parentElement.classList.toggle('selected', i === index));
  }

  // ---- screens -----------------------------------------------------------

  hideLoading() {
    if (typeof window.__clearGameBoot === 'function') window.__clearGameBoot();
    this.el.loading.hidden = true;
  }

  /** Canvas-area loader — stays until the first WebGL frame is on screen. */
  showStageLoading(message) {
    const el = this.el.stageLoading;
    if (!el) return;
    if (message) {
      const strong = el.querySelector('strong');
      if (strong) strong.textContent = message;
    }
    el.hidden = false;
  }

  hideStageLoading() {
    if (typeof window.__clearStageLoading === 'function') window.__clearStageLoading();
    else if (this.el.stageLoading) this.el.stageLoading.hidden = true;
    window.__stageReady = true;
  }

  showError(title, detail) {
    showStartError(title, detail);
  }

  showTitle(characters, save, level = 'p5') {
    const { el } = this;
    this.setLevel(level);
    // Keep static egg buttons from index.html when the ids already match, so
    // refreshing the title after the bundle loads does not flicker the pick list.
    const existing = [...el.eggChoices.querySelectorAll('[data-id]')].map((b) => b.dataset.id).join(',');
    const next = characters.map((c) => c.id).join(',');
    if (existing !== next) {
      el.eggChoices.innerHTML = '';
      for (const c of characters) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'egg-btn';
        btn.dataset.id = c.id;
        btn.style.setProperty('--pet', c.color);
        btn.innerHTML = `
        <span class="egg-emoji" aria-hidden="true">${c.icon}</span>
        <span class="egg-name">${escapeHtml(c.name)}</span>
        <span class="egg-tag">${escapeHtml(c.tagline)}</span>`;
        btn.setAttribute('aria-label', `孵化${c.name}`);
        el.eggChoices.append(btn);
      }
    }
    const canContinue = save && save.index > 0 && save.index < save.total;
    el.btnContinue.hidden = !canContinue;
    if (canContinue) {
      const lv = /^p[1-6]$/.test(save.level) ? String(save.level).toUpperCase() : '';
      const levelBit = lv ? ` · ${lv}` : '';
      el.btnContinue.textContent = `Continue with ${save.petName} (round ${save.index + 1}${levelBit})`;
    }
    el.title.hidden = false;
    el.btnWeatherTitle.hidden = false;
  }

  setLevel(level) {
    const lv = String(level || 'p5').toLowerCase();
    const root = this.el.levelPicker;
    if (!root) return;
    for (const btn of root.querySelectorAll('[data-level]')) {
      const on = btn.dataset.level === lv;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.classList.toggle('level-btn--on', on);
    }
  }

  hideTitle() {
    this.el.title.hidden = true;
    this.el.btnWeatherTitle.hidden = true;
    this.toggleWeatherMenu(null, false);
    this.clearEggWaiting();
  }

  /** Light feedback while a cold-load pick waits for 3D eggs to finish streaming. */
  markEggWaiting(id) {
    const pick = this.el.title.querySelector('.pick');
    if (pick && !pick.dataset.prevText) {
      pick.dataset.prevText = pick.textContent;
      pick.textContent = '蛋準備緊…';
    }
    for (const btn of this.el.eggChoices.querySelectorAll('[data-id]')) {
      const on = btn.dataset.id === id;
      btn.classList.toggle('egg-btn--waiting', on);
      btn.setAttribute('aria-busy', on ? 'true' : 'false');
    }
  }

  clearEggWaiting() {
    const pick = this.el.title.querySelector('.pick');
    if (pick && pick.dataset.prevText) {
      pick.textContent = pick.dataset.prevText;
      delete pick.dataset.prevText;
    }
    for (const btn of this.el.eggChoices.querySelectorAll('[data-id]')) {
      btn.classList.remove('egg-btn--waiting');
      btn.removeAttribute('aria-busy');
    }
  }

  showNaming(character) {
    const { el } = this;
    el.nameTitle.textContent = `It's a ${character.name.toLowerCase()}!`;
    el.nameInput.value = character.defaultName;
    el.naming.hidden = false;
    setTimeout(() => {
      el.nameInput.focus();
      el.nameInput.select();
    }, 50);
  }

  hideNaming() {
    this.el.naming.hidden = true;
  }

  showGame({ name, icon, color }) {
    const { el } = this;
    document.documentElement.style.setProperty('--accent', color);
    document.documentElement.style.setProperty('--accent-dark', shade(color, -0.18));
    el.petIcon.textContent = icon;
    el.petName.textContent = name;
    el.hud.hidden = false;
    el.panel.hidden = false;
    el.keys.hidden = !this.touchMode;
    this.applyLayout();
  }

  hideGame() {
    this.el.panel.hidden = true;
    this.el.keys.hidden = true;
    this.applyLayout();
  }

  // ---- spelling panel ----------------------------------------------------

  setRound(index, total, round) {
    const { el } = this;
    el.roundNo.textContent = String(index + 1);
    el.roundTotal.textContent = String(total);
    this.isLast = index === total - 1;

    // Tiles: given letters are fixed, blanks are inputs.
    const letters = [...round.pattern];
    el.word.innerHTML = '';
    el.word.style.setProperty('--n', String(letters.length));
    this.inputs = [];
    letters.forEach((ch) => {
      const tile = document.createElement('div');
      if (ch === '_') {
        tile.className = 'tile blank';
        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = this.touchMode ? 'none' : 'text';
        input.autocapitalize = 'off';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.maxLength = 1;
        input.enterKeyHint = 'done';
        if (this.touchMode) {
          // Read-only boxes never raise the phone's keyboard.
          input.readOnly = true;
          input.tabIndex = -1;
        }
        input.setAttribute('aria-label', `Missing letter ${this.inputs.length + 1} of ${round.blanks}`);
        tile.append(input);
        this.inputs.push(input);
      } else {
        tile.className = 'tile given';
        tile.textContent = ch;
      }
      el.word.append(tile);
    });

    this.setRoundImage(round && round.imageUrl);

    this.sentenceBlank = round.sentenceBlank;
    this.renderSentence();
    el.hint.textContent = `Hint: ${round.hint}`;
    el.hint.hidden = true;
    this.setFeedback('', 'info');
    this.setPhase('input');
    this.userMoved = false;
    this.slotPicked = false;
    this.selectBlank(0);
  }

  /**
   * Mid-size question image (p5english Unsplash regular, w=1080) to the left
   * of the word tiles. Hidden when the word has no image or the load fails.
   */
  setRoundImage(url) {
    const { el } = this;
    const pic = el.roundPic;
    const img = el.roundPicImg;
    if (!pic || !img) return;
    img.onload = null;
    img.onerror = null;
    const raw = String(url || '').trim();
    if (!raw) {
      img.removeAttribute('src');
      pic.hidden = true;
      return;
    }
    const src = raw.startsWith('/api/img?') ? raw : `/api/img?u=${encodeURIComponent(raw)}`;
    pic.hidden = true;
    img.onerror = () => {
      img.removeAttribute('src');
      pic.hidden = true;
    };
    img.onload = () => {
      pic.hidden = false;
    };
    img.src = src;
  }

  /** Draws the example sentence, with the word hidden or shown. */
  renderSentence(word = '', missed = false) {
    // Keep the word and any punctuation right after it on the same line.
    const wrap = (inner) => (match, gapText, punct) => `<span class="keep">${inner(gapText)}${punct}</span>`;
    if (!word) {
      const gap = wrap((gapText) => `<span class="gap">${gapText}</span>`);
      this.el.sentence.innerHTML = escapeHtml(this.sentenceBlank).replace(/(_+)([.,!?;:]*)/, gap);
      return;
    }
    const answer = wrap(() => `<span class="answer${missed ? ' answer--missed' : ''}">${escapeHtml(word)}</span>`);
    this.el.sentence.innerHTML = escapeHtml(this.sentenceBlank).replace(/(_+)([.,!?;:]*)/, answer);
  }

  setDots(results, total, current) {
    const { el } = this;
    el.dots.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('i');
      const r = results[i];
      dot.className = 'dot';
      if (r) {
        dot.classList.add(`s${r.stars}`);
        dot.title = `${r.word}: ${STAR_TITLES[r.stars]}`;
      } else if (i === current) {
        dot.classList.add('current');
      }
      el.dots.append(dot);
    }
  }

  setPhase(phase) {
    const { el } = this;
    const input = phase === 'input';
    this.phase = phase;
    el.btnCheck.hidden = !input;
    el.btnNext.hidden = input;
    el.btnNext.textContent = phase === 'last' ? 'See my results ➜' : 'Next word ➜';
    if (this.keyAction) this.keyAction.textContent = input ? 'Check ✓' : el.btnNext.textContent;
    for (const i of this.inputs) i.disabled = !input;
    if (!input) this.inputs.forEach((i) => i.parentElement.classList.remove('selected'));
  }

  setFeedback(text, kind = 'info') {
    const { el } = this;
    el.feedback.textContent = text;
    el.feedback.className = `feedback feedback--${kind}`;
  }

  showHint(show = true) {
    this.el.hint.hidden = !show;
  }

  /** The letters the player typed, one per blank. */
  answer() {
    return this.inputs.map((i) => i.value.trim().toLowerCase());
  }

  /** Shakes the tiles that are still empty. */
  flagEmpty() {
    this.inputs.forEach((input) => {
      if (input.value) return;
      const tile = input.parentElement;
      tile.classList.remove('bad');
      void tile.offsetWidth; // restart the animation
      tile.classList.add('bad');
      setTimeout(() => tile.classList.remove('bad'), 450);
    });
  }

  /**
   * Shows the outcome of a wrong attempt: wrong letters flash red and are
   * cleared, right ones turn green and stay.
   */
  markWrong(wrongIndexes) {
    const wrong = new Set(wrongIndexes);
    this.inputs.forEach((input, i) => {
      const tile = input.parentElement;
      tile.classList.remove('ok', 'bad');
      if (wrong.has(i)) {
        void tile.offsetWidth;
        tile.classList.add('bad');
        setTimeout(() => {
          tile.classList.remove('bad');
          if (!input.disabled) input.value = '';
        }, 550);
      } else {
        tile.classList.add('ok');
      }
    });
    const first = wrongIndexes.length ? Math.min(...wrongIndexes) : 0;
    setTimeout(() => this.focusBlank(first), 600);
  }

  /** Shows the finished word in the tiles and in the sentence. */
  showAnswer(word, { missed = false } = {}) {
    const { el } = this;
    let blank = 0;
    [...word].forEach((ch, i) => {
      const tile = el.word.children[i];
      if (!tile.classList.contains('blank')) return;
      tile.classList.remove('ok', 'bad', 'selected');
      tile.classList.add(missed ? 'shown' : 'ok');
      this.inputs[blank].value = ch;
      blank++;
    });
    this.renderSentence(word, missed);
  }

  // ---- typing in the tiles -----------------------------------------------

  blankIndex(input) {
    return this.inputs.indexOf(input);
  }

  /**
   * Puts the cursor on a letter box. On touch devices this only marks the
   * box as selected; focusing an input there would raise the phone's
   * keyboard.
   */
  focusBlank(index, clear = false) {
    const input = this.inputs[index];
    if (!input || input.disabled) return;
    if (clear) input.value = '';
    if (this.touchMode) {
      this.selectBlank(index);
      return;
    }
    input.focus();
    input.select();
  }

  /** Puts the cursor on the first empty box, unless the player already chose one. */
  focusFirstEmpty() {
    if (this.userMoved) return;
    const i = this.inputs.findIndex((input) => !input.value);
    this.focusBlank(i >= 0 ? i : 0);
  }

  onInput(e) {
    const input = e.target;
    if (!input.matches('input') || input.disabled || this.touchMode) return;
    const cleaned = input.value.replace(/[^a-zA-Z]/g, '').slice(-1).toLowerCase();
    // Safety net for the keydown guard: restore the prior letter if an extra
    // key landed on an already-complete board without a deliberate slot pick.
    const prev = input.dataset.prev || '';
    const before = this.inputs.map((inp) => (inp === input ? prev : inp.value));
    if (cleaned && !shouldAcceptLetter({ values: before, slotPicked: this.slotPicked })) {
      input.value = prev;
      return;
    }
    if (input.value !== cleaned) input.value = cleaned;
    input.parentElement.classList.remove('ok', 'bad');
    if (cleaned) {
      this.slotPicked = false;
      this.h.onType();
      this.focusBlank(this.blankIndex(input) + 1);
    }
  }

  onKeydown(e) {
    const input = e.target;
    if (!input.matches('input') || input.disabled || this.touchMode) return;
    const i = this.blankIndex(input);
    input.dataset.prev = input.value;
    if (/^[a-zA-Z]$/.test(e.key)) {
      const values = this.inputs.map((inp) => inp.value);
      if (!shouldAcceptLetter({ values, slotPicked: this.slotPicked })) {
        e.preventDefault();
        return;
      }
    }
    if (e.key === 'Backspace') {
      this.slotPicked = false;
      if (!input.value) {
        e.preventDefault();
        this.focusBlank(i - 1, true);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.focusBlank(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.focusBlank(i + 1);
    }
  }

  onPaste(e) {
    const input = e.target;
    if (!input.matches('input') || input.disabled || this.touchMode) return;
    e.preventDefault();
    const values = this.inputs.map((inp) => inp.value);
    if (!shouldAcceptLetter({ values, slotPicked: this.slotPicked })) return;
    const letters = (e.clipboardData.getData('text') || '').replace(/[^a-zA-Z]/g, '').toLowerCase();
    if (!letters) return;
    let i = this.blankIndex(input);
    for (const ch of letters) {
      if (i >= this.inputs.length) break;
      this.inputs[i].value = ch;
      this.inputs[i].parentElement.classList.remove('ok', 'bad');
      i++;
    }
    this.slotPicked = false;
    this.h.onType();
    this.focusBlank(i);
  }

  // ---- pet status --------------------------------------------------------

  setStats(stats) {
    for (const meter of this.el.hud.querySelectorAll('.meter')) {
      const value = Math.round(stats[meter.dataset.stat]);
      const bar = meter.querySelector('.bar');
      bar.setAttribute('aria-valuenow', String(value));
      bar.firstElementChild.style.width = `${value}%`;
      meter.classList.toggle('low', value < 30);
    }
  }

  setCounts(treats, stars) {
    this.el.treats.querySelector('b').textContent = String(treats);
    this.el.stars.querySelector('b').textContent = String(stars);
    this.el.treats.title = '蘋果／皮球（答對 3 題賺 1 個）';
    this.el.treats.setAttribute('aria-label', `蘋果或皮球 ${treats} 個`);
  }

  // ---- weather -----------------------------------------------------------

  /** Fills the weather menu: every scene, plus "隨機" for automatic changes. */
  buildWeather(list) {
    const options = [{ id: 'auto', icon: '🔄', label: '驚喜一下' }, ...list];
    this.el.weatherMenu.replaceChildren(
      ...options.map((o) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'weather-option';
        button.dataset.weather = o.id;
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('aria-checked', 'false');
        const icon = document.createElement('span');
        icon.className = 'weather-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = o.icon;
        const label = document.createElement('span');
        label.textContent = o.label;
        button.append(icon, label);
        return button;
      }),
    );
  }

  /** Opens the menu under the button that was pressed, or closes it. */
  toggleWeatherMenu(button, open = this.el.weatherMenu.hidden) {
    const { el } = this;
    el.weatherMenu.hidden = !open;
    for (const b of [el.btnWeather, el.btnWeatherTitle]) b.setAttribute('aria-expanded', String(open && b === button));
    if (!open) return;
    const box = (button || el.btnWeather).getBoundingClientRect();
    const width = el.weatherMenu.offsetWidth;
    const left = Math.min(Math.max(box.right - width, 8), window.innerWidth - width - 8);
    el.weatherMenu.style.left = `${left}px`;
    el.weatherMenu.style.top = `${box.bottom + 8}px`;
  }

  /** Shows the current scene on the weather buttons and ticks it in the menu. */
  setWeather(icon, label, choice) {
    for (const b of [this.el.btnWeather, this.el.btnWeatherTitle]) {
      // Keep a lock marker if the button is locked; icon still shows the scene.
      const locked = b.classList.contains('locked');
      b.textContent = locked ? `🔒${icon}` : icon;
      b.dataset.weatherIcon = icon;
      b.setAttribute('aria-label', `天氣：${label}`);
    }
    for (const option of this.el.weatherMenu.querySelectorAll('[data-weather]')) {
      option.setAttribute('aria-checked', String(option.dataset.weather === choice));
    }
  }

  /**
   * Locks the weather picker until the player earns an unlock.
   * progress/need show how many correct answers remain (e.g. 7/10).
   */
  setWeatherLock(locked, progress, need, unlocks = 0) {
    for (const b of [this.el.btnWeather, this.el.btnWeatherTitle]) {
      b.classList.toggle('locked', locked);
      const icon = b.dataset.weatherIcon || b.textContent.replace(/^🔒/, '') || '☀️';
      b.dataset.weatherIcon = icon;
      b.textContent = locked ? `🔒${icon}` : icon;
      if (locked) {
        b.setAttribute('aria-label', `天氣已鎖：進度 ${progress}/${need}`);
        b.title = `天氣進度 ${progress}/${need}，再答對就可以換天氣`;
      } else {
        b.title = unlocks > 1 ? `可以換天氣（剩 ${unlocks} 次）` : '可以換天氣';
      }
    }
    if (locked) this.toggleWeatherMenu(null, false);
  }

  setSound(on) {
    this.el.btnSound.textContent = on ? '🔊' : '🔇';
    this.el.btnSound.setAttribute('aria-pressed', String(on));
    this.el.btnSound.setAttribute('aria-label', on ? 'Sound is on' : 'Sound is off');
  }

  setCareEnabled(enabled) {
    for (const b of [this.el.btnFeed, this.el.btnPlay, this.el.btnRest]) b.disabled = !enabled;
  }

  /** Pulses the listen buttons while the voice is playing. */
  setSpeaking(on) {
    this.el.btnWord.classList.toggle('speaking', on);
    this.el.btnSentence.classList.toggle('speaking', on);
  }

  // ---- speech bubble -----------------------------------------------------

  say(text, ms = 2600) {
    const { bubble } = this.el;
    bubble.textContent = text;
    bubble.hidden = false;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    this.placeBubble(this.anchor.x, this.anchor.y);
    clearTimeout(this.bubbleTimer);
    if (ms > 0) this.bubbleTimer = setTimeout(() => this.hideBubble(), ms);
  }

  hideBubble() {
    clearTimeout(this.bubbleTimer);
    this.el.bubble.hidden = true;
  }

  /** Moves the bubble to follow the pet's head. */
  placeBubble(x, y) {
    this.anchor.x = x;
    this.anchor.y = y;
    const bubble = this.el.bubble;
    if (bubble.hidden) return;
    const half = bubble.offsetWidth / 2 + 8;
    // Keep clear of the status bar and the screen edges.
    const lowest = Math.max(48, this.topLimit + bubble.offsetHeight);
    bubble.style.left = `${Math.min(Math.max(x, half), window.innerWidth - half)}px`;
    bubble.style.top = `${Math.max(y, lowest)}px`;
  }

  // ---- results -----------------------------------------------------------

  /** Shows which level (P1–P6 · 小一–小六) this result was played at. */
  setEndLevel(level) {
    const { el } = this;
    let badge = el.end.querySelector('#endLevel');
    if (!badge) {
      badge = document.createElement('p');
      badge.id = 'endLevel';
      badge.className = 'end-level';
      el.endCorrect.insertAdjacentElement('afterend', badge);
    }
    const lv = String(level || '').trim().toLowerCase();
    const zh = { p1: '小一', p2: '小二', p3: '小三', p4: '小四', p5: '小五', p6: '小六' }[lv];
    badge.hidden = !zh;
    badge.textContent = zh ? `Level ${lv.toUpperCase()} · ${zh}` : '';
  }

  showEnd({ title, stars, max, review, correctCount, total, pattern, photos, level }) {
    const { el } = this;
    el.endTitle.textContent = title;
    const correct = Number(correctCount) || 0;
    const rounds = Number(total) || max / 3 || 10;
    el.endScore.textContent = `You earned ${stars} of ${max} stars.`;
    el.endCorrect.hidden = false;
    el.endCorrect.textContent = `${correct}/${rounds} correct`;
    this.setEndLevel(level);
    const ratio = stars / max;
    el.endStars.textContent = ratio >= 0.8 ? '⭐⭐⭐' : ratio >= 0.5 ? '⭐⭐' : '⭐';

    // Result grid: green/red cells (ported from p5english), no answer spoilers.
    el.endGrid.innerHTML = '';
    const cells = Array.isArray(pattern) ? pattern : [];
    el.endGrid.hidden = cells.length === 0;
    cells.forEach((ok, i) => {
      const cell = document.createElement('div');
      cell.className = `end-cell ${ok ? 'ok' : 'bad'}`;
      cell.title = `#${i + 1}`;
      const photo = photos && photos[i];
      const raw = (photo && (photo.thumbUrl || photo.imageUrl)) || '';
      if (raw) {
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        // Prefer same-origin proxy when available; fall back to the raw URL.
        img.src = raw.startsWith('/') || raw.startsWith('http') ? raw : raw;
        img.onerror = () => {
          img.remove();
          const ph = document.createElement('span');
          ph.className = 'end-ph';
          ph.setAttribute('aria-hidden', 'true');
          ph.textContent = '📚';
          cell.prepend(ph);
        };
        cell.append(img);
      } else {
        const ph = document.createElement('span');
        ph.className = 'end-ph';
        ph.setAttribute('aria-hidden', 'true');
        ph.textContent = '📚';
        cell.append(ph);
      }
      const badge = document.createElement('span');
      badge.className = 'end-badge';
      badge.textContent = ok ? '✓' : '✗';
      cell.append(badge);
      el.endGrid.append(cell);
    });

    // Reset share UI for a fresh run.
    el.shareBox.querySelectorAll('.share-preview, .share-extra').forEach((n) => n.remove());
    el.btnShare.disabled = false;
    el.btnShare.textContent = 'Share results 📤';
    el.btnCopyShare.hidden = true;
    el.shareStatus.hidden = true;
    el.shareStatus.textContent = '';

    el.reviewList.innerHTML = '';
    el.reviewBox.hidden = review.length === 0;
    for (const item of review) {
      const li = document.createElement('li');
      const text = document.createElement('div');
      text.innerHTML = `<div>${escapeHtml(item.word)}</div><small>${escapeHtml(item.sentence)}</small>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-small btn-blue';
      btn.setAttribute('aria-label', `Hear the word ${item.word}`);
      btn.textContent = '🔊';
      btn.addEventListener('click', () => this.h.onHearReview(item));
      li.append(text, btn);
      el.reviewList.append(li);
    }
    el.end.hidden = false;
  }

  setShareStatus(text) {
    const { el } = this;
    if (!text) {
      el.shareStatus.hidden = true;
      el.shareStatus.textContent = '';
      return;
    }
    el.shareStatus.hidden = false;
    el.shareStatus.textContent = text;
  }

  showSharePreview(dataUrl, { onDownload, onCopyImage } = {}) {
    const { el } = this;
    if (!el.shareBox.querySelector('.share-preview')) {
      const img = document.createElement('img');
      img.className = 'share-preview';
      img.alt = 'Share results card';
      img.src = dataUrl;
      el.shareBox.prepend(img);
      const row = document.createElement('div');
      row.className = 'share-box share-extra';
      row.innerHTML = `
        <button type="button" class="btn btn-ghost" data-act="dl">Download image</button>
        <button type="button" class="btn btn-ghost" data-act="copyimg">Copy image</button>`;
      el.shareBox.append(row);
      row.querySelector('[data-act="dl"]')?.addEventListener('click', () => onDownload && onDownload());
      row.querySelector('[data-act="copyimg"]')?.addEventListener('click', () => onCopyImage && onCopyImage());
    }
    el.btnCopyShare.hidden = false;
  }

  hideEnd() {
    this.el.end.hidden = true;
  }

  // ---- layout ------------------------------------------------------------

  /**
   * Reports which edges of the screen are covered by UI (CSS pixels), so the
   * 3D stage can keep the pet centred in the free space.
   */
  insets() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const out = { top: 0, right: 0, bottom: 0, left: 0 };
    // An element counts as visible only if it and all its ancestors are shown.
    const box = (el) => (el && !el.closest('[hidden]') ? el.getBoundingClientRect() : null);
    const { title, titleHead, titleFoot, hud, panel, naming, nameCard, end, endCard } = this.el;

    const t = box(title);
    const h = box(hud);
    const p = box(panel) || box(endCard);
    const n = box(naming);

    if (t) {
      out.top = titleHead.getBoundingClientRect().bottom + 8;
      out.bottom = H - titleFoot.getBoundingClientRect().top + 8;
      this.topLimit = 0;
      return out;
    }

    // The panel is either a column on the right or a sheet at the bottom.
    // The compact layout always uses the sheet, except in landscape.
    if (p) {
      const sheet = document.body.classList.contains('landscape') ? false : this.touchMode || p.width > W * 0.75;
      if (sheet) out.bottom = H - p.top + 8;
      else out.right = W - p.left + 12;
    }
    if (n) out.bottom = H - nameCard.getBoundingClientRect().top + 8;

    if (h) {
      const freeW = W - out.right;
      if (h.width > W * 0.7 || freeW < 1000) out.top = Math.max(out.top, h.bottom + 8);
      else out.left = h.right + 8;
    }
    this.topLimit = h ? h.bottom + 6 : 0;
    return out;
  }
}

/**
 * Replaces the loading message with a start-up failure and a Try again
 * button. This is a plain function so it also works when the game itself
 * could not be set up.
 */
export function showStartError(title, detail = '') {
  const loading = document.getElementById('loading');
  loading.textContent = '';
  const heading = document.createElement('strong');
  heading.textContent = title;
  loading.append(heading);
  if (detail) {
    const text = document.createElement('span');
    text.textContent = detail;
    loading.append(text);
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = 'Try again';
  retry.addEventListener('click', () => window.location.reload());
  loading.append(retry);
  loading.classList.add('loading--error');
  loading.hidden = false;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Darkens (amount < 0) or lightens (amount > 0) a #rrggbb colour. */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
