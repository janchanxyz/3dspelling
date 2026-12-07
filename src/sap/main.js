// Spell-a-Pet: game flow. Ties the 3D stage, the pets, speech and the DOM UI
// together and keeps track of progress.

import { api, ApiError, clearRoundsCache } from './api.js';
import { speech, staticAudioUrl } from './speech.js';
import { sfx } from './sfx.js';
import { UI, showStartError } from './ui.js';

// Start the full 3D chunk (Three.js + pets + eggs) as soon as this entry
// module evaluates. The built index.html also modulepreloads it so a cold
// visit begins the download during HTML parse, not after a user tap.
const world3dReady = import('./world3d.js');
// Word lists are large and level-scoped. Game.preloadRounds() loads the chosen
// Primary level after the title picker is ready (3D still boots first).


// Weather menu chrome (zh-HK). Scene visuals live in weather.js / world3d.
const WEATHER_MENU = [
  { id: 'sunny', icon: '☀️', label: '晴天' },
  { id: 'cloudy', icon: '☁️', label: '多雲' },
  { id: 'rain', icon: '🌧️', label: '下雨' },
  { id: 'thunder', icon: '⛈️', label: '雷暴' },
  { id: 'rainbow', icon: '🌈', label: '彩虹' },
  { id: 'blossom', icon: '🌸', label: '櫻花' },
  { id: 'autumn', icon: '🍂', label: '秋天' },
  { id: 'snow', icon: '❄️', label: '下雪' },
  { id: 'sunset', icon: '🌇', label: '日落' },
  { id: 'sunrise', icon: '🌅', label: '日出' },
  { id: 'windy', icon: '🌬️', label: '大風' },
  { id: 'butterflies', icon: '🦋', label: '蝴蝶' },
];

let Stage;
let Particles;
let Pet;
let PETS;
let Egg;
let Critters;
let Weather;
let WEATHER_LIST = WEATHER_MENU;

const SAVE_KEY = '3dspelling-spell-a-pet.v1';
const LEVEL_PREF_KEY = '3dspelling-preferred-level';
const EGG_SPACING = 1.5;
const STATS = ['fullness', 'happiness', 'energy'];
// Points lost per second while playing.
const DECAY = { fullness: 1 / 15, happiness: 1 / 25, energy: 1 / 20 };
const WEATHER_EVERY = 10; // correct answers per weather unlock
const CARE_EVERY = 3; // correct answers per apple/ball item
const WRONG_DRAIN = 14; // points lost on a wrong answer
const WRONG_ORDER = ['happiness', 'energy', 'fullness'];
const LOW = 30;
const JOYFUL = 70;
const MOODS = ['joyful', 'content', 'hungry', 'bored', 'sleepy'];
const PET_ICONS = { bear: '🐻', cat: '🐱', penguin: '🐧', rabbit: '🐰', chicken: '🐔', dog: '🐶' };
const KNOWN_PETS = { bear: true, cat: true, penguin: true, rabbit: true, chicken: true, dog: true };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clampStat = (v) => Math.min(100, Math.max(0, v));

/** The word is hidden in sentenceBlank; this reads it back out of sentence. */
function wordOf(round) {
  const len = round.pattern.length;
  const i = round.sentenceBlank.indexOf('_'.repeat(len));
  return i >= 0 ? round.sentence.slice(i, i + len) : '';
}

function loadSave() {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (save && save.v === 1 && KNOWN_PETS[save.character] && Array.isArray(save.results)) return save;
  } catch {
    /* ignore unreadable saves */
  }
  return null;
}


function readPreferredLevel() {
  try {
    const raw = localStorage.getItem(LEVEL_PREF_KEY);
    if (raw && /^p[1-6]$/.test(raw)) return raw;
  } catch {
    /* ignore */
  }
  return 'p5';
}

function writePreferredLevel(level) {
  try {
    if (/^p[1-6]$/.test(level)) localStorage.setItem(LEVEL_PREF_KEY, level);
  } catch {
    /* ignore */
  }
}

/** Turns a start-up failure into a short title and a sentence of advice. */
function describeFailure(err) {
  const message = String((err && err.message) || err);
  if (/webgl/i.test(message)) {
    return [
      'This device cannot show the 3D view.',
      'The browser has WebGL switched off or does not support it. Try Chrome, Edge or Safari, or ask your teacher to turn on hardware acceleration.',
    ];
  }
  if (err instanceof ApiError) {
    return ['The server had a problem.', 'Please try again in a moment.'];
  }
  if (err instanceof TypeError || err.name === 'AbortError') {
    return ['The game could not reach the server.', 'Check your connection, then try again.'];
  }
  return ['The game could not start.', 'Please try again. If it keeps happening, try Chrome, Edge or Safari.'];
}

