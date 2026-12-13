// Duskline sound: everything synthesized with WebAudio — water, gulls,
// crickets, splashes, reel clicks and a small catch jingle. No audio files.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambient = null;
    this.reelTimer = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbient();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  noiseBuffer(seconds = 1) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  startAmbient() {
    const ctx = this.ctx;
    // Lapping water: looped noise through a slowly breathing lowpass.
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(filter.frequency);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.07;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 0.025;
    lfo2.connect(lfo2Gain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
    lfo2.start();
    this.ambient = { gain, filter };
  }

  tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { freq = 900, vol = 0.14, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(Math.max(0.2, dur));
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  pluck(freq, delay = 0, vol = 0.15) {
    this.tone(freq, 0.5, { type: 'triangle', vol, delay });
    this.tone(freq * 2, 0.22, { type: 'sine', vol: vol * 0.35, delay });
  }

  handle(event) {
    if (!this.ctx) return;
    switch (event.type) {
      case 'cast':
        this.noise(0.35, { freq: 1400, vol: 0.05, q: 2 });
        break;
      case 'plop':
        this.tone(320, 0.16, { slide: -190, vol: 0.14 });
        this.noise(0.18, { freq: 700, vol: 0.06 });
        break;
      case 'nibble':
        this.tone(520, 0.07, { slide: -160, vol: 0.045 });
        break;
      case 'bite':
        this.noise(0.3, { freq: 1100, vol: 0.16 });
        this.tone(880, 0.14, { type: 'triangle', vol: 0.12 });
        this.tone(1174, 0.2, { type: 'triangle', vol: 0.12, delay: 0.09 });
        break;
      case 'hook':
        this.noise(0.4, { freq: 800, vol: 0.2 });
        this.tone(196, 0.3, { type: 'triangle', vol: 0.14, slide: 60 });
        break;
      case 'surge':
        this.noise(0.35, { freq: 600, vol: 0.07 });
        break;
      case 'snap':
        this.noise(0.12, { freq: 2600, vol: 0.2, q: 3 });
        this.tone(1200, 0.35, { slide: -900, vol: 0.1 });
        break;
      case 'escape':
      case 'miss':
      case 'scare':
        this.noise(0.3, { freq: 900, vol: 0.1 });
        this.tone(392, 0.3, { type: 'triangle', vol: 0.08, slide: -110 });
        break;
      case 'catch': {
        const base = { junk: 262, common: 392, uncommon: 440, rare: 523, legendary: 587 }[event.rarity] ?? 392;
        const notes = [1, 1.25, 1.5, 2];
        notes.forEach((m, i) => this.pluck(base * m, i * 0.11, 0.14));
        if (event.rarity === 'legendary' || event.rarity === 'rare') {
          this.pluck(base * 2.5, 0.48, 0.13);
          this.pluck(base * 3, 0.6, 0.11);
        }
        this.noise(0.35, { freq: 1000, vol: 0.1 });
        break;
      }
      case 'buy':
        this.pluck(784, 0, 0.12);
        this.pluck(1046, 0.09, 0.12);
        break;
      case 'deny':
        this.tone(174, 0.22, { type: 'square', vol: 0.05 });
        break;
      case 'open':
        this.tone(660, 0.08, { type: 'triangle', vol: 0.06 });
        break;
      case 'duskbell':
        this.tone(523, 1.4, { type: 'sine', vol: 0.12 });
        this.tone(784, 1.2, { type: 'sine', vol: 0.06, delay: 0.02 });
        break;
      case 'dayend':
        [392, 330, 262].forEach((f, i) => this.pluck(f, i * 0.22, 0.12));
        break;
      case 'start':
        [262, 392, 523].forEach((f, i) => this.pluck(f, i * 0.13, 0.11));
        break;
      default:
        break;
    }
  }

  // Continuous reel clicks + line creak while fighting a fish.
  fightTick(dt, held, tension) {
    if (!this.ctx || this.muted) return;
    this.reelTimer -= dt;
    if (held && this.reelTimer <= 0) {
      this.reelTimer = 0.055;
      this.noise(0.03, { freq: 2200, vol: 0.035, q: 4 });
    }
    if (tension > 78 && Math.random() < dt * 2.2) {
      this.tone(300 + tension * 6, 0.16, { type: 'sawtooth', vol: 0.018, slide: 120 });
    }
  }

  // Occasional gull by day, crickets by night.
  ambienceTick(dt, phaseId) {
    if (!this.ctx || this.muted) return;
    if ((phaseId === 'dawn' || phaseId === 'day') && Math.random() < dt * 0.05) {
      const f = 1300 + Math.random() * 500;
      this.tone(f, 0.22, { type: 'sine', vol: 0.03, slide: -420 });
      this.tone(f * 0.94, 0.18, { type: 'sine', vol: 0.024, slide: -380, delay: 0.26 });
    }
    if (phaseId === 'night' && Math.random() < dt * 1.6) {
      this.tone(4200 + Math.random() * 600, 0.05, { type: 'sine', vol: 0.012 });
    }
  }
}
