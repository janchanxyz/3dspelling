import { t } from './i18n.js';
import { DAILY_ROUNDS } from './daily.js';

export function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function blankExampleSentence(example, word) {
  const ex = String(example || '');
  const w = String(word || '').trim();
  if (!ex || !w) return ex;
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\b' + escaped + '\\b', 'gi');
  return ex.replace(re, (matched) => '_'.repeat(matched.length));
}

export function displayChar(ch, index) {
  const c = String(ch || '').toLowerCase();
  if (!c) return '';
  return index === 0 ? c.toUpperCase() : c;
}

export function titleWord(word) {
  const w = String(word || '').toLowerCase();
  return w ? w[0].toUpperCase() + w.slice(1) : '';
}

export function renderHearts(hearts, max = 8) {
  const filled = Math.max(0, Math.min(max, hearts));
  const row = Array.from({ length: max }, (_, i) =>
    i < filled ? '<span class="heart on">❤</span>' : '<span class="heart off">♡</span>',
  ).join('');
  return `<div class="hearts" aria-label="${t('hearts')} ${filled}/${max}"><span class="hearts-label">${t('hearts')}</span><span class="hearts-row">${row}</span></div>`;
}

export function renderPetPicker(activePet) {
  const pets = [
    ['bear', t('petBear'), '🐻'],
    ['cat', t('petCat'), '🐱'],
    ['penguin', t('petPenguin'), '🐧'],
    ['rabbit', t('petRabbit'), '🐰'],
  ];
  const btns = pets
    .map(
      ([id, label, emoji]) =>
        `<button type="button" class="pet-btn ${activePet === id ? 'active' : ''}" data-pet="${id}" title="${label}" aria-label="${label}">${emoji}</button>`,
    )
    .join('');
  return `<div class="pet-picker"><span class="pet-picker-label">${t('pickPet')}</span>${btns}<button type="button" class="pet-rotate" data-act="rotate-pet" title="${t('rotatePet')}">↻</button></div>`;
}

export function renderSlots(puzzle, state, mode) {
  const blankPos = new Map(puzzle.blanks.map((bi, di) => [bi, di]));
  return puzzle.word
    .split('')
    .map((ch, i) => {
      if (!blankPos.has(i)) {
        return `<div class="slot fixed">${displayChar(ch, i)}</div>`;
      }
      const di = blankPos.get(i);
      if (mode === 'reveal') {
        const ok = (state.draft[di] || '').toLowerCase() === ch.toLowerCase();
        return `<div class="slot blank ${ok ? 'reveal-ok' : 'reveal-bad'}">${displayChar(ch, i)}</div>`;
      }
      const filled = state.draft[di] || '';
      const active = state.activeBlank === di ? 'active' : '';
      const has = filled ? 'filled' : '';
      return `<div class="slot blank ${active} ${has}" data-di="${di}">${filled ? displayChar(filled, i) : ''}</div>`;
    })
    .join('');
}

export function renderKeyboard() {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  return rows
    .map((row, ri) => {
      const keys = row
        .split('')
        .map((l) => `<button type="button" class="kbd-key" data-key="${l}">${l}</button>`)
        .join('');
      const extras =
        ri === 2
          ? `<button type="button" class="kbd-key wide" data-key="back">${t('backspace')}</button>
             <button type="button" class="kbd-key wide accent" data-key="clear">${t('clear')}</button>`
          : '';
      return `<div class="kbd-row">${keys}${extras}</div>`;
    })
    .join('');
}

export function renderHome(state, status) {
  const done = status === 'done';
  const gone = status === 'gameover';
  const cont = status === 'continue';
  const primary = gone
    ? t('seeGameOver')
    : done
      ? t('review')
      : cont
        ? t('continue')
        : t('start');
  const act = gone ? 'gameover' : done ? 'review' : 'play';
  return `
    <section class="panel home-panel">
      <h2 class="hero-title">🥚 ${t('title')}</h2>
      <p class="hero-sub">${t('subtitle')}</p>
      <details class="howto">
        <summary>${t('howTo')}</summary>
        <p>${t('howToBody')}</p>
      </details>
      ${renderPetPicker(state.pet)}
      <button type="button" class="btn btn-primary btn-lg" data-act="${act}">${primary}</button>
      <button type="button" class="btn btn-ghost" data-act="reset">${t('resetToday')}</button>
    </section>`;
}

export function renderPlayView(state, puzzle, petId) {
  const pct = Math.round((state.index / DAILY_ROUNDS) * 100);
  const feedback = state.revealed
    ? state.lastCorrect
      ? `<p class="feedback ok">${t('correct')}</p>`
      : `<p class="feedback bad">${t('wrong')} <span class="answer-reveal">${titleWord(puzzle.word)}</span></p>`
    : '';
  const example = String(puzzle.example || '').trim();
  const shown = state.revealed ? example : blankExampleSentence(example, puzzle.word);
  const nextLabel =
    state.hearts <= 0 && state.revealed
      ? '結束'
      : state.index + 1 >= DAILY_ROUNDS
        ? t('finish')
        : t('next');

  return `
    <section class="panel play-panel">
      <div class="meta-row">
        <span>${t('progress')} ${state.index + 1}${t('of')}${DAILY_ROUNDS}</span>
        <span class="streak-badge">${t('streak')} ${state.streak}</span>
      </div>
      ${renderHearts(state.hearts)}
      <div class="progress-bar"><span style="width:${pct}%"></span></div>
      ${renderPetPicker(petId)}
      <p class="zh-gloss">${escapeHtml(puzzle.zh || '')}</p>
      <div class="speak-row">
        <button type="button" class="speak-btn" data-act="speak">🔊 ${t('speak')}</button>
        ${example ? `<button type="button" class="speak-btn" data-act="speak-example">🎧 ${t('speakExample')}</button>` : ''}
      </div>
      ${
        example
          ? `<div class="example-block">
        <span class="example-label">${t('exampleLabel')}</span>
        <p class="example-line">${escapeHtml(shown)}</p>
        ${puzzle.exampleZh ? `<p class="example-zh">${escapeHtml(puzzle.exampleZh)}</p>` : ''}
      </div>`
          : ''
      }
      <div class="slots" id="slots">${renderSlots(puzzle, state, state.revealed ? 'reveal' : 'input')}</div>
      ${feedback}
      ${
        state.revealed
          ? `<button type="button" class="btn btn-primary btn-block" data-act="next">${nextLabel}</button>`
          : `<div class="kbd">${renderKeyboard()}</div>
             <button type="button" class="btn btn-primary btn-block" data-act="check">${t('check')}</button>`
      }
    </section>`;
}

export function renderEnd(state, score) {
  const grid = (state.results || [])
    .map((x) => `<span class="end-dot ${x ? 'ok' : 'bad'}">${x ? '✓' : '✗'}</span>`)
    .join('');
  return `
    <section class="panel end-panel">
      <h2>${t('doneTitle')}</h2>
      <p>${t('doneSub')}</p>
      <p class="end-score">${score}/${DAILY_ROUNDS}</p>
      <div class="end-grid">${grid}</div>
      <button type="button" class="btn btn-primary" data-act="home">${t('home')}</button>
    </section>`;
}

export function renderGameOver(state, score) {
  return `
    <section class="panel end-panel">
      <h2>${t('gameOverTitle')}</h2>
      <p>${t('gameOverSub')}</p>
      ${renderHearts(0)}
      <p class="end-score">${score}/${DAILY_ROUNDS}</p>
      <button type="button" class="btn btn-primary" data-act="home">${t('home')}</button>
    </section>`;
}