class Game {
  constructor() {
    this.canvas = document.getElementById('stage');
    this.stage = null;
    this.particles = null;
    this.critters = null;
    this.weather = null;
    this.weatherChoice = 'sunny'; // locked scene id (no free auto-cycle)
    this.weatherTouched = false;
    this.weatherUnlocks = 0; // spent one unlock to change weather once
    this.weatherProgress = 0; // 0..WEATHER_EVERY-1 toward the next unlock
    this.careProgress = 0; // 0..CARE_EVERY-1 toward the next apple/ball
    this.lastWrongStat = null; // last meter drained by a wrong answer
    this.ready = false;
    this.ui = new UI({
      onChooseEgg: (id) => this.chooseEgg(id),
      onContinue: () => this.continueGame(),
      onLevel: (level) => this.setLevel(level),
      onNamed: (name) => this.named(name),
      onHearWord: () => this.hearWord(),
      onHearSentence: () => this.hearSentence(),
      onHint: () => this.showHint(),
      onCheck: () => this.check(),
      onNext: () => this.next(),
      onEnter: () => (this.phase === 'input' ? this.check() : this.next()),
      onType: () => sfx.type(),
      onFeed: () => this.feed(),
      onPlay: () => this.play(),
      onRest: () => this.rest(),
      onToggleSound: () => this.toggleSound(),
      onWeather: (id) => this.setWeather(id),
      onWeatherOpen: () => this.canOpenWeather(),
      onWeatherLocked: () => this.onWeatherLocked(),
      weatherList: WEATHER_MENU,
      onHearReview: (item) => {
        const id = String(item.word || '')
          .toLowerCase()
          .replace(/[^a-z]/g, '');
        const lv = item.level || this.level;
        speech.say([
          { text: item.word, rate: 0.72, audioUrl: staticAudioUrl('w', id, lv) },
          { pause: 250 },
          { text: item.sentence, rate: 0.86, audioUrl: staticAudioUrl('e', id, lv) },
        ]);
      },
      onAgain: () => this.again(),
      onNewPet: () => this.newPet(),
      onShare: () => this.shareResults(),
      onWhatsApp: () => this.shareWhatsApp(),
      onCopyShare: () => this.copyShareText(),
    });

    this.characters = [];
    this.rounds = [];
    this.eggs = {};
    this.pet = null;
    this.character = null;
    this.petName = '';

    this.state = 'loading'; // loading | title | hatching | naming | playing | finished
    this.phase = 'input'; // input | correct | revealed
    this.roundIndex = 0;
    this.roundToken = 0;
    this.attempt = 1;
    this.checking = false;
    this.results = [];
    this.stats = { fullness: 80, happiness: 80, energy: 80 };
    this.treats = 0;
    this.stars = 0;
    this.warned = {};
    this.boost = 0; // seconds of extra joy after a correct answer
    // ?mood=joyful|content|hungry|bored|sleepy forces a mood (for previewing).
    const forced = new URLSearchParams(window.location.search).get('mood');
    this.forcedMood = MOODS.includes(forced) ? forced : null;
    this.hudTimer = 0;
    this.careEnabled = null;
    this.lastPat = 0;
    this._queuedEgg = null;
    this.eggsReady = false;
    this.eggAnimFrames = 0;
    this.sound = true;
    this.sharePayload = null;
    this.shareCard = null;
    this.sharePattern = [];

    this.save = loadSave();
    this.level = (this.save && /^p[1-6]$/.test(this.save.level) && this.save.level) || readPreferredLevel();
    writePreferredLevel(this.level);
    this.lastFrame = performance.now();
    this.time = 0;
    this.frameAvg = 1 / 60;
    this.qualityTimer = 0;

    speech.onChange((speaking) => {
      if (this.pet) this.pet.talking = speaking;
      this.ui.setSpeaking(speaking);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) speech.stop();
    });
    window.addEventListener('resize', () => {
      if (this.state === 'title') this.layoutEggs();
      else if (this.character) this.framePet();
      this.refreshLayout();
    });
    // The phone's own keyboard still opens for the pet's name. Lift whatever
    // sits at the bottom (the naming card) so it stays visible. Letter boxes
    // never raise it: touch devices use the on-screen keyboard instead.
    if (window.visualViewport) {
      const vv = window.visualViewport;
      const onKeyboard = () => {
        const lift = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        document.documentElement.style.setProperty('--lift', `${lift}px`);
        this.refreshLayout();
      };
      vv.addEventListener('resize', onKeyboard);
      vv.addEventListener('scroll', onKeyboard);
    }
    this.canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
    this.canvas.addEventListener('pointermove', (e) => this.onHover(e));

