import { MUSIC_CUES, type MusicCue, type MusicCueDef } from './music';

const MUTE_KEY = 'sla-muted';
/** The music bus at rest. Recorded cues sit about 13 dB under the dialogue blips' peak at this level. */
const MUSIC_LEVEL = 0.2;

export type Sfx =
  | 'ui'
  | 'heartbeat'
  | 'static'
  | 'notify'
  | 'bell'
  | 'complete'
  | 'transition'
  | 'step'
  | 'ring'
  | 'bonk'
  | 'sizzle'
  | 'pour'
  | 'pop'
  | 'coin'
  | 'buzz'
  | 'scribble'
  | 'whoosh'
  | 'heart'
  | 'baa'
  | 'thud'
  | 'stamp'
  | 'flip'
  | 'star'
  | 'wake'
  | 'drain'
  | 'bleep'
  | 'grumble'
  | 'crash'
  | 'siren'
  | 'vibrate'
  | 'drip';

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

/**
 * Moves a gain from `from` to `to` over `secs` on a quarter sine, so a cue
 * fading in under one fading out keeps the overall loudness steady (an
 * exponential ramp from silence stays near zero for most of the fade, which
 * leaves a hole in the middle of a crossfade).
 */
function equalPower(param: AudioParam, at: number, from: number, to: number, secs: number): void {
  const steps = 32;
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    // Rising: sin from 0 to 1. Falling: cos from 1 to 0.
    curve[i] = to > from ? from + (to - from) * Math.sin((t * Math.PI) / 2) : to + (from - to) * Math.cos((t * Math.PI) / 2);
  }
  // Hold wherever an earlier fade had got to (a cue cut off mid-fade-in), then curve from there.
  const hold = (param as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam }).cancelAndHoldAtTime;
  try {
    if (hold) hold.call(param, at);
    else {
      // No hold (Firefox): clear everything, including a curve still running, from the current value.
      param.cancelScheduledValues(0);
      param.setValueAtTime(from, at);
    }
    param.setValueCurveAtTime(curve, at, Math.max(0.05, secs));
  } catch {
    // A browser that won't lay the curve over what's there jumps to the end value instead.
    try {
      param.cancelScheduledValues(0);
      param.value = to;
    } catch {
      /* leave it */
    }
  }
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private music: AudioBufferSourceNode | null = null;
  /** The synthesized loop's own level: up when no recorded cue can play, down when one does. */
  private synthGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;
  private available = true;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  unlock(): void {
    if (!this.available) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        this.available = false;
        return;
      }
      if (!this.ctx) {
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = MUSIC_LEVEL;
        this.musicGain.connect(this.master);
        this.master.connect(this.ctx.destination);
      }
      void this.ctx.resume();
      this.applyVolume();
      this.ensureMusic();
      this.startCue();
    } catch {
      this.available = false;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.unlock();
    this.applyVolume();
    return this.muted;
  }

  /**
   * The recorded soundtrack. One cue plays at a time, through the music bus
   * (so duckMusic and mute apply), and a new cue crossfades over the old one.
   * Before the first gesture the cue is only remembered; unlock starts it.
   * If a cue's file can't load or play, the synthesized loop fades back in.
   */
  private cueId: MusicCue | null | undefined = undefined;
  private cue?: { id: MusicCue; el: HTMLAudioElement; src?: MediaElementAudioSourceNode; gain: GainNode | null; failed: boolean; rateTimer?: number };
  /** The cue a mini-game with its own music took over from, and where it had got to. */
  private cueStack: Array<{ id: MusicCue | null | undefined; at: number }> = [];
  /** Set by popCue: the cue about to start picks up where it left off. */
  private resumeNext?: { id: MusicCue; at: number };

  /** Crossfades to a cue. null fades the soundtrack out; undefined (or the cue already playing) changes nothing. */
  setCue(id: MusicCue | null | undefined, fade = 1.6): void {
    if (id === undefined || id === this.cueId) return;
    this.cueId = id;
    this.startCue(fade);
  }

  /** The cue that is meant to be playing (null for silence, undefined before any was set). */
  get currentCue(): MusicCue | null | undefined {
    return this.cueId;
  }

  /** Plays a cue over the scene's for a while (a mini-game's own music). popCue brings the scene's back. */
  pushCue(id: MusicCue, fade = 0.8): void {
    this.cueStack.push({ id: this.cueId, at: this.cue && this.cue.id === this.cueId ? this.cue.el.currentTime : 0 });
    this.setCue(id, fade);
  }

  popCue(fade = 1.2): void {
    if (!this.cueStack.length) return;
    const { id: back, at } = this.cueStack.pop()!;
    if (back) this.resumeNext = { id: back, at };
    // Back to the scene's cue, even if that was "nothing set yet".
    if (back === undefined) {
      this.cueId = undefined;
      this.startCue(fade);
    } else this.setCue(back, fade);
    this.resumeNext = undefined;
  }

  private startCue(fade = 1.6): void {
    if (!this.ctx || !this.musicGain) return;
    const id = this.cueId;
    const live = this.cue;
    if (live && live.id === id) {
      // Already the one playing (every click calls unlock, and so this): make sure it runs.
      // A cue that failed stays failed, with the synth standing in, rather than reloading on every click.
      if (!live.failed && !this.muted && live.el.paused) void live.el.play().catch((e: unknown) => this.playRefused(live, e));
      return;
    }
    this.releaseCue(fade);
    // Muted: nothing to hear, so nothing to download. Unmuting calls unlock, which starts it.
    if (this.muted && id) return;
    if (!id) {
      // No cue yet: the synthesized loop carries on as before. Silence: it goes too.
      this.synthLevel(id === undefined ? 1 : 0, fade);
      return;
    }
    const def: MusicCueDef = MUSIC_CUES[id];
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = true;
      const c: NonNullable<typeof this.cue> = { id, el, gain: null, failed: false };
      el.addEventListener('error', () => this.cueFailed(c), { once: true });
      const resume = this.resumeNext?.id === id ? this.resumeNext.at : 0;
      if (resume > 0) el.addEventListener('loadedmetadata', () => (el.currentTime = resume % (el.duration || Infinity)), { once: true });
      el.src = def.url;
      const src = this.ctx.createMediaElementSource(el);
      c.src = src;
      c.gain = this.ctx.createGain();
      c.gain.gain.value = 0;
      equalPower(c.gain.gain, this.ctx.currentTime, 0, def.volume, fade);
      src.connect(c.gain).connect(this.musicGain);
      this.cue = c;
      if (def.rate) {
        const { from, to, secs } = def.rate;
        el.playbackRate = from;
        // The ramp runs from when the music is actually heard.
        el.addEventListener(
          'playing',
          () => {
            if (this.cue !== c) return;
            const started = performance.now();
            c.rateTimer = window.setInterval(() => {
              const t = Math.min(1, (performance.now() - started) / 1000 / secs);
              el.playbackRate = from + (to - from) * t;
              if (t >= 1) window.clearInterval(c.rateTimer);
            }, 250);
          },
          { once: true },
        );
      }
      this.synthLevel(0, fade);
      void el.play().catch((e: unknown) => this.playRefused(c, e));
    } catch {
      this.synthLevel(1, fade);
    }
  }

  /**
   * play() refused. If the browser wants a gesture first (NotAllowedError), the
   * cue is fine: the next click's unlock tries again. Anything else, it failed.
   */
  private playRefused(c: NonNullable<typeof this.cue>, e: unknown): void {
    if (e instanceof DOMException && e.name === 'NotAllowedError') return;
    if (e instanceof DOMException && e.name === 'AbortError') return; // paused or released before it started
    this.cueFailed(c);
  }

  /** A cue that can't play hands the music back to the synthesized loop. */
  private cueFailed(c: NonNullable<typeof this.cue>): void {
    c.failed = true;
    if (this.cue === c) this.synthLevel(1, 0.8);
  }

  /** Fades the playing cue out over `fade` seconds and lets the element go. */
  private releaseCue(fade: number): void {
    const c = this.cue;
    this.cue = undefined;
    if (!c) return;
    window.clearInterval(c.rateTimer);
    const end = () => {
      c.el.pause();
      c.el.removeAttribute('src');
      c.el.load();
      c.src?.disconnect();
      c.gain?.disconnect();
    };
    if (!c.gain || !this.ctx || fade <= 0 || c.el.paused) return end();
    equalPower(c.gain.gain, this.ctx.currentTime, c.gain.gain.value, 0, fade);
    window.setTimeout(end, fade * 1000 + 150);
  }

  private synthLevel(level: number, fade: number): void {
    if (!this.ctx || !this.synthGain) return;
    this.synthGain.gain.setTargetAtTime(level, this.ctx.currentTime, Math.max(0.02, fade / 3));
  }

  /** Lowers the background music while a mini-game or cutscene wants focus. */
  duckMusic(ducked: boolean, level = 0.1): void {
    if (!this.ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(ducked ? level : MUSIC_LEVEL, this.ctx.currentTime, 0.25);
  }

  /**
   * A recorded score for a cutscene, streamed from a file rather than decoded
   * whole. It runs through the master gain, so the mute button silences it
   * like everything else. If the file fails to load, nothing plays and
   * nothing breaks.
   */
  private score?: { el: HTMLAudioElement; gain: GainNode | null; failed: boolean; level: number };

  /** Starts loading a score and parks it at `at` seconds, ready to play. */
  loadScore(url: string, at: number, level: number): void {
    this.stopScore(0);
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      const s = { el, gain: null as GainNode | null, failed: false, level };
      el.addEventListener('error', () => (s.failed = true), { once: true });
      el.addEventListener('loadedmetadata', () => (el.currentTime = Math.min(at, Math.max(0, el.duration - 1))), { once: true });
      // If the player lingers past the end, it comes round again from the build, softer.
      el.addEventListener('ended', () => {
        if (this.score !== s || !s.gain || !this.ctx) return;
        el.currentTime = at;
        s.gain.gain.setTargetAtTime(s.level * 0.55, this.ctx.currentTime, 0.5);
        void el.play().catch(() => undefined);
      });
      el.src = url;
      el.load();
      this.score = s;
    } catch {
      this.score = undefined;
    }
  }

  /** Plays the loaded score, fading in over `fadeIn` seconds. */
  playScore(fadeIn: number): void {
    const s = this.score;
    if (!s || s.failed || !this.ctx || !this.master) return;
    try {
      if (!s.gain) {
        const src = this.ctx.createMediaElementSource(s.el);
        s.gain = this.ctx.createGain();
        src.connect(s.gain).connect(this.master);
      }
      const now = this.ctx.currentTime;
      s.gain.gain.cancelScheduledValues(now);
      s.gain.gain.setValueAtTime(0.0001, now);
      s.gain.gain.exponentialRampToValueAtTime(s.level, now + Math.max(0.05, fadeIn));
      void s.el.play().catch(() => (s.failed = true));
    } catch {
      s.failed = true;
    }
  }

  /** Fades the score out over `secs` and lets it go. */
  stopScore(secs: number): void {
    const s = this.score;
    this.score = undefined;
    if (!s) return;
    const end = () => {
      s.el.pause();
      s.el.removeAttribute('src');
      s.el.load();
    };
    if (!s.gain || !this.ctx || secs <= 0) return end();
    const now = this.ctx.currentTime;
    s.gain.gain.cancelScheduledValues(now);
    s.gain.gain.setValueAtTime(Math.max(0.0001, s.gain.gain.value), now);
    s.gain.gain.exponentialRampToValueAtTime(0.0001, now + secs);
    window.setTimeout(end, secs * 1000 + 100);
  }

  /** Recorded one-shots, decoded once and kept by key. A file that fails to load is remembered as null and never plays. */
  private samples = new Map<string, AudioBuffer>();

  private sampleLoads = new Map<string, Promise<boolean>>();

  /**
   * Fetches and decodes a sample ahead of time. Safe to call before the audio
   * is unlocked, and more than once: every call gets the same load, which
   * resolves true once the sample can play. A failed load can be tried again.
   */
  loadSample(key: string, url: string): Promise<boolean> {
    const known = this.sampleLoads.get(key);
    if (known) return known;
    const load = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status}`);
        const data = await res.arrayBuffer();
        // An offline context decodes before the real one exists; the buffer plays in any context.
        const Offline = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
        const decoder = this.ctx ?? (Offline ? new Offline(2, 1, 44100) : null);
        if (!decoder) throw new Error('no decoder');
        this.samples.set(key, await decoder.decodeAudioData(data));
        return true;
      } catch {
        this.sampleLoads.delete(key);
        return false;
      }
    })();
    this.sampleLoads.set(key, load);
    return load;
  }

  /** Wakes a context the browser suspended (it was unlocked by an earlier gesture). Never creates one. */
  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  /**
   * Plays part of a loaded sample: from `offset` seconds, for `secs`, fading
   * in over `fadeIn`. `grit` (0 to 1) blends in a clipped, bit-crushed copy
   * under the clean one, so it can sit in a glitch while the original stays
   * clear on top. Returns a function that cuts it dead. Does nothing if the
   * sample isn't loaded, or the sound is muted.
   */
  playSample(key: string, opts: { offset?: number; secs?: number; fadeIn?: number; gain?: number; grit?: number } = {}): () => void {
    const buf = this.samples.get(key);
    if (!buf || !this.ready()) return () => undefined;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const { offset = 0, fadeIn = 0.05, gain = 0.5, grit = 0 } = opts;
    const secs = Math.min(opts.secs ?? buf.duration - offset, buf.duration - offset);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(gain, now + Math.max(0.01, fadeIn));
    out.connect(this.master!);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(out);
    if (grit > 0) {
      // Clipped and crushed to a few levels, as a layer under the clean voice.
      const crush = ctx.createWaveShaper();
      const curve = new Float32Array(2048);
      for (let i = 0; i < curve.length; i += 1) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.round(Math.tanh(x * 5) * 7) / 7;
      }
      crush.curve = curve;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 700;
      const wet = ctx.createGain();
      wet.gain.value = grit;
      src.connect(crush).connect(hp).connect(wet).connect(out);
    }
    src.start(now, offset, secs);
    let cut = false;
    return () => {
      if (cut) return;
      cut = true;
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 0.008);
      try {
        src.stop(t + 0.01);
      } catch {
        /* already stopped */
      }
    };
  }

  /** Sets the ambience bed's level (1 is as made), smoothly. */
  ambienceLevel(level: number): void {
    if (!this.ctx || !this.bedGain) return;
    this.bedGain.gain.setTargetAtTime(Math.max(0.0001, level), this.ctx.currentTime, 0.3);
  }

  private bedGain?: GainNode;
  private bed?: { stop: () => void };

  /**
   * A quiet room at night: low air and a fridge-like hum, with rain on the
   * window if asked. One bed plays at a time; null stops it.
   */
  ambience(kind: 'room' | 'rain' | null): void {
    this.bed?.stop();
    this.bed = undefined;
    this.bedGain = undefined;
    if (!kind || !this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(1, now + 0.6);
    // A separate level, so a scene can sit the bed under music without touching the fade.
    const level = ctx.createGain();
    out.connect(level).connect(this.master!);
    this.bedGain = level;
    const seconds = 4;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    // Brown-ish noise: air in a room.
    let last = 0;
    for (let i = 0; i < d.length; i += 1) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const nodes: AudioScheduledSourceNode[] = [];
    const air = ctx.createBufferSource();
    air.buffer = buf;
    air.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.16;
    air.connect(lp).connect(airGain).connect(out);
    nodes.push(air);
    // Mains hum, barely there.
    const hum = ctx.createOscillator();
    hum.frequency.value = 60;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.006;
    hum.connect(humGain).connect(out);
    nodes.push(hum);
    if (kind === 'rain') {
      const white = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const w = white.getChannelData(0);
      for (let i = 0; i < w.length; i += 1) w[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 3 : 1);
      const rain = ctx.createBufferSource();
      rain.buffer = white;
      rain.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      bp.Q.value = 0.5;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.035;
      rain.connect(bp).connect(rainGain).connect(out);
      nodes.push(rain);
    }
    for (const n of nodes) n.start(now);
    this.bed = {
      stop: () => {
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
        out.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        for (const n of nodes) n.stop(t + 0.1);
      },
    };
  }

  play(name: Sfx): void {
    if (!this.ready()) return;
    const now = this.ctx!.currentTime;
    switch (name) {
      case 'ui':
        this.tone(587.33, 0.055, 'triangle', 0.045, now);
        this.tone(880, 0.045, 'sine', 0.025, now + 0.02);
        break;
      case 'notify':
        this.tone(220, 0.08, 'triangle', 0.045, now);
        this.tone(174.61, 0.11, 'triangle', 0.04, now + 0.1);
        break;
      case 'bell':
        this.tone(783.99, 0.22, 'sine', 0.05, now);
        this.tone(659.25, 0.28, 'triangle', 0.045, now + 0.15);
        break;
      case 'complete':
        this.tone(523.25, 0.09, 'triangle', 0.045, now);
        this.tone(659.25, 0.09, 'triangle', 0.045, now + 0.08);
        this.tone(783.99, 0.16, 'sine', 0.05, now + 0.16);
        this.tone(1046.5, 0.22, 'sine', 0.04, now + 0.26);
        break;
      case 'transition':
        this.tone(392, 0.26, 'sine', 0.04, now, -70);
        break;
      case 'step':
        this.tone(165, 0.035, 'sine', 0.014);
        break;
      case 'ring':
        for (let i = 0; i < 3; i += 1) {
          this.tone(1318.5, 0.035, 'square', 0.018, now + i * 0.08);
          this.tone(1568, 0.035, 'square', 0.018, now + i * 0.08 + 0.04);
        }
        break;
      case 'bonk':
        this.tone(260, 0.13, 'square', 0.05, now, -150);
        this.noise(0.05, 0.05, now, 'lowpass', 1200);
        break;
      case 'sizzle':
        this.noise(0.28, 0.012, now, 'highpass', 3500);
        break;
      case 'crash':
        this.noise(0.3, 0.07, now, 'highpass', 1800);
        for (let i = 0; i < 4; i += 1) this.tone(1900 + Math.random() * 1400, 0.05, 'triangle', 0.025, now + 0.03 + i * 0.045);
        break;
      case 'siren':
        for (let i = 0; i < 4; i += 1) this.tone(i % 2 ? 660 : 880, 0.19, 'square', 0.018, now + i * 0.2);
        break;
      case 'pour':
        this.noise(0.09, 0.03, now, 'lowpass', 700);
        this.tone(240 + Math.random() * 60, 0.06, 'sine', 0.02, now, 80);
        break;
      case 'pop':
        this.tone(520, 0.07, 'sine', 0.06, now, 380);
        break;
      case 'coin':
        this.tone(987.77, 0.06, 'square', 0.028, now);
        this.tone(1318.51, 0.16, 'square', 0.028, now + 0.06);
        break;
      case 'buzz':
        this.tone(130, 0.16, 'square', 0.03, now);
        this.tone(123, 0.16, 'square', 0.025, now);
        break;
      case 'scribble':
        this.noise(0.07, 0.035, now, 'bandpass', 2600);
        this.noise(0.06, 0.03, now + 0.09, 'bandpass', 3200);
        this.noise(0.05, 0.025, now + 0.17, 'bandpass', 2800);
        break;
      case 'whoosh':
        this.noise(0.22, 0.03, now, 'bandpass', 500, 2200);
        break;
      case 'heart':
        this.tone(659.25, 0.08, 'sine', 0.045, now);
        this.tone(880, 0.08, 'sine', 0.045, now + 0.07);
        this.tone(1318.51, 0.2, 'sine', 0.04, now + 0.14);
        break;
      case 'baa':
        this.baa(now);
        break;
      case 'vibrate':
        // A phone face-down on a hard floor: two buzzes, with the case rattling.
        for (const t of [0, 0.5]) {
          this.rattle(now + t, 0.36);
        }
        break;
      case 'drip':
        // A drop landing in a steel sink.
        this.tone(1180 + Math.random() * 160, 0.07, 'sine', 0.05, now, 700);
        this.tone(2400, 0.03, 'sine', 0.012, now + 0.01);
        break;
      case 'thud':
        this.tone(110, 0.22, 'sine', 0.09, now, -60);
        this.noise(0.08, 0.04, now, 'lowpass', 400);
        break;
      case 'stamp':
        this.noise(0.05, 0.06, now, 'lowpass', 900);
        this.tone(170, 0.09, 'triangle', 0.05, now, -40);
        break;
      case 'flip':
        this.noise(0.06, 0.025, now, 'bandpass', 1800);
        break;
      case 'star':
        this.tone(1046.5, 0.08, 'sine', 0.035, now);
        this.tone(1567.98, 0.18, 'sine', 0.03, now + 0.06);
        break;
      case 'wake':
        this.tone(392, 0.07, 'triangle', 0.04, now);
        this.tone(523.25, 0.07, 'triangle', 0.04, now + 0.07);
        this.tone(783.99, 0.14, 'triangle', 0.04, now + 0.14);
        break;
      case 'heartbeat':
        this.tone(62, 0.16, 'sine', 0.22, now, -18);
        this.tone(55, 0.2, 'sine', 0.16, now + 0.19, -14);
        break;
      case 'static':
        for (let i = 0; i < 5; i += 1) {
          this.tone(900 + Math.random() * 2600, 0.03, 'square', 0.012, now + i * 0.018, Math.random() * 800 - 400);
        }
        break;
      case 'drain':
        this.tone(440, 0.16, 'triangle', 0.035, now, -200);
        break;
      case 'bleep':
        this.flat(1000, 0.3, 0.03, now);
        break;
      case 'grumble':
        for (let i = 0; i < 6; i += 1) {
          this.tone(110 + Math.random() * 70, 0.07, 'sawtooth', 0.02, now + i * 0.065, Math.random() * 40 - 20);
        }
        break;
    }
  }

  /**
   * The STRESS sting. A tick for every few percent while the number counts (pitch climbing with it),
   * a riser underneath from the strained tier up, then the landing: a sub hit, a crack and a
   * metallic, slightly-off ring, heavier and dirtier at 80%+. Times are seconds from now.
   */
  stressSting(tier: 0 | 1 | 2, from: number, to: number, delay: number, count: number): void {
    if (!this.ready()) return;
    const now = this.ctx!.currentTime;
    const start = now + delay;
    const land = start + count;
    const steps = Math.max(3, Math.min(16, Math.abs(to - from)));
    const tickGain = [0.016, 0.028, 0.034][tier];
    for (let i = 0; i < steps; i += 1) {
      const u = steps === 1 ? 1 : i / (steps - 1);
      // Accelerating ticks: they bunch up toward the landing.
      const at = start + count * Math.pow(u, 0.75);
      const pct = (from + (to - from) * u) / 100;
      this.tone(520 + pct * 1500 + tier * 90, 0.018, 'square', tickGain * (0.6 + 0.4 * u), at);
    }
    if (tier >= 1) {
      this.swell(start, count, tier === 2 ? 0.05 : 0.032, 350, tier === 2 ? 5200 : 3600);
      this.climb(start, count, tier === 2 ? 0.045 : 0.03, 70 + from, 140 + to * 3, tier === 2 ? 'sawtooth' : 'triangle');
    }
    if (tier === 0) {
      this.tone(1318.5, 0.22, 'sine', 0.03, land);
      this.tone(1975.5, 0.16, 'sine', 0.014, land + 0.03);
      return;
    }
    const big = tier === 2;
    // The hit: a hard click, then a distorted sub that drops like a weight.
    this.noise(0.012, big ? 0.3 : 0.22, land, 'highpass', 3000);
    this.slam(land, big ? 0.9 : 0.6, big ? 0.34 : 0.26, big ? 14 : 8);
    this.tone(96, big ? 1.1 : 0.75, 'sine', big ? 0.26 : 0.2, land, -60);
    this.noise(big ? 0.22 : 0.14, big ? 0.16 : 0.11, land, 'lowpass', big ? 4200 : 3000, 300);
    // The ring: two partials a little out of tune with each other.
    this.tone(523.3, big ? 1.2 : 0.9, 'triangle', 0.035, land + 0.01);
    this.tone(786.1, big ? 1.0 : 0.7, 'triangle', 0.022, land + 0.01);
    this.tone(1244.5, 0.5, 'sine', 0.012, land + 0.02);
    if (big) {
      this.tone(55, 0.6, 'sawtooth', 0.05, land, -15);
      for (let i = 0; i < 4; i += 1) this.noise(0.03, 0.05, land + 0.06 + i * 0.05, 'highpass', 2500 + i * 600);
    }
    this.tone(62, 0.16, 'sine', 0.2, land + 0.22, -18);
    this.tone(55, 0.2, 'sine', 0.15, land + 0.41, -14);
  }

  /** A pitch-dropping square+sine pushed through a soft clipper: the weight of the hit. */
  private slam(when: number, dur: number, gain: number, drive: number): void {
    if (!this.ctx || !this.master) return;
    const shaper = this.ctx.createWaveShaper();
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    shaper.curve = curve;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    for (const [type, f, g] of [['square', 140, 0.5], ['sine', 70, 1]] as const) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, when);
      osc.frequency.exponentialRampToValueAtTime(f * 0.32, when + dur * 0.6);
      og.gain.value = g;
      osc.connect(og);
      og.connect(shaper);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    }
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, when);
    lp.frequency.exponentialRampToValueAtTime(220, when + dur);
    shaper.connect(lp);
    lp.connect(amp);
    amp.connect(this.master);
  }

  /** Filtered noise that rises in pitch and level, then cuts dead. */
  private swell(when: number, dur: number, gain: number, f0: number, f1: number): void {
    if (!this.ctx || !this.master) return;
    this.noise(0.001, 0.0001, when, 'bandpass', f0); // makes sure the noise buffer exists
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(f0, when);
    bp.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(gain, when + dur);
    amp.gain.linearRampToValueAtTime(0.0001, when + dur + 0.03);
    src.connect(bp);
    bp.connect(amp);
    amp.connect(this.master);
    src.start(when);
    src.stop(when + dur + 0.05);
  }

  /** A tone that bends upward and grows, under the count. */
  private climb(when: number, dur: number, gain: number, f0: number, f1: number, type: OscillatorType): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(f0 + 1, f1), when + dur);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, when);
    lp.frequency.exponentialRampToValueAtTime(2400, when + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(gain, when + dur);
    amp.gain.linearRampToValueAtTime(0.0001, when + dur + 0.04);
    osc.connect(lp);
    lp.connect(amp);
    amp.connect(this.master);
    osc.start(when);
    osc.stop(when + dur + 0.06);
  }

  /** One note of a C-major pentatonic scale; repeated calls with rising index form a melody. */
  note(index: number, gain = 0.05): void {
    if (!this.ready()) return;
    const freq = PENTATONIC[((index % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length];
    const now = this.ctx!.currentTime;
    this.tone(freq, 0.45, 'sine', gain, now);
    this.tone(freq * 2, 0.18, 'sine', gain * 0.25, now);
  }

  /** Short voice blip for typewriter dialogue. */
  blip(pitch: number): void {
    if (!this.ready() || pitch <= 0) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone(pitch * jitter, 0.04, 'triangle', 0.022);
  }

  private ready(): boolean {
    return Boolean(this.ctx && this.master && !this.muted && this.available);
  }

  private applyVolume(): void {
    if (!this.master) return;
    this.master.gain.value = this.muted ? 0 : 0.9;
    // A muted soundtrack stops streaming; unmuting calls unlock, which starts it again.
    if (this.muted && this.cue && !this.cue.el.paused) this.cue.el.pause();
  }

  private ensureMusic(): void {
    if (!this.ctx || !this.musicGain || this.music || this.muted) return;
    const rate = this.ctx.sampleRate;
    const seconds = 16;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);

    // Warm acoustic-style arpeggiated progression (C -> Am7 -> Fmaj7 -> G6)
    const chords: Array<[number, number[]]> = [
      [0, [130.81, 196.0, 246.94, 329.63]],
      [4, [110.0, 164.81, 220.0, 261.63]],
      [8, [174.61, 220.0, 261.63, 329.63]],
      [12, [196.0, 246.94, 293.66, 392.0]],
    ];
    const melody: Array<[number, number, number]> = [
      [523.25, 0.0, 0.7],
      [659.25, 1.0, 0.7],
      [587.33, 2.0, 0.9],
      [523.25, 3.0, 0.8],
      [440.0, 4.0, 0.75],
      [523.25, 5.0, 0.75],
      [659.25, 6.0, 1.4],
      [587.33, 8.0, 0.75],
      [523.25, 9.0, 0.75],
      [440.0, 10.0, 1.3],
      [392.0, 12.0, 0.75],
      [440.0, 13.0, 0.75],
      [523.25, 14.0, 1.5],
    ];

    for (let i = 0; i < data.length; i += 1) {
      const time = i / rate;
      let sample = 0;
      for (const [cStart, freqs] of chords) {
        if (time < cStart || time >= cStart + 4) continue;
        const local = time - cStart;
        const env = Math.min(1, local / 0.15) * Math.exp(-local * 0.55);
        for (const f of freqs) {
          sample += Math.sin(2 * Math.PI * f * time) * 0.025 * env;
        }
      }
      for (const [freq, start, dur] of melody) {
        if (time < start || time > start + dur) continue;
        const local = time - start;
        const env = Math.min(1, local / 0.03) * Math.exp(-local * 2.2);
        sample += (Math.sin(2 * Math.PI * freq * time) * 0.11 + Math.sin(4 * Math.PI * freq * time) * 0.03) * env;
      }
      data[i] = Math.max(-1, Math.min(1, sample));
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // The fallback: heard only before any cue is set, or when a cue's file can't play.
    this.synthGain = this.ctx.createGain();
    const recorded = this.cue && !this.cue.failed;
    this.synthGain.gain.value = recorded || this.cueId === null ? 0 : 1;
    source.connect(this.synthGain).connect(this.musicGain);
    source.start();
    this.music = source;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when?: number, slide = 0): void {
    if (!this.ctx || !this.master) return;
    const start = when ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), start + dur);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /** Steady tone with no decay, like a TV censor bleep. */
  private flat(freq: number, dur: number, gain: number, start: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.01);
    amp.gain.setValueAtTime(gain, start + dur - 0.02);
    amp.gain.linearRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private noise(dur: number, gain: number, when: number, filter: BiquadFilterType, freq: number, freqEnd?: number): void {
    if (!this.ctx || !this.master) return;
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 0.6);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const biquad = this.ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, when);
    if (freqEnd) biquad.frequency.linearRampToValueAtTime(freqEnd, when + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(biquad);
    biquad.connect(amp);
    amp.connect(this.master);
    src.start(when, Math.random() * 0.3);
    src.stop(when + dur + 0.02);
  }

  /** A vibration motor: a low buzz, amplitude-wobbled, through a body that rattles. */
  private rattle(when: number, dur: number): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 158;
    const wob = ctx.createOscillator();
    wob.frequency.value = 31;
    const wobGain = ctx.createGain();
    wobGain.gain.value = 0.35;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(0.06, when + 0.03);
    amp.gain.setValueAtTime(0.06, when + dur - 0.05);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    const body = ctx.createGain();
    body.gain.value = 0.65;
    wob.connect(wobGain).connect(body.gain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    osc.connect(lp).connect(body).connect(amp).connect(this.master);
    osc.start(when);
    wob.start(when);
    osc.stop(when + dur + 0.02);
    wob.stop(when + dur + 0.02);
    this.noise(dur, 0.012, when, 'bandpass', 3200);
  }

  private baa(when: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    osc.type = 'sawtooth';
    const base = 300 + Math.random() * 60;
    for (let i = 0; i < 10; i += 1) {
      osc.frequency.setValueAtTime(base + (i % 2 ? 18 : -18), when + i * 0.035);
    }
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(0.03, when + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.38);
    osc.connect(lp);
    lp.connect(amp);
    amp.connect(this.master);
    osc.start(when);
    osc.stop(when + 0.4);
  }
}

export const audio = new AudioSystem();
