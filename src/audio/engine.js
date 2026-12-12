/**
 * Procedural club engine.
 *
 * Everything you hear is generated live with Web Audio: no samples, no
 * network. The sequencer runs a lookahead clock and publishes a step grid
 * (`getState`) that the renderer reads, so lights and shrimp move exactly
 * with the audio clock rather than with requestAnimationFrame guessing.
 */

import { TRACKS, degreeToMidi, sectionForBar, totalBars } from './tracks.js';
import { SampleBank } from './samples.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);

/**
 * Kick voicing. The old voice put a full-band 909 sample and a 4.6x pitch
 * sweep into a hot bus, which read as a dull thud plus a limiter slam.
 * Measured offline (see the A1 report): bus peak -3.0 dBFS worst case
 * (under the -2.2 dBFS limiter), 150-400 Hz <= -28 dB below the body band,
 * beater -4.1..-5.7 dB below the body peak.
 */
const KICK_BUS = 0.68;          // bus trim: keeps the 1 ms limiter out of the kick
const KICK_BODY = 0.55;         // envelope peak per unit velocity
const KICK_TRI = 0.09;          // 2nd harmonic, was 0.32 with a 2.1x->0.5x sweep
const KICK_SWEEP_RATIO = 2.2;   // was 4.6x
const KICK_SWEEP_TIME = 0.05;
const KICK_TAIL_RATIO = 0.92;
const KICK_DECAY_MAX = 0.32;
const KICK_CLICK = 1.68;        // beater gain; after the 6.5 kHz LP it sits ~-4.6 dB under the body
const KICK_CLICK_TIME = 0.005;
const KICK_CLICK_ATTACK = 0.0003;
const KICK_SUB_GAIN = 0.2;
const KICK_SUB_LP = 140;
const KICK_SUB_MAX = 0.3;
/** Fallbacks if the bank meta predates `baseHz`; values measured from the WAV. */
const KICK_BASE_HZ = { kick909: 38.5, kick808: 50.0 };

const LAYERS = {
  intro: ['kick', 'hat'],
  build: ['kick', 'hat', 'openhat', 'clap', 'bass'],
  drop: ['kick', 'hat', 'openhat', 'clap', 'bass', 'acid', 'stab', 'perc', 'chop', 'arp'],
  break: ['pad', 'lead', 'sub'],
  // `hook` is the second melodic signature: it only enters in drop2, over the
  // lead, so the second drop has a new element instead of a repeat.
  drop2: ['kick', 'hat', 'openhat', 'clap', 'bass', 'acid', 'stab', 'perc', 'lead', 'hook', 'chop', 'arp'],
  outro: ['kick', 'hat', 'pad'],
};

/**
 * Per-track groove contract. These defaults are the pre-groove behaviour, so a
 * track without `groove` (or with a missing field) sounds exactly as before.
 */
export const GROOVE_DEFAULTS = Object.freeze({
  hatGhost: 0.06,
  clapGhost: 0.22,
  percGhost: 0,
  ride: 0,
  space: 1,
  human: 1,
});

/**
 * Bars 5-6 of the first drop (0-based index 4-5) are a breathing window:
 * drums only, so the second half of the drop has somewhere to go. The
 * section itself stays `drop` for the UI and the arrangement filter.
 */
const RELEASE_LAYERS = ['kick', 'hat', 'openhat', 'clap'];

/** The second drop lifts the lead/hook by two scale degrees. */
const SECOND_DROP_LIFT = 2;

/** 0 = rest, 1 = hit, 2 = accent, 0.5 = ghost */
function hitAt(pattern, step) {
  const ch = pattern ? pattern[step] : '.';
  if (ch === 'x' || ch === 'o') return 1;
  if (ch === 'X') return 2;
  if (ch === 'O') return 1.4;
  return 0;
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function makeNoise(ctx, seconds = 2, brown = false) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      } else {
        d[i] = white;
      }
    }
  }
  return buf;
}

function makeReverb(ctx, seconds = 2.8) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.6);
      lp += 0.28 * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * env;
    }
  }
  return buf;
}

