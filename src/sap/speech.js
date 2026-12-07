// Speech: prefer 3dspelling static MP3s, fall back to Web Speech API (en-GB).

const PREFERRED_VOICES = [
  'Google UK English Female',
  'Microsoft Sonia',
  'Microsoft Libby',
  'Karen',
  'Daniel',
];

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

class Speech {
  constructor() {
    this.supported =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      'SpeechSynthesisUtterance' in window;
    this.enabled = true;
    this.voice = null;
    this.speaking = false;
    this.listeners = new Set();
    this.sequence = 0;
    this.keepAlive = [];
    this.audio = null;

    if (this.supported) {
      this.pickVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this.pickVoice());
    }
  }

  pickVoice() {
    const voices = window.speechSynthesis.getVoices().filter((v) => /^en(-|_|$)/i.test(v.lang));
    if (!voices.length) return;
    const score = (v) => {
      let s = 0;
      if (/en-GB/i.test(v.lang)) s += 20;
      if (v.localService) s += 2;
      return s;
    };
    this.voice = voices.slice().sort((a, b) => score(b) - score(a))[0];
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this.speaking);
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.stop();
  }

  stop() {
    this.sequence++;
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
      } catch {
        /* ignore */
      }
      this.audio = null;
    }
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    if (this.speaking) {
      this.speaking = false;
      this.notify();
    }
  }

  async playMp3(url, isCurrent) {
    if (!url) return false;
    try {
      const head = await fetch(url, { method: 'GET', cache: 'force-cache' });
      if (!isCurrent()) return false;
      if (!head.ok) return false;
    } catch {
      return false;
    }
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.audio = audio;
      const done = (ok) => {
        if (this.audio === audio) this.audio = null;
        resolve(ok);
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.play()?.catch(() => done(false));
    });
  }

  async say(parts, { onPart } = {}) {
    if (!this.enabled) return false;
    const id = ++this.sequence;
    const wasSpeaking = this.speaking;
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
      } catch {
        /* ignore */
      }
      this.audio = null;
    }
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    if (!wasSpeaking) {
      this.speaking = true;
      this.notify();
    }

    try {
      for (const part of parts) {
        if (id !== this.sequence) return false;
        if (part.pause) {
          await new Promise((r) => setTimeout(r, part.pause));
          continue;
        }
        if (onPart) onPart(part);
        const url = part.audioUrl || '';
        const played = url ? await this.playMp3(url, () => id === this.sequence) : false;
        if (!played && part.text && this.supported) {
          await this.utter(part.text, part, () => id === this.sequence);
        } else if (!played && part.text && !this.supported) {
          /* silent skip */
        }
      }
      return id === this.sequence;
    } finally {
      if (id === this.sequence) {
        this.speaking = false;
        this.notify();
      }
    }
  }

  utter(text, { rate = 0.88, pitch = 1.08, volume = 1 } = {}, isCurrent = () => true) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.lang = this.voice ? this.voice.lang : 'en-GB';
      u.rate = rate;
      u.pitch = pitch;
      u.volume = volume;

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        const i = this.keepAlive.indexOf(u);
        if (i >= 0) this.keepAlive.splice(i, 1);
        resolve();
      };
      const timer = setTimeout(finish, 2000 + text.length * 160);
      u.onend = finish;
      u.onerror = finish;
      this.keepAlive.push(u);
      setTimeout(() => {
        if (!isCurrent()) {
          finish();
          return;
        }
        try {
          synth.speak(u);
        } catch {
          finish();
        }
      }, 60);
    });
  }
}

export const speech = new Speech();