    this.frame = this.frame.bind(this);
    this.stageReady = new Promise((resolve, reject) => {
      this._resolveStage = resolve;
      this._rejectStage = reject;
    });
    this.init();
  }

  async init() {
    const LOADER_MS = 4000;
    const STAGE_MS = 8000;
    let loaderWatchdog = 0;
    try {
      // Canvas-area loader from HTML boot. Hide on first present OR timeout —
      // never wait on unbounded shader compile.
      this.ui.showStageLoading('Loading the 3D island…');
      loaderWatchdog = window.setTimeout(() => this.ui.hideStageLoading(), LOADER_MS);

      // Kick WebGL as soon as the 3D module is ready — in parallel with title.
      const stageBoot = (async () => {
        const world = await world3dReady;
        Stage = world.Stage;
        Particles = world.Particles;
        Pet = world.Pet;
        PETS = world.PETS;
        Egg = world.Egg;
        Critters = world.Critters;
        Weather = world.Weather;
        WEATHER_LIST = world.WEATHER_LIST || WEATHER_MENU;
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        await new Promise((resolve) => setTimeout(resolve, 0));
        const stage = await Stage.create(this.canvas);
        // Time-boxed first present; no compile(); no shadows here.
        await stage.warmUpFirstFrame(LOADER_MS);
        return stage;
      })();

      const characters = await api.characters();
      this.characters = characters.map((c) => ({ ...c, icon: PET_ICONS[c.id] || '🥚' }));
      this.setSound(this.save ? this.save.sound !== false : true);
      this.showTitle();
      this.preloadRounds(this.level);
      this.ui.hideLoading();
      this.ready = true;

      const pendingEgg = window.__pendingEgg;
      const pendingContinue = window.__pendingContinue;

      const stageOrTimeout = await Promise.race([
        stageBoot.then((stage) => ({ stage, timedOut: false })),
        sleep(STAGE_MS).then(() => ({ stage: null, timedOut: true })),
      ]);

      if (!stageOrTimeout.stage) {
        // Hard cap: do not spin forever. Prefer a late stageBoot if it finishes.
        clearTimeout(loaderWatchdog);
        this.ui.hideStageLoading();
        const late = await Promise.race([
          stageBoot.then((stage) => stage).catch(() => null),
          sleep(2000).then(() => null),
        ]);
        if (!late) {
          this.ui.showError(
            'The 3D island is taking too long.',
            'Check your connection, then tap Try again. A refresh often helps the first visit.',
          );
          this._rejectStage(new Error('WebGL start timed out'));
          return;
        }
        this.stage = late;
      } else {
        this.stage = stageOrTimeout.stage;
      }

      // Loader must not wait for shadows, egg idle, or further compiles.
      clearTimeout(loaderWatchdog);
      this.ui.hideStageLoading();

      this.particles = new Particles(this.stage.scene);
      this.critters = new Critters(this.stage, this.particles);
      this.weather = new Weather(this.stage, this.particles);
      this.weather.auto = false; // no free auto-cycle; changes cost an unlock
      this.weather.onChange = () => this.showWeather();
      this.ui.buildWeather(WEATHER_LIST);
      // Title FAB needs unlock counts before Continue / hatch.
      if (this.save) {
        this.weatherUnlocks = Number.isFinite(this.save.weatherUnlocks) ? Math.max(0, this.save.weatherUnlocks) : 0;
        this.weatherProgress = Number.isFinite(this.save.weatherProgress)
          ? Math.max(0, Math.min(WEATHER_EVERY - 1, this.save.weatherProgress))
          : 0;
        this.careProgress = Number.isFinite(this.save.careProgress)
          ? Math.max(0, Math.min(CARE_EVERY - 1, this.save.careProgress))
          : 0;
        this.lastWrongStat = WRONG_ORDER.includes(this.save.lastWrongStat) ? this.save.lastWrongStat : null;
      }
      // ?weather=rain (or any scene id) forces a scene for a look/debug.
      const forced = new URLSearchParams(window.location.search).get('weather');
      const knownScene = (id) => WEATHER_LIST.some((w) => w.id === id);
      const savedRaw = this.save && this.save.weather;
      const saved = knownScene(savedRaw) ? savedRaw : 'sunny';
      if (forced === 'auto') {
        // Debug only: re-enable the old free auto-cycle.
        this.weather.auto = true;
        this.weather.timer = 45 + Math.random() * 30;
        this.weatherChoice = this.weather.name || 'sunny';
        this.showWeather();
      } else if (knownScene(forced)) {
        this.applyWeather(forced, 0);
      } else if (this.weatherTouched && knownScene(this.weatherChoice)) {
        this.applyWeather(this.weatherChoice, 0);
      } else {
        this.applyWeather(saved, 0);
      }
      this.refreshWeatherLock();
      this.stage.onContextLost = () => {
        speech.stop();
        this.ui.showError('The 3D view stopped working.', 'This can happen when a device runs low on memory. Reload to carry on from where you were.');
      };
      this.spawnEggs();
      this.refreshLayout();
      this.eggAnimFrames = 0;
      this.eggsReady = false;
      this.lastFrame = performance.now();
      requestAnimationFrame(this.frame);

      // Shadows after the island is visible — never on the loader path.
      setTimeout(() => {
        if (this.stage) this.stage.enableShadows();
      }, 0);

      // Hatch still waits for idle eggs; loader already hidden.
      await this.waitForEggIdle();
      this.eggsReady = true;
      this._resolveStage();

      // Words stream in the background for the selected level — never block hatch.

      const eggId = window.__pendingEgg || pendingEgg || this._queuedEgg;
      const cont = window.__pendingContinue || pendingContinue;
      window.__pendingEgg = null;
      window.__pendingContinue = false;
      this._queuedEgg = null;
      if (eggId) await this.chooseEgg(eggId);
      else if (cont) await this.continueGame();
    } catch (err) {
      console.error(err);
      clearTimeout(loaderWatchdog);
      const [title, detail] = describeFailure(err);
      this.ui.showError(title, detail);
      this.ui.hideStageLoading();
      this._rejectStage(err);
    }
  }

  /**
   * True once 3D eggs exist, the render loop is ticking, and idle wobble has
   * advanced — the same readiness a warm/cached load has before a tap.
   */
  async waitForEggIdle() {
    const eggs = Object.values(this.eggs);
    if (!eggs.length || !this.stage) return;
    const started = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const presented = !!this.stage.firstFramePresented;
        const wobbling = eggs.some((egg) => egg.time > 0.25);
        const framed = this.eggAnimFrames >= 20;
        const timedOut = performance.now() - started > 4000;
        if ((presented && wobbling && framed) || (presented && timedOut) || timedOut) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }


  async waitForStage() {
    if (this.stage && this.eggsReady) return true;
    try {
      await this.stageReady;
      return !!(this.stage && this.eggsReady);
    } catch {
      return false;
    }
  }

  // ---- main loop ---------------------------------------------------------

  frame(now) {
    if (!this.stage || !this.particles) {
      requestAnimationFrame(this.frame);
      return;
    }
    // Clamp long gaps (a background tab, a slow device) so animations stay
    // smooth instead of jumping.
    const dt = Math.min(Math.max((now - this.lastFrame) / 1000, 0), 0.25);
    this.lastFrame = now;
    this.time += dt;
    this.adaptQuality(dt);
    if (!this.eggsReady) this.eggAnimFrames += 1;

    if (this.state === 'playing') this.tickStats(dt);
    for (const egg of Object.values(this.eggs)) egg.update(dt);
    if (this.pet) this.pet.update(dt);
    if (this.critters) this.critters.update(dt);
    if (this.weather) this.weather.update(dt, this.time);
    this.particles.update(dt);
    this.stage.frame(dt, this.time);

    if (this.pet && !this.ui.el.bubble.hidden) {
      const p = this.stage.project(this.pet.bubbleAnchor());
      this.ui.placeBubble(p.x, p.y - 12);
    }

    const care = this.state === 'playing' && !!this.pet && !this.pet.busy;
    if (care !== this.careEnabled) {
      this.careEnabled = care;
      this.ui.setCareEnabled(care);
    }

    requestAnimationFrame(this.frame);
  }

  /** Drops render quality a step when the device cannot keep up. */
  adaptQuality(dt) {
    this.frameAvg += (dt - this.frameAvg) * 0.05;
    this.qualityTimer += dt;
    if (this.qualityTimer > 3 && this.frameAvg > 0.04 && this.stage.quality < 2) {
      this.stage.setQuality(this.stage.quality + 1);
      this.qualityTimer = 0;
      this.frameAvg = 1 / 60;
    }
  }

  /** Re-centres the pet in whatever space the visible UI leaves free. */
  refreshLayout() {
    if (!this.stage) return;
    cancelAnimationFrame(this.layoutFrame);
    this.layoutFrame = requestAnimationFrame(() => this.stage.setInsets(this.ui.insets()));
  }

  // ---- title and hatching ------------------------------------------------

  spawnEggs() {
    this.characters.forEach((c, i) => {
      if (PETS[c.id]) this.eggs[c.id] = new Egg(PETS[c.id].egg, this.stage.world, i * 1.7);
    });
    this.layoutEggs();
  }

  /** Lines the eggs up in a row: smaller and closer together on phones. */
  layoutEggs() {
    if (!this.stage) return;
    const ids = Object.keys(this.eggs);
    const many = ids.length > 4;
    const narrow = window.innerWidth / window.innerHeight < 0.8;
    const size = narrow ? (many ? 0.68 : 0.8) : many ? 0.82 : 1;
    const spacing = EGG_SPACING * size * (many ? 0.92 : 1) + (narrow ? 0.04 : 0);
    ids.forEach((id, i) => {
      const egg = this.eggs[id];
      egg.setSize(size);
      egg.place((i - (ids.length - 1) / 2) * spacing, 0.3);
    });
    if (narrow) this.stage.setSubject({ width: many ? 6.2 : 5.3, height: 3.4, targetY: 1.05 });
    else this.stage.setSubject({ width: many ? 8.2 : 6.8, height: 3.1, targetY: 0.95 });
  }

  /**
   * Frames the pet with room to jump. On phones and narrow windows the
   * screen is scarce, so the pet is drawn larger and may touch the status
   * bar at the very top of a jump.
   */
  framePet() {
    if (!this.stage || !this.character) return;
    const info = PETS[this.character.id];
    const tight = document.body.classList.contains('compact');
    this.stage.setSubject({ width: 4.4, height: info.height * (tight ? 0.82 : 1), targetY: info.targetY });
  }

  showTitle() {
    this.state = 'title';
    this.layoutEggs();
    this.ui.showTitle(this.characters, this.save, this.level);
    this.refreshLayout();
  }

  async chooseEgg(id) {
    // Allow picks while the HTML title is up but 3D is still streaming in.
    if (this.state === 'hatching' || this.state === 'naming' || this.state === 'playing' || this.state === 'finished') return;
    if (this.state !== 'title' && this.state !== 'loading') return;

    this._queuedEgg = id;
    window.__pendingEgg = id;
    this.ui.markEggWaiting(id);

    if (!this.eggsReady || !this.eggs[id]) {
      if (!(await this.waitForStage())) {
        this.ui.clearEggWaiting();
        return;
      }
    }
    // A newer pick, or init already started hatching this queue.
    if (this._queuedEgg !== id) return;
    if (this.state !== 'title') return;
    if (!this.eggs[id]) {
      this.ui.clearEggWaiting();
      return;
    }

    this._queuedEgg = null;
    window.__pendingEgg = null;
    this.ui.clearEggWaiting();
    this.state = 'hatching';
    sfx.unlock();
    sfx.pop();
    const egg = this.eggs[id];
    this.character = this.characters.find((c) => c.id === id);

    this.ui.hideTitle();
    this.framePet();
    for (const other of Object.values(this.eggs)) {
      if (other !== egg) other.vanish();
    }
    await egg.slideTo(0, 0.55);
    await egg.hatch();

    this.pet = new Pet(PETS[id].build, this.particles, this.stage.world);
    this.pet.place(0, 0, 0.3);
    this.pet.setMood('joyful');
    this.pet.appear();
    this.ui.say(`${this.character.defaultName} hatched! 🎉`, 2600);
    await sleep(650);
    await this.ensureRounds();
    this.state = 'naming';
    this.ui.showNaming(this.character);
    this.refreshLayout();
  }

  async preloadRounds(level) {
    const lv = level || this.level || 'p5';
    this._roundsPromise = api
      .rounds(lv)
      .then((rounds) => {
        if ((this.level || lv) === lv) this.rounds = rounds;
        return rounds;
      })
      .catch((err) => {
        console.warn("Could not preload today's words:", err);
        return null;
      });
    return this._roundsPromise;
  }

  setLevel(level) {
    const lv = String(level || '').toLowerCase();
    if (!/^p[1-6]$/.test(lv) || lv === this.level) return;
    this.level = lv;
    writePreferredLevel(lv);
    this.rounds = null;
    this._roundsPromise = null;
    clearRoundsCache();
    this.preloadRounds(lv);
    this.ui.setLevel(lv);
    const info = { p1: '小一', p2: '小二', p3: '小三', p4: '小四', p5: '小五', p6: '小六' };
    this.ui.say(`已選 ${lv.toUpperCase()}（${info[lv]}）`, 1800);
  }

  async ensureRounds() {
    if (this.rounds && this.rounds.length) return;
    if (this._roundsPromise) {
      const rounds = await this._roundsPromise;
      if (rounds && rounds.length) {
        this.rounds = rounds;
        return;
      }
    }
    this.rounds = await api.rounds(this.level);
  }

  named(name) {
    if (this.state !== 'naming') return;
    sfx.unlock();
    sfx.click();
    this.petName = (name || '').trim().slice(0, 12) || this.character.defaultName;
    this.ui.hideNaming();
    this.beginGame();
  }

  /** Starts (or restarts) a run of rounds with the current pet. */
  beginGame() {
    this.results = [];
    this.stars = 0;
    this.treats = 0;
    this.careProgress = 0;
    this.weatherUnlocks = 0;
    this.weatherProgress = 0;
    this.lastWrongStat = null;
    this.stats = { fullness: 80, happiness: 80, energy: 80 };
    this.warned = {};
    this.state = 'playing';
    this.ui.hideEnd();
    this.ui.showGame({ name: this.petName, icon: this.character.icon, color: this.character.color });
    this.framePet();
    this.refreshHud();
    this.refreshWeatherLock();
    this.refreshLayout();
    this.pet.setMood(this.moodFor());
    this.pet.greet();
    this.startRound(0);
  }

  /** Resumes a saved run without hatching again. */
  async continueGame() {
    const save = this.save;
    if (this.state !== 'title' || !save) return;
    if ((!this.stage || !this.eggsReady) && !(await this.waitForStage())) return;
    if (/^p[1-6]$/.test(save.level)) {
      this.level = save.level;
      writePreferredLevel(this.level);
      clearRoundsCache();
      this.rounds = null;
      this._roundsPromise = null;
    }
    await this.ensureRounds();
    sfx.unlock();
    sfx.click();
    this.character = this.characters.find((c) => c.id === save.character);
    this.petName = save.petName || this.character.defaultName;
    this.results = save.results.slice(0, this.rounds.length);
    this.stars = this.results.reduce((sum, r) => sum + (r ? r.stars : 0), 0);
    this.treats = Number.isFinite(save.treats) ? save.treats : 0;
    this.careProgress = Number.isFinite(save.careProgress) ? Math.max(0, Math.min(CARE_EVERY - 1, save.careProgress)) : 0;
    this.weatherUnlocks = Number.isFinite(save.weatherUnlocks) ? Math.max(0, save.weatherUnlocks) : 0;
    this.weatherProgress = Number.isFinite(save.weatherProgress) ? Math.max(0, Math.min(WEATHER_EVERY - 1, save.weatherProgress)) : 0;
    this.lastWrongStat = WRONG_ORDER.includes(save.lastWrongStat) ? save.lastWrongStat : null;
    this.stats = { ...this.stats, ...(save.stats || {}) };

    this.ui.hideTitle();
    for (const egg of Object.values(this.eggs)) egg.vanish();
    this.pet = new Pet(PETS[save.character].build, this.particles, this.stage.world);
    this.pet.place(0, 0, 0.3);
    this.pet.setMood(this.moodFor());
    this.pet.greet();
    this.state = 'playing';
    this.ui.showGame({ name: this.petName, icon: this.character.icon, color: this.character.color });
    this.framePet();
    this.refreshHud();
    this.refreshWeatherLock();
    this.refreshLayout();
    this.startRound(this.results.length);
  }

  // ---- rounds ------------------------------------------------------------

  async startRound(index) {
    const round = this.rounds[index];
    const token = ++this.roundToken;
    this.roundIndex = index;
    this.attempt = 1;
    this.phase = 'input';
    this.ui.setRound(index, this.rounds.length, round);
    this.ui.setDots(this.results, this.rounds.length, index);
    this.saveProgress();
    this.refreshLayout();

    // Let the pet finish any celebration before it starts "talking".
    for (let i = 0; this.pet && this.pet.busy && i < 60; i++) await sleep(100);
    if (token !== this.roundToken || this.phase !== 'input') return; // the player already moved on

    this.speakRound(round);
    this.ui.focusFirstEmpty();
  }

  roundMeta() {
    return api.metaForRoundIndex(this.roundIndex);
  }

  speakRound(round) {
    const meta = this.roundMeta();
    const word = wordOf(round);
    speech.say([
      { text: word, rate: 0.72, audioUrl: staticAudioUrl('w', meta.wordId, meta.level || this.level) },
      { pause: 300 },
      { text: round.sentence, rate: 0.86, audioUrl: staticAudioUrl('e', meta.wordId, meta.level || this.level) },
    ]);
  }

  hearWord() {
    if (this.state !== 'playing') return;
    const round = this.rounds[this.roundIndex];
    const meta = this.roundMeta();
    speech.say([{ text: wordOf(round), rate: 0.7, audioUrl: staticAudioUrl('w', meta.wordId, meta.level || this.level) }]);
  }

  hearSentence() {
    if (this.state !== 'playing') return;
    const round = this.rounds[this.roundIndex];
    const meta = this.roundMeta();
    speech.say([
      { text: round.sentence, rate: 0.86, audioUrl: staticAudioUrl('e', meta.wordId, meta.level || this.level) },
    ]);
  }

  showHint() {
    if (this.state !== 'playing') return;
    sfx.click();
    this.ui.showHint(true);
  }

  async check() {
    if (this.state !== 'playing' || this.phase !== 'input' || this.checking) return;
    sfx.unlock();
    const letters = this.ui.answer();
    if (letters.some((l) => !l)) {
      this.ui.flagEmpty();
      this.ui.setFeedback('Fill in every box first.', 'info');
      sfx.click();
      return;
    }

    this.checking = true;
    const round = this.rounds[this.roundIndex];
    const token = this.roundToken;
    let res;
    try {
      res = await api.check(round.id, letters.join(''), this.attempt);
    } catch (err) {
      console.error(err);
      this.checking = false;
      this.ui.setFeedback('Something went wrong. Please try again.', 'bad');
      return;
    }
    if (token !== this.roundToken) return; // the player moved on meanwhile
    this.checking = false;
    try {
      this.handleResult(round, res);
    } catch (err) {
      console.error(err);
      this.ui.setFeedback('Something went wrong. Please try again.', 'bad');
    }
  }

  handleResult(round, res) {
    const word = wordOf(round);
    const last = this.roundIndex === this.rounds.length - 1;

    // One submit per round: correct or incorrect, then Next (no second try).
    if (res.correct) {
      this.completeRound({ word, sentence: round.sentence, stars: 3, attempts: 1, missed: false, level: this.level });
      this.phase = 'correct';
      this.ui.showAnswer(word);
      this.ui.setPhase(last ? 'last' : 'correct');
      this.ui.setFeedback(`Spot on! The word is "${word}".`, 'good');
      sfx.correct();
      this.stats.happiness = clampStat(this.stats.happiness + 10);
      this.stats.fullness = clampStat(this.stats.fullness + 6);
      this.boost = 25;

      const rewards = this.awardCorrectRewards();
      const streak = this.streak();
      this.pet.happy(streak >= 3);
      let line = pick(['Yay! 🎉', 'Great job! 🌟', 'You did it! 🎈', 'So clever! 🧠']);
      if (rewards.weather) line = '答對 10 題！可以換天氣啦！🌈';
      else if (rewards.care) line = '賺到蘋果或皮球啦！🍎⚽';
      this.ui.say(line, rewards.weather || rewards.care ? 3200 : 2200);
      speech.say([{ text: 'Spot on!', rate: 0.95 }, { pause: 150 }, { text: word, rate: 0.72 }]);
      if (window.matchMedia('(pointer: fine)').matches) this.ui.el.btnNext.focus();
    } else {
      this.completeRound({ word, sentence: round.sentence, stars: 0, attempts: 1, missed: true, level: this.level });
      this.phase = 'revealed';
      this.ui.showAnswer(word, { missed: true });
      this.ui.setPhase(last ? 'last' : 'correct');
      this.ui.setFeedback(`Not quite. The word is "${word}".`, 'bad');
      sfx.wrong();
      const hit = this.drainWrongMeter();
      this.pet.sad();
      const missLines = {
        fullness: '答錯啦…肚子餓了一點 🍎',
        happiness: '答錯啦…有啲悶 💛',
        energy: '答錯啦…有啲攰 ⚡',
      };
      this.ui.say(missLines[hit] || pick(["I'll try harder next time! 💪", 'So close! 🌈', 'Onto the next word! 🌟']), 2800);
      speech.say([{ text: 'The word is', rate: 0.9 }, { pause: 120 }, { text: word, rate: 0.7 }]);
      if (window.matchMedia('(pointer: fine)').matches) this.ui.el.btnNext.focus();
    }

    this.refreshHud();
    this.refreshWeatherLock();
    this.saveProgress();
  }

  completeRound(record) {
    this.results[this.roundIndex] = { id: this.rounds[this.roundIndex].id, ...record };
    this.stars = this.results.reduce((sum, r) => sum + (r ? r.stars : 0), 0);
    this.ui.setDots(this.results, this.rounds.length, this.roundIndex);
  }

  /** How many rounds in a row were answered correctly first try. */
  streak() {
    let n = 0;
    for (let i = this.results.length - 1; i >= 0 && this.results[i] && this.results[i].stars === 3; i--) n++;
    return n;
  }

  next() {
    if (this.state !== 'playing' || this.phase === 'input') return;
    sfx.click();
    if (this.roundIndex + 1 >= this.rounds.length) this.finish();
    else this.startRound(this.roundIndex + 1);
  }

  async finish() {
    this.state = 'finished';
    this.ui.hideGame();
    const total = this.rounds.length;
    const max = total * 3;
    const correctCount = this.results.filter((r) => r && !r.missed).length;
    const pattern = this.results.map((r) => (r && !r.missed ? 1 : 0));
    while (pattern.length < total) pattern.push(0);
    const ratio = this.stars / max;
    const title = ratio >= 0.9 ? 'Amazing!' : ratio >= 0.7 ? 'Great work!' : ratio >= 0.4 ? 'Good effort!' : 'Keep going!';
    const review = this.results.filter((r) => r && (r.missed || r.stars < 3));

    const daily = await import('../daily.js');
    const { proxiedImageUrl } = await import('../words.js');
    const dateStr = daily.hkDateString();
    this.sharePattern = pattern;
    this.sharePayload = daily.buildSharePayload(dateStr, pattern, correctCount);
    this.shareCard = null;
    const photos = (api.sharePhotos() || []).map((p) => {
      const raw = p.thumbUrl || p.imageUrl || '';
      const via = proxiedImageUrl(raw) || raw;
      return { imageUrl: via, thumbUrl: via };
    });

    this.ui.showEnd({
      title,
      stars: this.stars,
      max,
      review,
      correctCount,
      total,
      pattern,
      photos,
    });
    this.refreshLayout();
    sfx.fanfare();
    this.pet.setMood('joyful');
    this.pet.celebrate();
    speech.say([{ text: `${title} You got ${correctCount} out of ${total} correct.`, rate: 0.92 }]);
    this.saveProgress();

    // Pre-render the share card quietly (same as p5english).
    try {
      await this.buildShareCard();
    } catch (err) {
      console.warn('share card pre-render failed', err);
    }
  }

  async buildShareCard() {
    if (!this.sharePayload) return null;
    const { renderShareCard } = await import('./share-card.js');
    const photos = (api.sharePhotos() || []).map((p) => ({
      imageUrl: p.imageUrl || p.thumbUrl || '',
      thumbUrl: p.thumbUrl || p.imageUrl || '',
    }));
    this.shareCard = await renderShareCard({
      dateStr: this.sharePayload.d,
      pattern: this.sharePattern,
      score: this.sharePayload.sc,
      photos,
    });
    return this.shareCard;
  }

  async shareResults() {
    if (!this.sharePayload) return;
    const btn = this.ui.el.btnShare;
    btn.disabled = true;
    btn.textContent = 'Preparing…';
    this.ui.setShareStatus('');
    try {
      const daily = await import('../daily.js');
      const {
        renderShareCard,
        formatShareCaption,
        canShareFiles,
        copyImageToClipboard,
        downloadBlob,
      } = await import('./share-card.js');
      const card = this.shareCard || (await this.buildShareCard());
      const caption = formatShareCaption(this.sharePayload);
      this.ui.showSharePreview(card.dataUrl, {
        onDownload: () => {
          downloadBlob(card.blob, card.file.name);
          this.ui.setShareStatus('Downloaded the results image.');
        },
        onCopyImage: async () => {
          try {
            await copyImageToClipboard(card.blob);
            this.ui.setShareStatus('Copied the results image.');
          } catch {
            this.ui.setShareStatus('Could not copy the image — try Download.');
          }
        },
      });

      if (canShareFiles()) {
        try {
          await navigator.share({
            files: [card.file],
            title: '3D Spell-a-Pet',
            text: caption,
          });
          this.ui.setShareStatus('Shared!');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      // Fallback: copy caption + link (WhatsApp and others can paste it).
      const text = daily.formatShareText(this.sharePayload, daily.SHARE_SITE);
      try {
        await navigator.clipboard.writeText(text);
        this.ui.setShareStatus('Copied share text — paste it into WhatsApp or Messages.');
        this.ui.el.btnCopyShare.hidden = false;
      } catch {
        this.ui.setShareStatus('Long-press the image to share, or use WhatsApp.');
        this.ui.el.btnCopyShare.hidden = false;
      }
    } catch (err) {
      console.error(err);
      this.ui.setShareStatus('Could not build the results card. Try WhatsApp text share.');
      this.ui.el.btnCopyShare.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Share results 📤';
    }
  }

  async shareWhatsApp() {
    if (!this.sharePayload) return;
    const daily = await import('../daily.js');
    const text = daily.formatShareText(this.sharePayload, daily.SHARE_SITE);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener');
    this.ui.setShareStatus('Opening WhatsApp…');
  }

  async copyShareText() {
    if (!this.sharePayload) return;
    const daily = await import('../daily.js');
    const text = daily.formatShareText(this.sharePayload, daily.SHARE_SITE);
    try {
      await navigator.clipboard.writeText(text);
      this.ui.setShareStatus('Copied share text.');
    } catch {
      this.ui.setShareStatus('Copy failed — select the text from WhatsApp share instead.');
    }
  }

  again() {
    if (this.state !== 'finished') return;
    sfx.click();
    this.beginGame();
  }

  newPet() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

  // ---- pet care ----------------------------------------------------------

  canAct() {
    return this.state === 'playing' && this.pet && !this.pet.busy;
  }

  async feed() {
    if (!this.canAct()) return;
    sfx.click();
    if (this.treats < 1) {
      this.ui.say(`護理進度 ${this.careProgress}/${CARE_EVERY}，再答對就可以換蘋果或皮球！🍎⚽`, 3200);
      return;
    }
    if (this.stats.fullness > 92) {
      this.ui.say('我飽啦，唔使啦！😋', 2200);
      return;
    }
    this.treats--;
    this.stats.fullness = clampStat(this.stats.fullness + 30);
    this.stats.happiness = clampStat(this.stats.happiness + 5);
    this.refreshHud();
    this.saveProgress();
    this.ui.say('好味！🍎', 2000);
    await this.pet.eat();
  }

  async play() {
    if (!this.canAct()) return;
    sfx.click();
    if (this.treats < 1) {
      this.ui.say(`護理進度 ${this.careProgress}/${CARE_EVERY}，再答對就可以換蘋果或皮球！🍎⚽`, 3200);
      return;
    }
    if (this.stats.energy < 20) {
      this.ui.say('太攰啦，想休息先 💤', 2800);
      return;
    }
    this.treats--;
    this.stats.energy = clampStat(this.stats.energy - 18);
    this.stats.happiness = clampStat(this.stats.happiness + 25);
    this.refreshHud();
    this.saveProgress();
    this.ui.say('好玩！⚽', 2000);
    await this.pet.play();
  }

  async rest() {
    if (!this.canAct()) return;
    sfx.click();
    if (this.stats.energy > 92) {
      this.ui.say("I'm wide awake! ⚡", 2200);
      return;
    }
    this.stats.energy = clampStat(this.stats.energy + 40);
    this.refreshHud();
    this.saveProgress();
    this.ui.say('Zzz… 💤', 3000);
    await this.pet.nap();
  }

  /** Which mood the meters call for. */
  moodFor() {
    if (this.forcedMood) return this.forcedMood;
    const { fullness, happiness, energy } = this.stats;
    const worst = [['hungry', fullness], ['sleepy', energy], ['bored', happiness]].filter(([, v]) => v < LOW).sort((a, b) => a[1] - b[1]);
    if (worst.length) return worst[0][0];
    const min = Math.min(fullness, happiness, energy);
    return min >= JOYFUL || (this.boost > 0 && min >= LOW) ? 'joyful' : 'content';
  }

  tickStats(dt) {
    for (const key of STATS) this.stats[key] = clampStat(this.stats[key] - DECAY[key] * dt);
    this.boost = Math.max(0, this.boost - dt);
    if (this.pet) this.pet.setMood(this.moodFor());

    const prompts = {
      fullness: "I'm hungry! 🍎",
      happiness: "I'm bored. Let's play! ⚽",
      energy: "I'm sleepy 💤",
    };
    for (const key of STATS) {
      if (this.stats[key] < LOW && !this.warned[key]) {
        this.warned[key] = true;
        this.ui.say(prompts[key], 3200);
      } else if (this.stats[key] > 45) {
        this.warned[key] = false;
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer > 0.5) {
      this.hudTimer = 0;
      this.refreshHud();
    }
  }

  refreshHud() {
    this.ui.setStats(this.stats);
    this.ui.setCounts(this.treats, this.stars);
  }

  // ---- pointer -----------------------------------------------------------

  eggAt(x, y) {
    if (!this.stage) return null;
    for (const [id, egg] of Object.entries(this.eggs)) {
      if (egg.group.visible && this.stage.hits(x, y, [egg.group])) return id;
    }
    return null;
  }

  onPointer(e) {
    sfx.unlock();
    if (this.state === 'title') {
      const id = this.eggAt(e.clientX, e.clientY);
      if (id) {
        this.chooseEgg(id);
        return;
      }
    } else if (this.stage && this.pet && this.state !== 'hatching' && this.state !== 'loading') {
      const hits = this.stage.pickAll(e.clientX, e.clientY, [this.pet.root]);
      if (hits.length) {
        this.touch(this.pet.zoneOf(hits));
        return;
      }
    }
    // A tree or bush rustles when tapped, and now and then something jumps out.
    if (this.critters && this.stage) this.critters.tap(this.stage.spotAt(e.clientX, e.clientY));
  }

  onHover(e) {
    let pointer = false;
    if (this.state === 'title') pointer = !!this.eggAt(e.clientX, e.clientY);
    else if (this.stage && this.pet && this.state !== 'hatching') pointer = this.stage.hits(e.clientX, e.clientY, [this.pet.root]);
    if (!pointer && this.critters && this.stage) pointer = !!this.stage.spotAt(e.clientX, e.clientY);
    this.canvas.style.cursor = pointer ? 'pointer' : 'default';
  }

  /** The player tapped a part of the pet: react, say something, cheer it up. */
  touch(zone) {
    if (!zone || !this.pet || !this.pet.react(zone)) return;
    this.stats.happiness = clampStat(this.stats.happiness + 3);
    const lines = {
      head: ['Mmm, that feels nice! 💕', 'A head rub! ✨'],
      ear: ['That tickles! 👂', 'My ears! 🐾'],
      eye: ['Ouch, my eye! 👀', 'Careful! 😆'],
      mouth: ['Hehehe! 😄', 'That tickles! 🤭'],
      nose: ['Ah… ah… choo! 🤧', 'My nose! 👃'],
      neck: ['Eek, that tickles! 😂', 'Not the neck! 🙈'],
      arm: ['High five! ✋', 'Up top! ⭐'],
      leg: ['Hey, my toes! 🐾', 'My foot! 🦶'],
      tail: ['My tail! 🙀', 'Careful with the tail! 😺'],
      belly: ['Hehe! 💕', 'That tickles! ✨', 'Hello! 🐾'],
      body: ['Hehe! 💕', 'That tickles! ✨', 'Hello! 🐾'],
    };
    const part = zone.replace(/[LR]$/, '');
    this.ui.say(pick(lines[part] || lines.body), 1800);
    this.refreshHud();
  }

  // ---- settings and saving -----------------------------------------------


  /** Correct-answer rewards: weather unlock every 10, apple/ball every 3. */
  awardCorrectRewards() {
    const out = { weather: false, care: false };
    this.careProgress += 1;
    if (this.careProgress >= CARE_EVERY) {
      this.careProgress = 0;
      this.treats += 1;
      out.care = true;
    }
    this.weatherProgress += 1;
    if (this.weatherProgress >= WEATHER_EVERY) {
      this.weatherProgress = 0;
      this.weatherUnlocks += 1;
      out.weather = true;
    }
    return out;
  }

  /** Drain a different HUD meter than the previous wrong answer. */
  drainWrongMeter() {
    const prev = this.lastWrongStat;
    let idx = WRONG_ORDER.indexOf(prev);
    idx = idx < 0 ? 0 : (idx + 1) % WRONG_ORDER.length;
    const key = WRONG_ORDER[idx];
    this.stats[key] = clampStat(this.stats[key] - WRONG_DRAIN);
    this.lastWrongStat = key;
    return key;
  }

  /** True when the weather menu may open (has an unlock). */
  canOpenWeather() {
    return this.weatherUnlocks > 0;
  }

  /** Locked weather tap: explain progress toward the next unlock. */
  onWeatherLocked() {
    sfx.click();
    this.ui.say(`天氣進度 ${this.weatherProgress}/${WEATHER_EVERY}，再答對就可以換天氣啦！🌤️`, 3200);
  }

  /**
   * Apply a scene without spending an unlock (load / ?weather= preview).
   * `auto` is treated as sunny — free cycling is off in normal play.
   */
  applyWeather(id, seconds = 4) {
    const known = (name) => WEATHER_LIST.some((w) => w.id === name);
    let sceneId = id === 'auto' || !known(id) ? 'sunny' : id;
    this.weatherChoice = sceneId;
    if (!this.weather) {
      const scene = WEATHER_MENU.find((w) => w.id === sceneId) || WEATHER_MENU[0];
      this.ui.setWeather(scene.icon, scene.label, sceneId);
      this.refreshWeatherLock();
      return;
    }
    this.weather.auto = false;
    if (this.weather.name !== sceneId) this.weather.set(sceneId, seconds);
    else if (seconds <= 0) this.weather.set(sceneId, 0);
    this.showWeather();
    this.refreshWeatherLock();
  }

  /**
   * Player spent an unlock to pick a scene (or 隨機 for one random scene).
   * Does not re-enable free auto-cycling.
   */
  setWeather(id, save = true) {
    if (save) {
      if (this.weatherUnlocks < 1) {
        this.onWeatherLocked();
        return;
      }
      const current = this.weather ? this.weather.name : this.weatherChoice;
      if (id !== 'auto' && id === current) {
        this.ui.say('而家已經係呢個天氣啦！', 2000);
        this.toggleWeatherMenuSafe();
        return;
      }
      this.weatherUnlocks -= 1;
      this.weatherTouched = true;
    }
    let sceneId = id;
    if (id === 'auto') {
      const names = WEATHER_LIST.map((w) => w.id).filter((n) => n !== (this.weather && this.weather.name));
      sceneId = names[Math.floor(Math.random() * names.length)] || 'sunny';
    }
    this.applyWeather(sceneId, save ? 4 : 0);
    if (save) {
      this.toggleWeatherMenuSafe();
      this.ui.say('天氣轉咗啦！✨', 2200);
      this.saveProgress();
    }
  }

  showWeather() {
    const id = this.weather ? this.weather.name : this.weatherChoice;
    const scene = WEATHER_LIST.find((w) => w.id === id) || WEATHER_LIST[0];
    this.ui.setWeather(scene.icon, scene.label, this.weatherChoice);
    this.refreshWeatherLock();
  }

  refreshWeatherLock() {
    this.ui.setWeatherLock(!this.canOpenWeather(), this.weatherProgress, WEATHER_EVERY, this.weatherUnlocks);
  }

  setSound(on) {
    this.sound = on;
    speech.setEnabled(on);
    sfx.enabled = on;
    this.ui.setSound(on);
  }

  toggleSound() {
    this.setSound(!this.sound);
    this.saveProgress();
  }

  saveProgress() {
    if (!this.character || this.state === 'loading' || this.state === 'title') return;
    const data = {
      v: 1,
      character: this.character.id,
      petName: this.petName,
      level: this.level || 'p5',
      index: this.results.length,
      total: this.rounds.length,
      results: this.results,
      stats: this.stats,
      treats: this.treats,
      careProgress: this.careProgress,
      weatherUnlocks: this.weatherUnlocks,
      weatherProgress: this.weatherProgress,
      lastWrongStat: this.lastWrongStat,
      sound: this.sound,
      weather: this.weatherChoice,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* storage may be unavailable (private mode); the game still works */
    }
  }
}

// Start the game. If even the set-up throws, say so on the loading screen
// instead of leaving it there.
try {
  window.game = new Game();
} catch (err) {
  console.error(err);
  const [title, detail] = describeFailure(err);
  showStartError(title, detail);
}