export class RaveAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.playing = false;
    this.autoAdvance = true;
    this.volume = 0.72;
    this.trackIndex = 0;
    this._groove = GROOVE_DEFAULTS;
    this.pendingIndex = null;
    this.step = 0;
    this.nextTime = 0;
    this.trackBar = 0;
    this.curBar = 0;
    this._barShift = 0;
    this.curSection = null;
    this.stepDur = 60 / 142 / 4;
    this.grid = [];
    this.kickTimes = [];
    this.level = 0;
    this._levelBuf = null;
    this._timer = null;
    this._rng = 1234567;
    this.seed = 1234567;
    /** Running order as TRACKS indices; null means natural sequential order. */
    this.order = null;
    /** Position of the current track inside `order` (kept in sync, not trusted alone). */
    this.orderPos = -1;
    /** Set false before init (or via `?noworklet`) to force the setInterval clock. */
    this.useWorklet = true;
    this._usingWorklet = false;
    this._clockNode = null;
    /** Seeded fill variant for the current bar; -1 outside fill bars. */
    this._fillVariant = -1;
    this._stabIdx = 0;
    this._lastAcidNote = null;
    this.samples = new SampleBank();
    this.openHatVoice = null;
    this._drinkKey = '';
    this._soloKick = false;
    this._soloPrev = null;
    // Musical time the current outro tail was armed for; applyTrack compares
    // it to the switch time to tell an auto hand-off from a manual jump.
    this._outroTailAt = null;
  }

  nextRand() {
    // xorshift: cheap, deterministic-ish variation for ghost notes
    let x = this._rng;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._rng = x >>> 0;
    return this._rng / 4294967296;
  }

  async init() {
    if (this.ready) {
      await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.noise = makeNoise(ctx, 2, false);
    this.brown = makeNoise(ctx, 4, true);

    // --- master chain -----------------------------------------------------
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 3.2;
    // 12 ms lets the kick beater through before gain reduction: a 4 ms attack
    // was flattening the transient and swallowing the sub.
    this.comp.attack.value = 0.012;
    this.comp.release.value = 0.17;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -2.2;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.07;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.55;
    this._levelBuf = new Float32Array(this.analyser.fftSize);

    // The 1.18 tape stage was removed: normalising 1.18 -> 1.08 is a no-op and
    // the shaper only ate headroom. Nothing loads the chain before the limiter
    // any more, so the kick transient survives.
    this.comp.connect(this.limiter);
    this.limiter.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Kick bypasses the sidechain so it keeps its face. Everything else
    // pumps against it.
    this.kickBus = ctx.createGain();
    this.kickBus.gain.value = KICK_BUS;
    // Pre-drop gap gate. Gabber/breakbeat put a kick on step 15, and the kick
    // rumble is fed from this bus, so the arrangement hole needs its own gate
    // here: closing only the music bus leaves the kick bus wide open.
    this.kickGate = ctx.createGain();
    this.kickGate.gain.value = 1;
    this.kickBus.connect(this.kickGate);
    this.kickGate.connect(this.comp);

    // Sidechain low-shelf: sits between the ducked bus and the compressor, so
    // it carves 110 Hz for the kick without touching the kick itself.
    this.duckShelf = ctx.createBiquadFilter();
    this.duckShelf.type = 'lowshelf';
    this.duckShelf.frequency.value = 110;
    this.duckShelf.gain.value = 0;

    this.duck = ctx.createGain();
    this.duck.gain.value = 1;
    // Arrangement gap gate: placed after the ducked sum, so it also silences
    // the reverb and delay returns, which bypass `musicGate`. The kick has its
    // own gate because it bypasses the sidechain entirely.
    this.gapGate = ctx.createGain();
    this.gapGate.gain.value = 1;
    this.duck.connect(this.duckShelf);
    this.duckShelf.connect(this.gapGate);
    this.gapGate.connect(this.comp);

    // --- music chain ------------------------------------------------------
    // chorus -> arrangement filter -> drink filter -> shelf -> gate -> duck -> sidechain shelf
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.9;

    this.chorusDelay = ctx.createDelay(0.12);
    this.chorusDelay.delayTime.value = 0.018;
    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = 0.37;
    this.chorusDepth = ctx.createGain();
    this.chorusDepth.gain.value = 0.0035;
    this.chorusLfo.connect(this.chorusDepth);
    this.chorusDepth.connect(this.chorusDelay.delayTime);
    this.chorusDry = ctx.createGain();
    this.chorusDry.gain.value = 1;
    this.chorusWet = ctx.createGain();
    this.chorusWet.gain.value = 0;
    this.chorusMix = ctx.createGain();
    this.chorusMix.gain.value = 1;
    this.musicBus.connect(this.chorusDry);
    this.chorusDry.connect(this.chorusMix);
    this.musicBus.connect(this.chorusDelay);
    this.chorusHP = ctx.createBiquadFilter();
    this.chorusHP.type = 'highpass';
    this.chorusHP.frequency.value = 260;
    this.chorusDelay.connect(this.chorusHP);
    this.chorusHP.connect(this.chorusWet);
    this.chorusWet.connect(this.chorusMix);

    this.sectionFilter = ctx.createBiquadFilter();
    this.sectionFilter.type = 'lowpass';
    this.sectionFilter.frequency.value = 20000;
    this.sectionFilter.Q.value = 0.7;
    this.drinkFilter = ctx.createBiquadFilter();
    this.drinkFilter.type = 'lowpass';
    this.drinkFilter.frequency.value = 20000;
    this.drinkFilter.Q.value = 0.7;
    this.drinkShelf = ctx.createBiquadFilter();
    this.drinkShelf.type = 'highshelf';
    this.drinkShelf.frequency.value = 6500;
    this.drinkShelf.gain.value = 0;

    this.musicGate = ctx.createGain();
    this.musicGate.gain.value = 1;
    this.glitchGain = ctx.createGain();
    this.glitchGain.gain.value = 1;
    this.glitchLfo = ctx.createOscillator();
    this.glitchLfo.type = 'square';
    this.glitchLfo.frequency.value = 10;
    this.glitchDepth = ctx.createGain();
    this.glitchDepth.gain.value = 0;
    this.glitchLfo.connect(this.glitchDepth);
    this.glitchDepth.connect(this.glitchGain.gain);

    this.chorusMix.connect(this.sectionFilter);
    this.sectionFilter.connect(this.drinkFilter);
    this.drinkFilter.connect(this.drinkShelf);
    this.drinkShelf.connect(this.musicGate);
    this.musicGate.connect(this.glitchGain);
    this.glitchGain.connect(this.duck);
    this.chorusLfo.start();
    this.glitchLfo.start();

    // --- sends ------------------------------------------------------------
    this.revSend = ctx.createGain();
    this.revSend.gain.value = 0.9;
    this.revPre = ctx.createDelay(0.1);
    this.revPre.delayTime.value = 0.018;
    this.revHP = ctx.createBiquadFilter();
    this.revHP.type = 'highpass';
    this.revHP.frequency.value = 240;
    this.revLP = ctx.createBiquadFilter();
    this.revLP.type = 'lowpass';
    this.revLP.frequency.value = 6800;
    this.conv = ctx.createConvolver();
    // Four precomputed rooms; applyTrack picks one from fx.room (default 2 =
    // the previous 2.9 s IR). Building them here keeps the switch allocation
    // free at a bar boundary.
    this.roomIRs = [1.4, 2.2, 2.9, 4.2].map((s) => makeReverb(ctx, s));
    this.conv.buffer = this.roomIRs[2];
    this.revReturn = ctx.createGain();
    this.revReturn.gain.value = 0.38;
    this.revSend.connect(this.revPre);
    this.revPre.connect(this.revHP);
    this.revHP.connect(this.revLP);
    this.revLP.connect(this.conv);
    this.conv.connect(this.revReturn);
    this.revReturn.connect(this.duck);

    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.85;
    const split = ctx.createChannelSplitter(2);
    this.dL = ctx.createDelay(2);
    this.dR = ctx.createDelay(2);
    this.dL.delayTime.value = 0.36;
    this.dR.delayTime.value = 0.36;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.34;
    fbR.gain.value = 0.28;
    const merge = ctx.createChannelMerger(2);
    this.delayHP = ctx.createBiquadFilter();
    this.delayHP.type = 'highpass';
    this.delayHP.frequency.value = 300;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2600;
    this.delayGain = ctx.createGain();
    this.delayGain.gain.value = 0.34;
    this.delaySend.connect(split);
    split.connect(this.dL, 0);
    split.connect(this.dR, 1);
    this.dL.connect(merge, 0, 0);
    this.dR.connect(merge, 0, 1);
    this.dL.connect(fbL);
    fbL.connect(this.dR);
    this.dR.connect(fbR);
    fbR.connect(this.dL);
    merge.connect(this.delayHP);
    this.delayHP.connect(this.delayFilter);
    this.delayFilter.connect(this.delayGain);
    this.delayGain.connect(this.duck);

    // --- kick rumble return ----------------------------------------------
    // The shared send cannot carry sub: it is high-passed at 240 Hz and ducks
    // with the music. This dedicated low return takes the kick bus directly,
    // keeps everything under ~170 Hz and lands on the master, bypassing both
    // revHP and duck. Low gain on purpose; it is a room, not a sub layer.
    this.kickRevSend = ctx.createGain();
    this.kickRevSend.gain.value = 0.12;
    this.kickRevHP = ctx.createBiquadFilter();
    this.kickRevHP.type = 'highpass';
    this.kickRevHP.frequency.value = 28;
    this.kickRevLP = ctx.createBiquadFilter();
    this.kickRevLP.type = 'lowpass';
    this.kickRevLP.frequency.value = 170;
    this.kickRevConv = ctx.createConvolver();
    this.kickRevConv.buffer = makeReverb(ctx, 0.65);
    this.kickRevLP2 = ctx.createBiquadFilter();
    this.kickRevLP2.type = 'lowpass';
    this.kickRevLP2.frequency.value = 170;
    this.kickRevReturn = ctx.createGain();
    this.kickRevReturn.gain.value = 0.22;
    this.kickGate.connect(this.kickRevSend);
    this.kickRevSend.connect(this.kickRevHP);
    this.kickRevHP.connect(this.kickRevLP);
    this.kickRevLP.connect(this.kickRevConv);
    this.kickRevConv.connect(this.kickRevLP2);
    this.kickRevLP2.connect(this.kickRevReturn);
    this.kickRevReturn.connect(this.master);

    // --- room tone --------------------------------------------------------
    const bed = ctx.createBufferSource();
    bed.buffer = this.brown;
    bed.loop = true;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.value = 520;
    bedFilter.Q.value = 0.6;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.02;
    bed.connect(bedFilter);
    bedFilter.connect(bedGain);
    // Separate gate for setSoloKick: bedGain rides an LFO, so zeroing it would
    // still leak the LFO wobble. This node is a plain 1 -> 0 mute.
    this.bedGain = bedGain;
    this.bedSolo = ctx.createGain();
    this.bedSolo.gain.value = 1;
    bedGain.connect(this.bedSolo);
    this.bedSolo.connect(this.master);
    bed.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.009;
    lfo.connect(lfoGain);
    lfoGain.connect(bedGain.gain);
    lfo.start();

    await ctx.resume();
    await this.samples.load(ctx);
    // The worklet is the preferred clock: it runs on the audio thread, so a
    // backgrounded tab keeps scheduling instead of relying on throttled timers.
    await this._initClock();
    this.ready = true;
    this.applyTrack(0, true);
    this.playing = true;
    this.startClock();
  }

  /**
   * `?noworklet` and `audio.useWorklet = false` are the two opt-outs B and the
   * owner can use without a rebuild. The query flag lives here (not in main)
   * because the engine is also created by tests and tools.
   */
  _workletAllowed() {
    if (this.useWorklet === false) return false;
    const search = typeof location !== 'undefined' ? location.search : '';
    return !/[?&]noworklet(?:[=&]|$)/.test(search);
  }

  /** Try to install the 1024-frame AudioWorklet clock; false means fallback. */
  async _initClock() {
    if (!this._workletAllowed()) return false;
    if (!this.ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
    try {
      const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
      await this.ctx.audioWorklet.addModule(`${base}clock-worklet.js`);
      const node = new AudioWorkletNode(this.ctx, 'rave-clock', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      node.port.onmessage = () => this.tick();
      // The worklet emits silence; a connected output guarantees it is pulled.
      node.connect(this.ctx.destination);
      this._clockNode = node;
      this._usingWorklet = true;
      return true;
    } catch (err) {
      console.warn('[rave] clock worklet unavailable, using timer:', err.message);
      this._usingWorklet = false;
      return false;
    }
  }

  /**
   * Switch tracks. Single seam for auto-advance, `select` and next/prev: the
   * track swap, the DJ hand-off and the intro impact all happen here, so no
   * caller can change tracks without the transition. `at` is the musical time
   * of the switch (the new bar); the lookahead scheduler may call this slightly
   * before `currentTime` reaches it.
   */
  applyTrack(index, silent = false, at = 0) {
    this.trackIndex = index;
    this.track = TRACKS[index];
    // Per-track room size: 0 = 1.4 s ... 3 = 4.2 s. Default 2 keeps the old
    // 2.9 s tail for every track that does not author fx.room. Comparing the
    // buffer first avoids truncating the room tail on a same-room transition.
    if (this.conv && this.roomIRs) {
      const r = Number.isFinite(this.track.fx?.room) ? clamp(this.track.fx.room, 0, 3) | 0 : 2;
      const next = this.roomIRs[r];
      if (this.conv.buffer !== next) this.conv.buffer = next;
    }
    this._groove = { ...GROOVE_DEFAULTS, ...(this.track.groove || {}) };
    if (this.order) this.orderPos = this.order.indexOf(index);
    const beat = 60 / this.track.bpm;
    if (this.dL) {
      this.dL.delayTime.setTargetAtTime(beat * 0.75, this.ctx.currentTime, 0.05);
      this.dR.delayTime.setTargetAtTime(beat * 0.5, this.ctx.currentTime, 0.05);
    }
    this.stepDur = beat / 4;
    this._barShift = 0;
    this._resetAcid();
    if (!silent && this.playing) {
      const now = this.ctx.currentTime;
      const t = Math.max(at || now, now);
      // Auto-advance has already armed the tail on the last outro bar. A manual
      // jump has no outro bar to play, so it gets a short throw here: filter
      // open plus echo tail, then the new intro's impact on its first bar.
      if (!this._outroTailAt || Math.abs(t - this._outroTailAt) > 0.08) {
        this._openFilter(t, 0.4);
        this._tailThrow(t, Math.min(0.6, beat * 2));
      }
      this._landIntro(t);
      this._outroTailAt = null;
    }
  }

  startClock() {
    clearInterval(this._timer);
    this._timer = null;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.trackBar = 0;
    this.curSection = null;
    this.grid = [];
    this.kickTimes = [];
    this._resetGates(this.ctx.currentTime);
    // Exactly one clock drives the scheduler. With the worklet active its port
    // messages call tick(); otherwise the timer is the only source, so the two
    // can never double-schedule a step.
    if (!this._usingWorklet || !this._clockNode) {
      this._timer = setInterval(() => this.tick(), 25);
    }
    this.tick();
  }

  tick() {
    if (!this.ready || !this.playing) return;
    const now = this.ctx.currentTime;
    // In a background tab timers can drop to 1 Hz, so queue seconds ahead.
    const ahead = this.background ? 2.8 : 0.12;
    let guard = 0;
    while (this.nextTime < now + ahead && guard++ < 512) {
      const step = this.step % 16;
      if (step === 0) this.barBoundary(this.nextTime);
      if (this.playing) this.scheduleStep(step, this.nextTime);
      this.pushGrid(this.nextTime, step);
      this.nextTime += this.stepDur;
      this.step++;
    }
    if (this.grid.length > 96) this.grid.splice(0, this.grid.length - 96);
    const cutoff = now - 1.2;
    while (this.kickTimes.length && this.kickTimes[0] < cutoff) this.kickTimes.shift();
  }

  setBackground(hidden) {
    this.background = !!hidden;
    if (this.ready) setTimeout(() => this.tick(), 30);
  }

  barBoundary(t) {
    if (this.pendingIndex != null) {
      this.applyTrack(this.pendingIndex, false, t);
      this.pendingIndex = null;
      this.trackBar = 0;
      this.curSection = null;
    } else if (this.trackBar >= totalBars(this.track)) {
      if (this.autoAdvance) {
        this.applyTrack(this._walk(1), false, t);
      }
      this.trackBar = 0;
      this.curSection = null;
      this._outroTailAt = null;
    }
    const sec = sectionForBar(this.track, this.trackBar);
    this.curSection = sec;
    this.curBar = this.trackBar;
    // Per-track drums-only window inside a `drop`. The default keeps the old
    // bars 5-6 (0-based index 4-5); a track may move or widen it.
    const rel = this.track.release || [4, 5];
    const release = sec.name === 'drop' && sec.index >= rel[0] && sec.index <= rel[1];
    // Four-bar phrase movement: each track transposes its pitched layers by an
    // in-key degree offset, repeated from the start every four bars.
    const prog = this.track.prog || [0];
    this._barShift = prog[Math.floor(this.curBar / 4) % prog.length] || 0;
    // One seeded fill variant per fill bar (last bar of build/drop/drop2).
    // Choosing it on the bar line means the RNG sequence — and therefore the
    // variation — is reproducible from `setSeed`.
    const fillBar = sec.last
      && !release
      && (sec.name === 'build' || sec.name === 'drop' || sec.name === 'drop2');
    this._fillVariant = fillBar ? Math.floor(this.nextRand() * 4) : -1;
    this.stepDur = 60 / this.track.bpm / 4;
    const barDur = this.stepDur * 16;
    this.trackBar++;

    if (sec.first) {
      const tr = this.track;
      if (sec.name === 'build' && tr.fx.riser) this.riser(t, sec.bars * barDur);
      if (sec.name === 'break') {
        this.downlifter(t, 1.4);
        if (tr.fx.crash) this.reverseCrash(t, 1.2);
      }
      if (sec.name === 'break' && sec.index === sec.bars - 2) {
        this.riser(t, barDur * 2);
      }
      if ((sec.name === 'drop' || sec.name === 'drop2') && tr.fx.impact) {
        this.impact(t);
        if (tr.fx.crash) this.crash(t);
        this.crowdSwell(t);
      }
    }

    // Keep the 303 line alive: small in-scale mutations every phrase.
    if ((sec.name === 'drop' || sec.name === 'drop2') && sec.index > 0 && sec.index % 4 === 0) {
      this.mutateAcid();
    }

    // Arrangement filter: builds close down, drops snap open, outros sink.
    if (sec.first) {
      const sf = this.sectionFilter.frequency;
      sf.cancelScheduledValues(t);
      if (sec.name === 'build') {
        sf.setValueAtTime(18000, t);
        sf.exponentialRampToValueAtTime(650, t + sec.bars * barDur * 0.92);
      } else if (sec.name === 'drop' || sec.name === 'drop2') {
        sf.setValueAtTime(650, t);
        sf.exponentialRampToValueAtTime(18000, t + 0.4);
        this.musicGate.gain.setValueAtTime(1, t);
      } else if (sec.name === 'break') {
        sf.setValueAtTime(11000, t);
        sf.exponentialRampToValueAtTime(4500, t + sec.bars * barDur * 0.5);
      } else if (sec.name === 'outro') {
        sf.setValueAtTime(18000, t);
        sf.exponentialRampToValueAtTime(1800, t + sec.bars * barDur * 0.95);
      } else {
        sf.setValueAtTime(16000, t);
      }
    }

    // DJ hand-off: the last outro bar opens the arrangement filter and throws
    // the bus into the delay/reverb returns. applyTrack() lands the switch and
    // the new intro's impact on the next bar, so the tail belongs here — it has
    // to play before the new track's first bar exists in the scheduler.
    if (sec.name === 'outro' && sec.last && (this.autoAdvance || this.pendingIndex != null)) {
      this.armOutroTail(t, barDur);
    }

    // Last two beats of a build: 16th gate on the music. The final 1/8 is left
    // to the pre-drop gap below, so the stutter ends at step 14.
    if (sec.name === 'build' && sec.last) {
      const g = this.musicGate.gain;
      const beat = barDur / 4;
      const gs = beat / 4;
      const start = t + barDur - beat * 2;
      g.cancelScheduledValues(t);
      g.setValueAtTime(1, t);
      for (let i = 0; i < 6; i++) {
        const s0 = start + i * gs;
        g.setValueAtTime(1, s0);
        g.linearRampToValueAtTime(0.12, s0 + 0.003);
        g.setValueAtTime(0.12, s0 + gs * 0.55);
        g.linearRampToValueAtTime(1, s0 + gs * 0.55 + 0.003);
      }
    }

    // Pre-drop gap: the last 1/8 of a build is a real hole. scheduleStep()
    // writes nothing on steps 14-15; here both buses are closed, so neither a
    // kick tail/rumble nor a music or return tail can bleed into the silence.
    // The gates reopen on the bar line, where the drop's impact lands.
    if (sec.name === 'build' && sec.last) {
      const gapStart = t + barDur - barDur / 8;
      for (const gate of [this.musicGate, this.kickGate, this.gapGate]) {
        const g = gate.gain;
        g.cancelScheduledValues(gapStart - 0.004);
        g.setValueAtTime(1, gapStart - 0.004);
        g.linearRampToValueAtTime(0.0001, gapStart);
        g.setValueAtTime(0.0001, t + barDur - 0.002);
        g.linearRampToValueAtTime(1, t + barDur);
      }
    }

    // Tracks may opt the pad into the drops; `...this.track.pad` carries the
    // `supersaw` flag into pad() unchanged. The release window stays
    // drums-only even when the pad opts in. `brk.pad:false` disables the pad
    // in the break only; the outro still gets it.
    const breakPad = sec.name === 'break' && !(this.track.brk && this.track.brk.pad === false);
    const padSections = breakPad || sec.name === 'outro'
      || (!release && this.track.pad && this.track.pad.inDrop
        && (sec.name === 'drop' || sec.name === 'drop2'));
    if (padSections && this.track.pad && sec.index % 2 === 0) {
      const chordIdx = Math.floor(sec.index / 2) % this.track.pad.chords.length;
      const chord = this.track.pad.chords[chordIdx];
      // The pad follows the phrase transposition like every other pitched
      // layer; before this it was a static pedal against a moving harmony.
      const notes = chord.map((d) => degreeToMidi(this.track, d + this._barShift, 1));
      this.pad(t, notes, Math.min(2, sec.bars) * barDur, {
        ...this.track.pad,
        gain: (this.track.pad.gain || 0.12) * 1.35,
      });
    }
    if (sec.name === 'break') {
      this.subDrone(t, sec.bars * barDur * 0.98);
    }
  }

  /** Re-copy the current track's acid line, discarding mutations. */
  _resetAcid() {
    const tr = this.track || TRACKS[this.trackIndex] || TRACKS[0];
    this._lastAcidNote = null;
    this.acidNotes = tr.acid ? [...tr.acid.notes] : null;
    this.acidAcc = tr.acid
      ? (tr.acid.acc || '.'.repeat(16)).split('').slice(0, 16)
      : null;
  }

  mutateAcid() {
    if (!this.acidNotes) return;
    for (let i = 0; i < this.acidNotes.length; i++) {
      if (this.acidNotes[i] === -99) continue;
      if (this.nextRand() < 0.16) {
        const step = this.nextRand() < 0.5 ? 1 : -1;
        this.acidNotes[i] = clamp(this.acidNotes[i] + step, -3, 17);
      }
      if (this.acidAcc && this.nextRand() < 0.1) {
        this.acidAcc[i] = this.acidAcc[i] === 'X' ? '.' : 'X';
      }
    }
  }

  pushGrid(time, step) {
    this.grid.push({
      time,
      dur: this.stepDur,
      step: this.step,
      bar: this.curBar,
      section: this.curSection,
      trackIndex: this.trackIndex,
      bpm: this.track.bpm,
    });
    if (this.grid.length > 96) this.grid.splice(0, this.grid.length - 96);
  }

  /**
   * Seeded micro-timing for hats and percussion: 2-4 ms with a random sign,
   * scaled by the track's `human` groove factor. The kick never calls this, so
   * it remains the grid anchor.
   */
  _micro() {
    const ms = (2 + this.nextRand() * 2) * this._groove.human;
    return ((this.nextRand() < 0.5 ? -1 : 1) * ms) / 1000;
  }

  scheduleStep(step, t) {
    const tr = this.track;
    const sec = this.curSection || { name: 'intro', last: false, index: 0 };
    // Pre-drop gap: the last 1/8 of a build writes nothing at all. The gates in
    // barBoundary close both buses, and skipping here keeps the snare roll,
    // toms and any step-15 kick out of the hole as well.
    if (sec.name === 'build' && sec.last && step >= 14) return;
    // Per-track release window (see barBoundary): drums only, no bass, acid,
    // stab, lead or perc. The section stays `drop`.
    const rel = tr.release || [4, 5];
    const release = sec.name === 'drop' && sec.index >= rel[0] && sec.index <= rel[1];
    const layers = release ? RELEASE_LAYERS : (LAYERS[sec.name] || LAYERS.intro);
    // `leadIn`/`hookIn` let a track place its melodic signature in the first
    // drop; `brk.lead:false` removes the lead from the break only.
    const leadOn = (layers.includes('lead')
      || (sec.name === 'drop' && tr.leadIn && !release))
      && !(sec.name === 'break' && tr.brk && tr.brk.lead === false);
    const hookOn = layers.includes('hook')
      || (sec.name === 'drop' && tr.hookIn && !release);
    // drop2 uses the second hook when authored; every other section uses the
    // primary hook.
    const hookData = sec.name === 'drop2' ? (tr.hookB || tr.hook) : tr.hook;
    const stepDur = this.stepDur;
    // The second drop lifts lead and hook by a per-track amount (default two
    // scale degrees); the first drop has no lift.
    const lift = sec.name === 'drop2' ? (tr.lift ?? SECOND_DROP_LIFT) : 0;
    const swing = tr.swing && step % 2 ? stepDur * tr.swing : 0;
    const ts = t + swing;
    const r = this.nextRand();

    const kickHit = layers.includes('kick') ? hitAt(tr.kick, step) : 0;
    if (kickHit) {
      const v = kickHit === 2 ? 1.05 : kickHit === 1 ? 0.92 : 0.7;
      this.kick(t, { ...tr.kickStyle, gain: v });
      this.kickTimes.push(t);
      this.duckNow(t);
    }
    if (sec.name === 'break' && tr.brk.kick && step % 8 === 0) {
      this.kick(t, { ...tr.kickStyle, gain: 0.4, decay: 0.34 });
      this.kickTimes.push(t);
      this.duckNow(t);
    }
    if (tr.ghostKick && layers.includes('kick') && (step === 3 || step === 11)) {
      this.kick(t, { ...tr.kickStyle, gain: 0.3, decay: 0.2, drive: 2 });
    }

    if (layers.includes('hat') && hitAt(tr.hat, step)) {
      const acc = hitAt(tr.hat, step) === 2;
      this.hat(ts + this._micro(), { gain: acc ? 0.16 : 0.1 + r * 0.025, open: false, pan: rnd(-0.4, 0.4) });
    }
    if (layers.includes('openhat') && tr.openhat && hitAt(tr.openhat, step)) {
      this.hat(ts + this._micro(), { gain: 0.13, open: true, pan: rnd(-0.2, 0.2) });
    }
    // Ghost hat reuses the per-step `r` draw, so the seeded sequence is the
    // same as before; build and drop2 lift the track's own probability.
    const hatGhost = this._groove.hatGhost
      * (sec.name === 'build' ? 1.25 : sec.name === 'drop2' ? 1.1 : 1);
    if (r < hatGhost && layers.includes('hat')) {
      this.hat(ts + stepDur * 0.5 + this._micro(), { gain: 0.035, open: false, pan: rnd(-0.6, 0.6) });
    }
    // Ride909: a quiet offbeat quarter in the drops only. 808 banks keep
    // groove.ride at 0, and there is deliberately no synth fallback.
    if (
      this.samples.ready &&
      this._groove.ride > 0 &&
      (sec.name === 'drop' || sec.name === 'drop2') &&
      !release &&
      step % 4 === 2 &&
      this.nextRand() < this._groove.ride
    ) {
      this.sampleHit('ride909', t, {
        gain: 0.045, pan: 0.25, rev: 0.12, hp: 3000, maxDur: 0.3,
      });
    }
    if (tr.rollingToms && layers.includes('perc') && step % 2 === 0 && this.samples.ready) {
      const key = step % 4 === 0 ? 'tom-low909' : 'tom-mid909';
      this.sampleHit(key, t + stepDur * 0.5 + this._micro(), {
        gain: 0.1,
        rate: step % 8 === 0 ? 0.93 : 1.07,
        pan: 0.12,
        lp: 900,
        hp: 70,
        rev: 0.06,
        maxDur: 0.2,
      });
    }
    if (sec.name === 'break' && this.samples.ready) {
      if (step % 8 === 4) {
        this.sampleHit('rim909', t + this._micro(), { gain: 0.09, pan: 0.15, rev: 0.35, maxDur: 0.3 });
      }
      if (step % 2 === 1) {
        this.sampleHit('shaker', ts + this._micro(), { gain: 0.032, rate: 0.95 + r * 0.1, pan: rnd(-0.4, 0.4), hp: 2400 });
      }
    }
    if (tr.shaker && layers.includes('hat') && step % 2 === 1 && this.samples.ready) {
      this.sampleHit('shaker', ts + this._micro(), {
        gain: 0.055, rate: 0.95 + r * 0.1, pan: rnd(-0.5, 0.5), hp: 2400, rev: 0.04,
      });
    }

    if (layers.includes('clap') && hitAt(tr.clap, step)) {
      this.clap(t, hitAt(tr.clap, step) === 2 ? 0.5 : 0.34);
    }
    // Seeded ghost claps on the offbeat eighths: a hand, not a machine. The
    // probability and timing come from the same RNG `setSeed` replays.
    if (
      !release &&
      layers.includes('clap') &&
      tr.clap &&
      (sec.name === 'drop' || sec.name === 'drop2') &&
      (step === 2 || step === 6 || step === 10 || step === 14) &&
      hitAt(tr.clap, step) === 0 &&
      this.nextRand() < this._groove.clapGhost * (sec.name === 'drop2' ? 1.1 : 1)
    ) {
      this.clap(t + stepDur * 0.5 + this._micro(), 0.06 + this.nextRand() * 0.03);
    }
    if (tr.snare && hitAt(tr.snare, step) && !release) {
      this.snare(t, 0.2);
    }
    if (layers.includes('perc') && tr.perc && hitAt(tr.perc, step)) {
      this.perc(ts + this._micro(), { type: tr.percType, gain: 0.13 + r * 0.05, pan: rnd(-0.55, 0.55) });
    }
    // Extra ghost perc: an off-16th in the drops, never over an authored perc
    // step and never in the release window. The guard runs first, so a track
    // with percGhost 0 draws no extra RNG and keeps the old sequence.
    if (
      this._groove.percGhost > 0 &&
      !release &&
      (sec.name === 'drop' || sec.name === 'drop2') &&
      layers.includes('perc') &&
      hitAt(tr.perc, step) === 0 &&
      this.nextRand() < this._groove.percGhost
    ) {
      this.perc(t + stepDur * 0.5 + this._micro(), {
        type: tr.percType,
        gain: 0.04 + this.nextRand() * 0.02,
        pan: rnd(-0.5, 0.5),
      });
    }

    if (layers.includes('bass') && tr.bass.notes[step] !== -99) {
      const midi = degreeToMidi(tr, tr.bass.notes[step] + this._barShift, 0);
      this.bassNote(t, midi, {
        ...tr.bass,
        gain: tr.bass.gain * (0.9 + r * 0.2),
        dur: stepDur * (tr.bass.style === 'reverse' ? 1.9 : 0.92),
      });
    }

    const acidNotes = this.acidNotes || (tr.acid ? tr.acid.notes : null);
    if (layers.includes('acid') && tr.acid && acidNotes && acidNotes[step] !== -99) {
      const midi = degreeToMidi(tr, acidNotes[step] + this._barShift, 1);
      this.acidNote(t, midi, {
        ...tr.acid,
        accent: this.acidAcc ? this.acidAcc[step] === 'X' : false,
        slideFrom: tr.acid.slide && tr.acid.slide.includes(step) ? this._lastAcidNote : null,
        dur: stepDur * 0.85,
      });
      this._lastAcidNote = midi;
    }

    if (layers.includes('stab') && tr.stab && tr.stab.steps.includes(step)) {
      const chord = tr.stab.chords[this._stabIdx % tr.stab.chords.length];
      this._stabIdx++;
      const notes = chord.map((d) => degreeToMidi(tr, d + this._barShift, 1));
      this.stab(t, notes, tr.stab);
    }
    if (step === 0) this._stabIdx = this.curBar % (tr.stab ? tr.stab.chords.length : 1);

    if (leadOn && tr.lead && tr.lead.notes[step] !== -99) {
      const midi = degreeToMidi(
        tr,
        tr.lead.notes[step] + this._barShift + lift,
        tr.lead.octave ?? 1,
      );
      this.lead(t, midi, tr.lead);
    }

    // Per-step gate: '.' and ' ' mute the step. A 16-char gate repeats every
    // bar; a 32-char gate runs over two bars. No gate = current behavior.
    const gate = hookData ? hookData.gate : undefined;
    let gateOpen = true;
    if (typeof gate === 'string' && gate.length) {
      const gi = gate.length >= 32
        ? ((this.curBar % 2) * 16 + step) % gate.length
        : step % gate.length;
      gateOpen = gate[gi] !== '.' && gate[gi] !== ' ';
    }

    if (gateOpen && hookOn && hookData && Array.isArray(hookData.notes) && hookData.notes[step] !== -99) {
      const midi = degreeToMidi(
        tr,
        hookData.notes[step] + this._barShift + lift,
        hookData.octave ?? 1,
      );
      this.hook(t, midi, hookData);
    }

    if (layers.includes('chop') && tr.chop && tr.chop.notes[step] !== -99) {
      const midi = degreeToMidi(tr, tr.chop.notes[step] + this._barShift, 1);
      this.chop(t, midi, tr.chop);
    }
    if (layers.includes('arp') && tr.arp && tr.arp.notes[step] !== -99) {
      const midi = degreeToMidi(tr, tr.arp.notes[step] + this._barShift, 2);
      this.arp(t, midi, tr.arp);
    }

    const fill = sec.last &&
      !release &&
      (sec.name === 'build' || sec.name === 'drop' || sec.name === 'drop2');
    if (fill) {
      const v = this._fillVariant < 0 ? 0 : this._fillVariant;
      const snareSteps = [
        [8, 10, 12, 14],
        [9, 11, 13, 15],
        [8, 10, 14],
        [12, 14, 15],
      ][v];
      if (snareSteps.includes(step)) {
        this.snare(t + this._micro(), 0.1 + (step - 8) * 0.018);
        if ((step >= 12 || v === 3) && tr.percType === 'metal') {
          this.perc(ts + this._micro(), { type: 'metal', gain: 0.08, pan: 0.2 });
        }
      }
      const tomSteps = [
        { 12: 'tom-mid909', 14: 'tom-hi909' },
        { 11: 'tom-hi909', 13: 'tom-mid909' },
        { 10: 'tom-mid909', 13: 'tom-hi909' },
        { 12: 'tom-hi909', 15: 'tom-mid909' },
      ][v];
      if (tomSteps[step]) {
        this.tom(t + this._micro(), tomSteps[step], 0.2, rnd(-0.3, 0.3));
      }
    }
    if (sec.last && !release && (sec.name === 'drop' || sec.name === 'drop2') && step === 15) {
      this.tom(t, 'tom-low909', 0.22, rnd(-0.15, 0.15));
    }
  }

  // =====================================================================
  // instruments
  // =====================================================================

  _env(gainNode, t, peak, attack, dur, release = 0.06) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    return gainNode;
  }

  _noise(t, dur, gain = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    if (dur > 1.6) src.loop = true;
    const g = this.ctx.createGain();
    this._env(g, t, gain, 0.001, dur);
    src.connect(g);
    src.start(t, Math.random() * 1.4);
    src.stop(t + dur + 0.05);
    return { src, out: g };
  }

  _dist(drive) {
    const shaper = this.ctx.createWaveShaper();
    const n = 1024;
    const curve = new Float32Array(n);
    const k = Math.max(0.2, drive);
    const norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * k) / norm;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    return shaper;
  }

  _send(node, rev = 0, del = 0) {
    const created = [];
    const space = this._groove.space;
    // Per-track send multipliers after the groove space scalar; default 1.
    const revMul = this.track?.fx?.rev ?? 1;
    const delMul = this.track?.fx?.del ?? 1;
    if (rev > 0) {
      const g = this.ctx.createGain();
      g.gain.value = rev * space * revMul;
      node.connect(g);
      g.connect(this.revSend);
      created.push(g);
    }
    if (del > 0) {
      const g = this.ctx.createGain();
      g.gain.value = del * space * delMul;
      node.connect(g);
      g.connect(this.delaySend);
      created.push(g);
    }
    return created;
  }

  /**
   * Play a slice of the shared drum buffer. Everything is dry in the bank;
   * filters, sends, pan and the fade live here.
   */
  sampleHit(key, t, o = {}) {
    if (!this.samples.ready) return null;
    const h = this.samples.hit(key);
    if (!h) return null;
    const {
      gain = 0.35, rate = 1, pan = 0, hp = 0, lp = 0,
      rev = 0, del = 0, bus = 'music', maxDur = 0,
    } = o;
    const dur = Math.min(h.dur, maxDur || h.dur);
    const actual = dur / rate;
    const src = this.ctx.createBufferSource();
    src.buffer = this.samples.buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.setValueAtTime(gain, t + Math.max(0.004, actual - 0.025));
    g.gain.linearRampToValueAtTime(0.0001, t + actual);
    let node = src;
    let hpNode = null;
    let lpNode = null;
    if (hp) {
      hpNode = this.ctx.createBiquadFilter();
      hpNode.type = 'highpass';
      hpNode.frequency.value = hp;
      node.connect(hpNode);
      node = hpNode;
    }
    if (lp) {
      lpNode = this.ctx.createBiquadFilter();
      lpNode.type = 'lowpass';
      lpNode.frequency.value = lp;
      node.connect(lpNode);
      node = lpNode;
    }
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    node.connect(g);
    g.connect(p);
    p.connect(bus === 'kick' ? this.kickBus : this.musicBus);
    const sends = this._send(p, rev, del);
    src.start(t, h.start, dur);
    src.stop(t + actual + 0.02);
    src.onended = () => {
      g.disconnect();
      p.disconnect();
      sends.forEach((n) => n.disconnect());
      if (hpNode) hpNode.disconnect();
      if (lpNode) lpNode.disconnect();
    };
    return { src, g, end: t + actual };
  }

  chokeOpenHat(t) {
    if (!this.openHatVoice) return;
    const g = this.openHatVoice.g;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.0001, t, 0.005);
    this.openHatVoice = null;
  }

  kick(t, o = {}) {
    const {
      pitch = 47, decay = 0.42, drive = 3, gain = 0.92, tail = 0, tailGain = 0.10,
    } = o;
    const bodyDecay = Math.min(decay, KICK_DECAY_MAX);
    const envPeak = gain * KICK_BODY;

    // Sub layer: the bank kick tuned to the track fundamental. Low-passed to
    // the sub band so the 909 attack (the old 300-800 Hz thump) is gone, and
    // capped in real time because a playbackRate below 1 stretches the slice.
    if (this.samples.ready) {
      const key = this.track && this.track.kit === '808' ? 'kick808' : 'kick909';
      const hit = this.samples.hit(key);
      const baseHz = (hit && hit.baseHz) || KICK_BASE_HZ[key];
      const rate = pitch / baseHz;
      this.sampleHit(key, t, {
        gain: KICK_SUB_GAIN,
        rate,
        lp: KICK_SUB_LP,
        bus: 'kick',
        maxDur: KICK_SUB_MAX * Math.min(1, rate),
      });
    }

    const g = this.ctx.createGain();
    this._env(g, t, envPeak, 0.004, bodyDecay);

    const o1 = this.ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(pitch * KICK_SWEEP_RATIO, t);
    o1.frequency.exponentialRampToValueAtTime(pitch, t + KICK_SWEEP_TIME);
    o1.frequency.exponentialRampToValueAtTime(pitch * KICK_TAIL_RATIO, t + bodyDecay * 0.9);
    o1.connect(g);

    // 2nd harmonic, fixed: the sweeping 2.1x->0.5x triangle was the dull band.
    const o2 = this.ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(pitch * 2, t);
    const hp2 = this.ctx.createBiquadFilter();
    hp2.type = 'highpass';
    hp2.frequency.value = 120;
    const g2 = this.ctx.createGain();
    g2.gain.value = KICK_TRI;
    o2.connect(g2);
    g2.connect(hp2);
    hp2.connect(g);

    // Track drive is authored 2..9; map it into a bounded 1.8..4 so the body
    // keeps per-track character without the old hard-clip fizz.
    const shaper = this._dist(Math.min(4, 1.2 + drive * 0.32));
    g.connect(shaper);
    shaper.connect(this.kickBus);

    o1.start(t); o2.start(t);
    o1.stop(t + bodyDecay + 0.05); o2.stop(t + bodyDecay + 0.05);
    o1.onended = () => { g.disconnect(); shaper.disconnect(); g2.disconnect(); hp2.disconnect(); };

    // Additive tail: a low sine starts halfway through the body and decays over
    // `tail`. Default 0 leaves the A1 click/body untouched; the ranges are
    // clamped so bad track data cannot produce a runaway sub note.
    const tailSec = clamp(Number.isFinite(tail) ? tail : 0, 0, 0.4);
    const tailAmp = clamp(Number.isFinite(tailGain) ? tailGain : 0.10, 0, 0.16);
    if (tailSec > 0) {
      const tt = t + bodyDecay * 0.5;
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, tt);
      tg.gain.linearRampToValueAtTime(tailAmp, tt + 0.008);
      // Keep the decay event after the 8 ms attack even for a very short tail.
      tg.gain.exponentialRampToValueAtTime(0.0001, tt + Math.max(tailSec, 0.009));
      const tlp = this.ctx.createBiquadFilter();
      tlp.type = 'lowpass';
      tlp.frequency.value = 180;
      const to = this.ctx.createOscillator();
      to.type = 'sine';
      to.frequency.setValueAtTime(pitch * 0.5, tt);
      to.connect(tlp);
      tlp.connect(tg);
      tg.connect(this.kickBus);
      to.start(tt);
      to.stop(tt + tailSec + 0.05);
      to.onended = () => { tg.disconnect(); tlp.disconnect(); to.disconnect(); };
    }

    // Beater: two decaying sines inside 2-6 kHz instead of a noise burst.
    // A band-limited tick cannot smear into the 300-800 Hz thump that made the
    // old click read as a dull smack. The 0.3 ms attack plus the 6.5 kHz LP
    // keep everything above ~7 kHz at <= -35 dB (no hard edge splatter), and
    // 5 ms of decay puts the sidebands under 5 kHz.
    const clickPeak = envPeak * KICK_CLICK;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.linearRampToValueAtTime(clickPeak, t + KICK_CLICK_ATTACK);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + KICK_CLICK_TIME);
    const clp = this.ctx.createBiquadFilter();
    clp.type = 'lowpass';
    clp.frequency.value = 6500;
    clp.Q.value = 0.7;
    const c1 = this.ctx.createOscillator();
    c1.type = 'sine';
    c1.frequency.setValueAtTime(3100, t);
    const c2 = this.ctx.createOscillator();
    c2.type = 'sine';
    c2.frequency.setValueAtTime(4700, t);
    const c1g = this.ctx.createGain();
    const c2g = this.ctx.createGain();
    c1g.gain.value = 0.5;
    c2g.gain.value = 0.5;
    c1.connect(c1g); c1g.connect(cg);
    c2.connect(c2g); c2g.connect(cg);
    cg.connect(clp);
    clp.connect(this.kickBus);
    c1.start(t); c2.start(t);
    c1.stop(t + KICK_CLICK_TIME + 0.01); c2.stop(t + KICK_CLICK_TIME + 0.01);
    c1.onended = () => { cg.disconnect(); clp.disconnect(); c1g.disconnect(); c2g.disconnect(); };
  }

  duckNow(t) {
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(0.58, t + 0.008);
    g.setTargetAtTime(1, t + 0.03, 0.08);
    // Sidechain low-shelf: 110 Hz dips for the kick and is back within ~0.1 s.
    const s = this.duckShelf.gain;
    s.cancelScheduledValues(t);
    s.setValueAtTime(0, t);
    s.linearRampToValueAtTime(-5, t + 0.012);
    s.setTargetAtTime(0, t + 0.02, 0.03);
  }

  hat(t, { gain = 0.1, open = false, pan = 0 } = {}) {
    const tr = this.track || {};
    const kit = tr.kit === '808' ? '808' : '909';
    if (this.samples.ready) {
      if (!open) this.chokeOpenHat(t);
      // Per-track drum voice override; defaults keep the kit sample.
      const key = open ? (tr.openhatSample || `open${kit}`) : (tr.hatSample || `hat${kit}`);
      const voice = this.sampleHit(key, t, {
        gain: gain * (open ? 1.3 : 1.05),
        rate: 0.94 + Math.random() * 0.12,
        pan,
        rev: open ? 0.15 : 0.05,
        del: open ? 0.08 : 0.02,
        hp: 1400,
        maxDur: open ? 0.7 : 0.12,
      });
      if (open) this.openHatVoice = voice;
    }
    const synthGain = this.samples.ready ? gain * 0.18 : gain;
    const dur = open ? 0.19 : 0.045;
    const { src, out } = this._noise(t, dur, synthGain);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = open ? 9000 : 10500;
    bp.Q.value = 0.9;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(hp); hp.connect(bp); bp.connect(p); p.connect(this.musicBus);
    const sends = open ? this._send(p, 0.18, 0.1) : [];
    src.onended = () => { out.disconnect(); hp.disconnect(); bp.disconnect(); p.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  clap(t, gain = 0.4) {
    const tr = this.track || {};
    const kit = tr.kit === '808' ? '808' : '909';
    // Round-robin by bar: deterministic gain/rate so repeats breathe without
    // the old identical-machine-gun clap.
    const rr = this.curBar % 4;
    const rate = 0.97 + rr * 0.02;
    const vel = 0.93 + rr * 0.03;
    if (this.samples.ready) {
      this.sampleHit(tr.clapSample || `clap${kit}`, t, {
        gain: gain * 0.98 * vel, rate, rev: 0.5, del: 0.1, hp: 280, maxDur: 0.35,
      });
    }
    const tapGain = this.samples.ready ? gain * 0.38 * vel : gain;
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.011 + Math.random() * 0.002;
      const { src, out } = this._noise(tt, i === 2 ? 0.16 : 0.02, tapGain * (i === 2 ? 0.75 : 0.6));
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 1.1;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 420;
      out.connect(bp); bp.connect(hp); hp.connect(this.musicBus);
      const sends = i === 2 ? this._send(hp, 0.6, 0.18) : [];
      src.onended = () => { out.disconnect(); bp.disconnect(); hp.disconnect(); sends.forEach((n) => n.disconnect()); };
    }
  }

  snare(t, gain = 0.2) {
    const kit = this.track && this.track.kit === '808' ? '808' : '909';
    if (this.samples.ready) {
      this.sampleHit(kit === '808' ? 'snare808' : 'snare909', t, {
        gain: gain * 1.75, pan: rnd(-0.1, 0.1), rev: 0.18, hp: 180, maxDur: 0.3,
      });
    }
    const synthGain = this.samples.ready ? gain * 0.5 : gain;
    const { src, out } = this._noise(t, 0.13, synthGain);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.7;
    out.connect(bp); bp.connect(this.musicBus);
    const sends = this._send(bp, 0.25, 0);
    const tone = this.ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(230, t);
    tone.frequency.exponentialRampToValueAtTime(150, t + 0.1);
    const tg = this.ctx.createGain();
    this._env(tg, t, synthGain * 0.55, 0.002, 0.1);
    tone.connect(tg); tg.connect(this.musicBus);
    tone.start(t); tone.stop(t + 0.14);
    src.onended = () => { out.disconnect(); bp.disconnect(); sends.forEach((n) => n.disconnect()); };
    tone.onended = () => tg.disconnect();
  }

  perc(t, { type = 'metal', gain = 0.12, pan = 0 } = {}) {
    if (this.samples.ready) {
      const key = this.track && this.track.percSample
        ? this.track.percSample
        : (type === 'metal' ? 'rim909' : 'conga');
      this.sampleHit(key, t, {
        gain: gain * 1.5,
        rate: 0.9 + Math.random() * 0.18,
        pan,
        rev: 0.18,
        del: 0.06,
        hp: 180,
        maxDur: 0.35,
      });
      return;
    }
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.musicBus);
    if (type === 'metal') {
      const { src, out } = this._noise(t, 0.09, gain);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3400 + Math.random() * 1800;
      bp.Q.value = 7;
      out.connect(bp); bp.connect(p);
      const sends = this._send(p, 0.22, 0.08);
      src.onended = () => { out.disconnect(); bp.disconnect(); p.disconnect(); sends.forEach((n) => n.disconnect()); };
    } else {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(840 + Math.random() * 240, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.05);
      const g = this.ctx.createGain();
      this._env(g, t, gain, 0.002, 0.09);
      o.connect(g); g.connect(p);
      const sends = this._send(p, 0.2, 0.1);
      o.start(t); o.stop(t + 0.12);
      o.onended = () => { g.disconnect(); p.disconnect(); sends.forEach((n) => n.disconnect()); };
    }
  }

  tom(t, key = 'tom-mid909', gain = 0.25, pan = 0) {
    if (this.samples.ready) {
      // Round-robin by bar, deterministic: the old 0.88..1.10 random rate made
      // fills sound wobbly rather than varied.
      const rr = this.curBar % 3;
      const rate = 0.92 + rr * 0.045;
      this.sampleHit(key, t, {
        gain: gain * (0.94 + rr * 0.03), rate, pan, rev: 0.16, hp: 120, maxDur: 0.6,
      });
      return;
    }
    this.perc(t, { type: 'wood', gain, pan });
  }

  bassNote(t, midi, o) {
    const { dur = 0.12, cut = 500, res = 5, drive = 1.6, gain = 0.22, style = 'roll' } = o;
    const f = midiToFreq(midi);
    // Funk stabs are short: the pluck leaves a gap instead of a sustained roll.
    const noteDur = style === 'funk' ? dur * 0.55 : dur;
    const osc = this.ctx.createOscillator();
    osc.type = style === 'sub' ? 'sine' : (o.wave || 'sawtooth');
    osc.frequency.setValueAtTime(f, t);
    if (style === 'reverse') osc.frequency.setValueAtTime(f * 1.01, t);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(f / 2, t);
    const subG = this.ctx.createGain();
    subG.gain.value = style === 'sub' ? 0.9 : 0.42;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = res;
    if (style === 'funk') {
      // Fast bite then settle: the envelope opens hard for 18 ms.
      lp.frequency.setValueAtTime(cut * 1.1, t);
      lp.frequency.exponentialRampToValueAtTime(cut * 2.3, t + 0.018);
      lp.frequency.exponentialRampToValueAtTime(cut * 0.7, t + Math.max(0.04, noteDur));
    } else if (style === 'reverse') {
      // The filter opens across the swell, so the note brightens as it
      // approaches the peak instead of attacking with the low-pass closed.
      lp.frequency.setValueAtTime(cut * 0.3, t);
      lp.frequency.exponentialRampToValueAtTime(cut * 2.1, t + Math.min(dur * 0.75, dur));
      lp.frequency.exponentialRampToValueAtTime(cut * 0.7, t + dur);
    } else {
      lp.frequency.setValueAtTime(cut * 0.75, t);
      lp.frequency.exponentialRampToValueAtTime(cut * 2.1, t + 0.035);
      lp.frequency.exponentialRampToValueAtTime(cut * 0.7, t + Math.max(0.06, dur));
    }

    const g = this.ctx.createGain();
    if (style === 'reverse') {
      // A real reverse swell: silence into the peak over 72 % of the note,
      // then straight back down. The old envelope attacked like every roll.
      const swell = Math.max(0.02, dur * 0.72);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + swell);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
    } else {
      this._env(g, t, gain, 0.004, noteDur, 0.05);
    }

    const shaper = this._dist(drive);
    osc.connect(lp);
    sub.connect(subG); subG.connect(lp);
    lp.connect(g); g.connect(shaper); shaper.connect(this.musicBus);
    const sends = this._send(shaper, 0.05, 0.04);

    // Transient click keeps the note readable on small speakers. A reverse
    // note starts silent, so a click there would break the swell.
    if (style !== 'reverse') {
      const click = this._noise(t, 0.012, 0.03);
      const clickHp = this.ctx.createBiquadFilter();
      clickHp.type = 'highpass';
      clickHp.frequency.value = 1400;
      click.out.connect(clickHp);
      clickHp.connect(this.musicBus);
      click.src.onended = () => { click.out.disconnect(); clickHp.disconnect(); };
    }

    osc.start(t); sub.start(t);
    osc.stop(t + noteDur + 0.08); sub.stop(t + noteDur + 0.08);
    osc.onended = () => {
      lp.disconnect(); g.disconnect(); shaper.disconnect(); subG.disconnect();
      sends.forEach((n) => n.disconnect());
    };
  }

  acidNote(t, midi, o) {
    const { dur = 0.1, cut = 1500, res = 15, gain = 0.14, accent = false, slideFrom = null } = o;
    const f = midiToFreq(midi);
    const o1 = this.ctx.createOscillator();
    o1.type = o.wave || 'sawtooth';
    if (slideFrom) {
      o1.frequency.setValueAtTime(midiToFreq(slideFrom), t);
      o1.frequency.exponentialRampToValueAtTime(f, t + 0.055);
    } else {
      o1.frequency.setValueAtTime(f, t);
    }

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = res * (accent ? 1.25 : 1);
    const track = 1 + (midi - (this.track.root + 12)) / 12 * 0.3;
    lp.frequency.setValueAtTime(cut * 0.28 * track, t);
    lp.frequency.exponentialRampToValueAtTime(cut * (accent ? 2.2 : 1.35) * track, t + 0.008);
    lp.frequency.exponentialRampToValueAtTime(cut * 0.3 * track, t + Math.max(0.07, dur));

    const g = this.ctx.createGain();
    this._env(g, t, gain * (accent ? 1.5 : 1), 0.003, dur, 0.03);
    const drive = this._dist(accent ? 4 : 2.4);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 75;
    o1.connect(lp); lp.connect(g); g.connect(drive); drive.connect(hp); hp.connect(this.musicBus);
    const sends = this._send(hp, 0.12, 0.32);
    o1.start(t); o1.stop(t + dur + 0.06);
    o1.onended = () => { lp.disconnect(); g.disconnect(); drive.disconnect(); hp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  stab(t, midis, o) {
    const {
      cut = 1600, gain = 0.14, dur = 0.19, wave = 'sawtooth', detune = 9,
    } = o;
    const g = this.ctx.createGain();
    this._env(g, t, gain, 0.004, dur, 0.05);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(cut * 1.8, t);
    lp.frequency.exponentialRampToValueAtTime(cut * 0.55, t + dur);
    const shaper = this._dist(1.6);
    const oscs = [];
    for (const midi of midis) {
      for (const det of [-detune, detune]) {
        const osc = this.ctx.createOscillator();
        osc.type = wave;
        osc.frequency.value = midiToFreq(midi);
        osc.detune.setValueAtTime(det + 150 + rnd(-2, 2), t);
        osc.detune.linearRampToValueAtTime(det, t + 0.035);
        osc.connect(lp);
        osc.start(t); osc.stop(t + dur + 0.08);
        oscs.push(osc);
      }
    }
    lp.connect(g); g.connect(shaper); shaper.connect(this.musicBus);
    const sends = this._send(shaper, 0.3, 0.42);
    oscs[0].onended = () => { lp.disconnect(); g.disconnect(); shaper.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  pad(t, midis, dur, o) {
    const { cut = 900, gain = 0.12, supersaw = false } = o;
    const g = this.ctx.createGain();
    const atk = Math.min(0.9, dur * 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + atk);
    g.gain.setValueAtTime(gain, t + Math.max(atk, dur - 0.6));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cut * 0.6, t);
    lp.frequency.linearRampToValueAtTime(cut * 1.3, t + dur * 0.7);
    lp.Q.value = 0.8;
    const oscs = [];
    const voices = Math.max(1, Math.min(7, o.voices ?? (supersaw ? 3 : 2)));
    for (const midi of midis) {
      for (let v = 0; v < voices; v++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = (v - (voices - 1) / 2) * 11 + rnd(-3, 3);
        osc.connect(lp);
        osc.start(t); osc.stop(t + dur + 0.1);
        oscs.push(osc);
      }
    }
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 120;
    lp.connect(g); g.connect(hp); hp.connect(this.musicBus);
    const sends = this._send(hp, 0.85, 0.12);
    oscs[0].onended = () => { lp.disconnect(); g.disconnect(); hp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  subDrone(t, dur) {
    const midi = this.track.root - 12;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToFreq(Math.max(24, midi));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.8);
    g.gain.setValueAtTime(0.09, t + Math.max(0.9, dur - 0.8));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.musicBus);
    osc.start(t); osc.stop(t + dur + 0.1);
    osc.onended = () => g.disconnect();
  }

  lead(t, midi, o) {
    const { tone = 2400, gain = 0.09, pluck = false, screech = false } = o;
    const f = midiToFreq(midi);
    const dur = pluck ? 0.14 : 0.18;
    const g = this.ctx.createGain();
    this._env(g, t, gain, pluck ? 0.002 : 0.01, dur, 0.04);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = screech ? 7 : 2;
    lp.frequency.setValueAtTime(tone * 1.7, t);
    lp.frequency.exponentialRampToValueAtTime(tone * 0.45, t + dur);
    const shaper = this._dist(screech ? 3 : 1.2);
    const a = this.ctx.createOscillator();
    a.type = o.wave || 'sawtooth';
    a.frequency.setValueAtTime(f, t);
    const b = this.ctx.createOscillator();
    b.type = 'square';
    b.frequency.value = f;
    const bg = this.ctx.createGain();
    bg.gain.value = 0.35;
    b.detune.value = o.detune ?? 9;
    if (screech) {
      a.frequency.setValueAtTime(f * 1.25, t);
      a.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    }
    a.connect(lp); b.connect(bg); bg.connect(lp);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;
    lp.connect(g); g.connect(shaper); shaper.connect(hp); hp.connect(this.musicBus);
    const sends = this._send(hp, 0.22, 0.38);
    a.start(t); b.start(t); a.stop(t + dur + 0.08); b.stop(t + dur + 0.08);
    a.onended = () => { lp.disconnect(); g.disconnect(); shaper.disconnect(); bg.disconnect(); hp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  /**
   * Hook voice: the second melodic signature. Three deliberately different
   * timbres share one envelope path — `hoover` (detuned saws with a falling
   * pitch and a peaking formant), `formant` (saw plus sub square through a
   * narrow band-pass vowel) and `pluck` (short square/triangle transient).
   * Gain is per track and always nonzero; it never reuses the lead voice.
   */
  hook(t, midi, o = {}) {
    const {
      voice = 'hoover', tone = 2200, gain = 0.08, formant = 900,
      detune = 9, dur = 0.16,
    } = o;
    const f = midiToFreq(midi);
    const g = this.ctx.createGain();
    this._env(g, t, gain, voice === 'pluck' ? 0.002 : 0.012, dur, 0.06);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = voice === 'pluck' ? 6 : 3.2;
    lp.frequency.setValueAtTime(tone * (voice === 'pluck' ? 1.8 : 1.35), t);
    lp.frequency.exponentialRampToValueAtTime(tone * (voice === 'pluck' ? 0.28 : 0.5), t + Math.max(0.06, dur));

    const oscs = [];
    const extras = [];
    const add = (type, freq, cents = 0, level = 1) => {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      if (voice === 'hoover') {
        osc.frequency.setValueAtTime(freq * 1.16, t);
        osc.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
      } else {
        osc.frequency.setValueAtTime(freq, t);
      }
      osc.detune.value = cents;
      const vg = this.ctx.createGain();
      vg.gain.value = level;
      osc.connect(vg);
      vg.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.08);
      oscs.push(osc);
      extras.push(vg);
    };

    if (voice === 'pluck') {
      add('square', f, 0, 0.45);
      add('triangle', f * 2, -4, 0.25);
    } else {
      add('sawtooth', f, -detune, 0.5);
      add('sawtooth', f, detune, 0.5);
      if (voice === 'formant') add('square', f / 2, 0, 0.35);
    }

    const colour = this.ctx.createBiquadFilter();
    if (voice === 'formant') {
      colour.type = 'bandpass';
      colour.frequency.value = formant;
      colour.Q.value = 5;
      // Keep a third of the dry low-passed saw so the vowel is a colour, not a
      // thin whistle that disappears on small speakers.
      const dry = this.ctx.createGain();
      dry.gain.value = 0.32;
      lp.connect(dry);
      dry.connect(g);
      extras.push(dry);
    } else if (voice === 'hoover') {
      colour.type = 'peaking';
      colour.frequency.value = formant;
      colour.Q.value = 2.5;
      colour.gain.value = 6;
    } else {
      colour.type = 'highpass';
      colour.frequency.value = 300;
    }

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = voice === 'pluck' ? 380 : 160;
    lp.connect(colour);
    colour.connect(g);
    g.connect(hp);
    hp.connect(this.musicBus);
    const sends = this._send(hp, voice === 'pluck' ? 0.18 : 0.38, voice === 'pluck' ? 0.3 : 0.22);
    oscs[0].onended = () => {
      lp.disconnect(); colour.disconnect(); g.disconnect(); hp.disconnect();
      extras.forEach((n) => n.disconnect());
      sends.forEach((n) => n.disconnect());
    };
  }

  /**
   * Chopped-vocal stab: one saw through two parallel band-pass "formants",
   * then a low-pass tone control. Two formants are enough to read as a vowel
   * without the cost of a full formant bank.
   */
  chop(t, midi, o = {}) {
    const { formant = 900, tone = 2600, gain = 0.09, dur = 0.16 } = o;
    const f = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t);

    const bpA = this.ctx.createBiquadFilter();
    bpA.type = 'bandpass';
    bpA.frequency.value = formant;
    bpA.Q.value = 6;
    const bpB = this.ctx.createBiquadFilter();
    bpB.type = 'bandpass';
    bpB.frequency.value = formant * 2.4;
    bpB.Q.value = 8;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = tone;

    const g = this.ctx.createGain();
    this._env(g, t, gain, 0.003, dur, 0.05);

    osc.connect(bpA); osc.connect(bpB);
    bpA.connect(lp); bpB.connect(lp);
    lp.connect(g);
    // Keep a little unfiltered saw under the formants so the hit has body.
    const dry = this.ctx.createGain();
    dry.gain.value = 0.18;
    osc.connect(dry); dry.connect(g);
    g.connect(this.musicBus);
    const sends = this._send(g, 0.3, 0.18);

    osc.start(t); osc.stop(t + dur + 0.08);
    osc.onended = () => {
      bpA.disconnect(); bpB.disconnect(); lp.disconnect(); dry.disconnect();
      g.disconnect();
      sends.forEach((n) => n.disconnect());
    };
  }

  /**
   * 16th-note arpeggio pluck: saw plus a slightly detuned square through a
   * resonant low-pass with a fast falling envelope. The delay send makes the
   * repeats sit behind the pad instead of on top of it.
   */
  arp(t, midi, o = {}) {
    const { cut = 2600, res = 9, gain = 0.06, dur = 0.08 } = o;
    const f = midiToFreq(midi);
    const saw = this.ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(f, t);
    const square = this.ctx.createOscillator();
    square.type = 'square';
    square.frequency.setValueAtTime(f, t);
    square.detune.value = 7;
    const squareG = this.ctx.createGain();
    squareG.gain.value = 0.3;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = res;
    lp.frequency.setValueAtTime(cut * 1.7, t);
    lp.frequency.exponentialRampToValueAtTime(cut * 0.5, t + Math.max(0.03, dur));

    const g = this.ctx.createGain();
    this._env(g, t, gain, 0.002, dur, 0.03);

    saw.connect(lp); square.connect(squareG); squareG.connect(lp);
    lp.connect(g); g.connect(this.musicBus);
    const sends = this._send(g, 0.18, 0.28);

    saw.start(t); square.start(t);
    saw.stop(t + dur + 0.06); square.stop(t + dur + 0.06);
    saw.onended = () => {
      lp.disconnect(); g.disconnect(); squareG.disconnect();
      sends.forEach((n) => n.disconnect());
    };
  }

  riser(t, dur) {
    const { src, out } = this._noise(t, dur, 0.2);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(8500, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + dur * 0.92);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(1, t);
    out.connect(bp); bp.connect(g); g.connect(this.musicBus);
    const sends = this._send(g, 0.5, 0);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + dur);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(0.035, t + dur * 0.9);
    og.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(og); og.connect(this.musicBus);
    osc.start(t); osc.stop(t + dur + 0.05);
    src.onended = () => { out.disconnect(); bp.disconnect(); g.disconnect(); sends.forEach((n) => n.disconnect()); };
    osc.onended = () => og.disconnect();
  }

  impact(t) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    const shaper = this._dist(2);
    osc.connect(g); g.connect(shaper); shaper.connect(this.musicBus);
    const sends = this._send(shaper, 0.5, 0);
    osc.start(t); osc.stop(t + 1.5);
    osc.onended = () => { g.disconnect(); shaper.disconnect(); sends.forEach((n) => n.disconnect()); };

    const { src, out } = this._noise(t, 0.5, 0.22);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    out.connect(lp); lp.connect(this.musicBus);
    src.onended = () => { out.disconnect(); lp.disconnect(); };
  }

  crash(t) {
    if (this.samples.ready) {
      this.sampleHit('crash909', t, {
        gain: 0.3, pan: rnd(-0.2, 0.2), rev: 0.5, del: 0.1, hp: 350,
      });
      return;
    }
    const { src, out } = this._noise(t, 1.4, 0.16);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    out.connect(hp); hp.connect(this.musicBus);
    const sends = this._send(hp, 0.5, 0.1);
    src.onended = () => { out.disconnect(); hp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  /** Filtered noise swell: reads as the room roaring when the drop lands. */
  crowdSwell(t) {
    const { src, out } = this._noise(t, 2.6, 0.001);
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.07, t + 0.3);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.linearRampToValueAtTime(1500, t + 0.6);
    bp.frequency.exponentialRampToValueAtTime(600, t + 2.2);
    bp.Q.value = 0.8;
    const bp2 = this.ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.value = 2300;
    bp2.Q.value = 1.2;
    out.connect(bp); bp.connect(bp2); bp2.connect(this.musicBus);
    const sends = this._send(bp2, 0.4, 0);
    src.onended = () => { out.disconnect(); bp.disconnect(); bp2.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  reverseCrash(t, dur) {
    const { src, out } = this._noise(t, dur, 0.001);
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.2, t + dur * 0.98);
    out.gain.linearRampToValueAtTime(0.0001, t + dur);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    out.connect(hp); hp.connect(this.musicBus);
    src.onended = () => { out.disconnect(); hp.disconnect(); };
  }

  downlifter(t, dur) {
    const { src, out } = this._noise(t, dur, 0.16);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(7000, t);
    bp.frequency.exponentialRampToValueAtTime(300, t + dur);
    out.connect(bp); bp.connect(this.musicBus);
    const sends = this._send(bp, 0.4, 0);
    src.onended = () => { out.disconnect(); bp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  // =====================================================================
  // DJ transition
  // =====================================================================

  /**
   * Last outro bar of the outgoing track: open the arrangement filter and throw
   * the bus into the delay/reverb returns. Called by barBoundary, because the
   * tail has to play one bar before the switch; applyTrack() owns the rest.
   */
  armOutroTail(t, barDur) {
    if (!this.sectionFilter) return;
    this._openFilter(t, Math.min(0.5, barDur * 0.5));
    this._tailThrow(t, Math.min(0.9, barDur * 0.6));
    this._outroTailAt = t + barDur;
  }

  /** Ramp the arrangement low-pass wide open so the outgoing tail is audible. */
  _openFilter(t, time) {
    if (!this.sectionFilter) return;
    const sf = this.sectionFilter.frequency;
    sf.cancelScheduledValues(t);
    sf.setValueAtTime(4500, t);
    sf.exponentialRampToValueAtTime(18000, t + time);
  }

  /**
   * Filtered noise thrown hard into the delay and reverb returns: the audible
   * half of a hand-off. Direct level is tiny; the returns carry the tail across
   * the bar line so the cut is never abrupt.
   */
  _tailThrow(t, dur) {
    if (!this.musicBus) return;
    const { src, out } = this._noise(t, dur, 0.001);
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.075, t + dur * 0.75);
    out.gain.linearRampToValueAtTime(0.0001, t + dur);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6500, t);
    bp.frequency.exponentialRampToValueAtTime(700, t + dur);
    bp.Q.value = 0.9;
    out.connect(bp); bp.connect(this.musicBus);
    const sends = this._send(bp, 0.9, 0.7);
    src.onended = () => { out.disconnect(); bp.disconnect(); sends.forEach((n) => n.disconnect()); };
  }

  /** New intro's first bar: the impact (and crash) that lands after the tail. */
  _landIntro(t) {
    if (this.track.fx.impact) this.impact(t);
    if (this.track.fx.crash) this.crash(t);
  }

  /** Force the arrangement/kick gates open after a restart or immediate jump. */
  _resetGates(t) {
    for (const gate of [this.musicGate, this.kickGate, this.gapGate]) {
      if (!gate) continue;
      gate.gain.cancelScheduledValues(t);
      gate.gain.setValueAtTime(1, t);
    }
  }

  // =====================================================================
  // control + state
  // =====================================================================

  getState() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    let entry = null;
    for (let i = this.grid.length - 1; i >= 0; i--) {
      if (this.grid[i].time <= now) { entry = this.grid[i]; break; }
    }
    if (!entry) entry = this.grid[0] || null;
    let phase = 0;
    if (entry) phase = clamp((now - entry.time) / entry.dur, 0, 1.2);
    const stepFloat = entry ? entry.step + phase : 0;
    let pulse = 0;
    for (const k of this.kickTimes) {
      if (k <= now) pulse += Math.exp(-(now - k) * 8.5);
    }
    const tr = this.track || TRACKS[0];
    const sec = entry && entry.section ? entry.section
      : { name: 'intro', index: 0, bars: 8, progress: 0, last: false };
    return {
      playing: this.playing,
      now,
      bpm: tr.bpm,
      track: tr,
      trackIndex: this.trackIndex,
      bar: entry ? entry.bar : 0,
      section: sec,
      step: entry ? entry.step : 0,
      stepFloat,
      phase,
      beat: stepFloat / 4,
      barFloat: stepFloat / 16,
      kickPulse: Math.min(1.4, pulse),
      level: this.getLevel(),
    };
  }

  getLevel() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this._levelBuf);
    let sum = 0;
    for (let i = 0; i < this._levelBuf.length; i += 4) {
      const v = this._levelBuf[i];
      sum += v * v;
    }
    const rms = Math.sqrt(sum / (this._levelBuf.length / 4));
    this.level += (Math.min(1, rms * 3.6) - this.level) * 0.2;
    return this.level;
  }

  getSpectrum() {
    if (!this.analyser) return null;
    if (!this._freqBuf) this._freqBuf = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(this._freqBuf);
    return this._freqBuf;
  }

  /** True when `indices` is a permutation of every TRACKS index. */
  _validOrder(indices) {
    if (!Array.isArray(indices) || indices.length !== TRACKS.length) return false;
    const seen = new Set();
    for (const index of indices) {
      if (!Number.isInteger(index) || index < 0 || index >= TRACKS.length || seen.has(index)) {
        return false;
      }
      seen.add(index);
    }
    return true;
  }

  /** Keep the internal order cursor on the current or queued track. */
  _syncOrderPos(index = this.pendingIndex != null ? this.pendingIndex : this.trackIndex) {
    this.orderPos = this.order ? this.order.indexOf(index) : -1;
    return this.orderPos;
  }

  /**
   * Step through the running order, wrapping at both ends. Without an order
   * this is the old sequential walk. The base is the queued track when one is
   * pending, so repeated next()/prev() presses move the queue forward.
   */
  _walk(dir) {
    const base = this.pendingIndex != null ? this.pendingIndex : this.trackIndex;
    if (this.order) {
      let pos = this.order.indexOf(base);
      if (pos < 0) pos = dir > 0 ? -1 : 0;
      return this.order[(pos + dir + this.order.length) % this.order.length];
    }
    return (base + dir + TRACKS.length) % TRACKS.length;
  }

  select(index, immediate = false) {
    if (!this.ready) return;
    if (!Number.isInteger(index) || index < 0 || index >= TRACKS.length) return;
    if (!this.playing) immediate = true;
    if (this.order) this.orderPos = this.order.indexOf(index);
    if (immediate) {
      this.applyTrack(index);
      this.trackBar = 0;
      this.curSection = null;
      this.nextTime = this.ctx.currentTime + 0.06;
      this.step = Math.ceil(this.step / 16) * 16;
      this.grid.length = 0;
      this._resetGates(this.ctx.currentTime);
    } else {
      this.pendingIndex = index;
    }
  }

  next() {
    this.select(this._walk(1));
  }

  prev() {
    this.select(this._walk(-1));
  }

  /**
   * Reseed the musical RNG and restart the acid line from the track's authored
   * notes/accents. Returns the stored seed.
   */
  setSeed(seed) {
    const n = Number(seed);
    this.seed = Number.isFinite(n) ? (n >>> 0) : 0;
    // xorshift cannot leave zero; 0 is still what getSeed reports.
    this._rng = this.seed || 0x9e3779b9;
    this._resetAcid();
    return this.seed;
  }

  getSeed() {
    return this.seed;
  }

  /**
   * Install the running order as TRACKS indices. Invalid input returns false
   * and leaves the previous order untouched.
   */
  setOrder(indices) {
    if (!this._validOrder(indices)) return false;
    this.order = indices.slice();
    this._syncOrderPos();
    return true;
  }

  getOrder() {
    return this.order ? this.order.slice() : null;
  }

  /** Serializable seed/order/cursor state for share links and tests. */
  getSetState() {
    return {
      seed: this.seed,
      order: this.order ? this.order.slice() : null,
      trackIndex: this.trackIndex,
    };
  }

  async toggle() {
    if (!this.ctx) return this.playing;
    if (this.playing) {
      this.playing = false;
      this.fadeTo(0, 0.15);
      setTimeout(() => { if (!this.playing && this.ctx) this.ctx.suspend(); }, 220);
    } else {
      await this.ctx.resume();
      this.playing = true;
      // The scheduler may have queued seconds ahead before suspending.
      // Restart the queue from now so resuming is instant.
      this.nextTime = this.ctx.currentTime + 0.06;
      this._resetGates(this.ctx.currentTime);
      this.fadeTo(1, 0.2);
      this.tick();
    }
    return this.playing;
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
  }

  /**
   * Solo the kick bus for an owner A/B. Everything outside the kick is ramped
   * down (music bus and its returns, room-tone bed) and the exact gains that
   * were live before the solo are restored on release. Idempotent.
   * @param {boolean} on
   * @returns {boolean} the solo state after the call
   */
  setSoloKick(on) {
    if (!this.ready) return this._soloKick;
    const solo = !!on;
    if (solo === this._soloKick) return this._soloKick;
    const now = this.ctx.currentTime;
    if (solo) {
      this._soloPrev = {
        bed: this.bedSolo.gain.value,
        music: this.musicBus.gain.value,
        rev: this.revReturn.gain.value,
        delay: this.delayGain.gain.value,
      };
    }
    const to = solo
      ? { bed: 0.0001, music: 0.0001, rev: 0.0001, delay: 0.0001 }
      : this._soloPrev;
    if (!to) return this._soloKick;
    this.bedSolo.gain.setTargetAtTime(to.bed, now, 0.02);
    this.musicBus.gain.setTargetAtTime(to.music, now, 0.02);
    this.revReturn.gain.setTargetAtTime(to.rev, now, 0.02);
    this.delayGain.gain.setTargetAtTime(to.delay, now, 0.02);
    this._soloKick = solo;
    return this._soloKick;
  }

  /**
   * The bar is not only visual: each active shot also bends the music bus.
   * Called every frame; only acts when the set actually changes.
   */
  setDrinkFx(ids) {
    if (!this.ready || !this.drinkFilter) return;
    const key = ids.slice().sort().join(',');
    if (key === this._drinkKey) return;
    this._drinkKey = key;
    const has = (id) => ids.includes(id);
    let cutoff = 20000;
    let q = 0.7;
    let chorus = 0;
    let delay = 0.34;
    let shelf = 0;
    let glitch = false;

    if (has('acid')) { cutoff = 2600; q = 5.5; chorus = 0.22; delay = 0.48; }
    if (has('neon')) chorus = Math.max(chorus, 0.42);
    if (has('double')) chorus = Math.max(chorus, 0.56);
    if (has('kaleido')) { chorus = Math.max(chorus, 0.25); delay = Math.max(delay, 0.46); }
    if (has('dust')) { cutoff = Math.min(cutoff, 12000); delay = Math.max(delay, 0.44); shelf = 2.5; }
    if (has('dark')) { cutoff = Math.min(cutoff, 900); shelf = -4; q = 2; }
    if (has('glitch')) { glitch = true; delay = Math.max(delay, 0.5); chorus = Math.max(chorus, 0.18); }
    if (has('energy')) { shelf = 3.5; delay = Math.max(delay, 0.4); }
    // The four bar-expansion shots. Cutoff/Q/chorus/delay follow the old
    // min/max rules; shelf is additive because it is bipolar, and its sum is
    // bounded so a 12-shot stack cannot gut or spike the high band. The old
    // lines above stay untouched, so any old-8-only stack is bit-identical.
    if (has('fairy')) { cutoff = Math.min(cutoff, 5000); chorus = Math.max(chorus, 0.3); delay = Math.max(delay, 0.4); shelf += 1; }
    if (has('shrimp')) { cutoff = Math.min(cutoff, 3200); q = Math.max(q, 3); chorus = Math.max(chorus, 0.1); delay = Math.max(delay, 0.55); shelf += 3; }
    if (has('glass')) { cutoff = Math.min(cutoff, 9000); chorus = Math.max(chorus, 0.2); delay = Math.max(delay, 0.35); shelf += 1.5; }
    if (has('void')) { cutoff = Math.min(cutoff, 700); q = Math.max(q, 2); chorus = Math.max(chorus, 0.1); delay = Math.max(delay, 0.6); shelf -= 5; }
    shelf = clamp(shelf, -6, 6);

    const now = this.ctx.currentTime;
    this.drinkFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
    this.drinkFilter.Q.setTargetAtTime(q, now, 0.18);
    this.chorusWet.gain.setTargetAtTime(chorus, now, 0.25);
    this.delayGain.gain.setTargetAtTime(delay, now, 0.25);
    this.drinkShelf.gain.setTargetAtTime(shelf, now, 0.25);
    this.glitchGain.gain.cancelScheduledValues(now);
    if (glitch) {
      this.glitchGain.gain.setTargetAtTime(0.58, now, 0.05);
      this.glitchDepth.gain.setTargetAtTime(0.4, now, 0.05);
      this.glitchLfo.frequency.setTargetAtTime((this.track.bpm / 60) * 4, now, 0.1);
    } else {
      this.glitchGain.gain.setTargetAtTime(1, now, 0.08);
      this.glitchDepth.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  fadeTo(scale, time) {
    if (!this.master) return;
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(this.volume * scale, now + time);
  }

  // --- bar + UI sfx ------------------------------------------------------

  drinkSfx(hue = 0) {
    if (!this.ctx || !this.ready) return;
    const t = this.ctx.currentTime + 0.01;
    // pour
    const { src, out } = this._noise(t, 0.32, 0.16);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.3);
    bp.Q.value = 2;
    out.connect(bp); bp.connect(this.musicBus);
    src.onended = () => { out.disconnect(); bp.disconnect(); };
    // ice clink
    for (let i = 0; i < 3; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2200 + Math.random() * 2600 + hue * 120;
      const g = this.ctx.createGain();
      const tt = t + 0.06 + i * 0.07;
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(0.05, tt + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.18);
      o.connect(g); g.connect(this.musicBus);
      const sends = this._send(g, 0.5, 0);
      o.start(tt); o.stop(tt + 0.2);
      o.onended = () => { g.disconnect(); sends.forEach((n) => n.disconnect()); };
    }
  }
}
