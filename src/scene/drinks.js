/**
 * Bar menu. Every drink is a timed post-processing state: the screen is the
 * high, the music never stops. Values stack, capped to keep the picture
 * readable and below seizure territory. The 3-shot stack is a readability
 * default, not a hard rule: the manager can lift it, which makes the clamps in
 * `update()` the only thing standing between 12 stacked drinks and a broken
 * frame.
 */

/** Hard cap on simultaneous shots when the unlimited switch is off. */
const MAX_ACTIVE = 3;

/** Per-shot uniform bounds, applied once after all active shots have stacked. */
const LIMITS = {
  rgb: [0, 1.2],
  warp: [-0.4, 0.5],
  zoom: [0.85, 1.25],
  kaleido: [0, 1],
  pixel: [0, 1],
  ghost: [0, 1.3],
  invert: [0, 1],
  sat: [0, 2.2],
  bright: [0.4, 1.7],
  contrast: [0.7, 1.7],
  strobe: [0, 0.2],
  noise: [0, 0.2],
  scan: [0, 0.35],
  vignette: [0, 1],
  slice: [0, 1],
  wobble: [0, 1.4],
  grain: [0, 2],
  shakeX: [-0.015, 0.015],
  shakeY: [-0.015, 0.015],
};

// Non-finite input (e.g. a bad kickPulse from a dropped audio frame) must not
// poison the uniform; falling back to the lower bound keeps the frame drawable.
const clamp = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);

const TAU = Math.PI * 2;

/**
 * Fold an angle into [-π, π]. `hueRotate` only uses cos/sin of this value, so
 * wrapping is visually identical to the raw accumulation while keeping the
 * uniform bounded when shots stack for a full minute.
 */
function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  return a - TAU * Math.floor((a + Math.PI) / TAU);
}

const BASE = {
  rgb: 0,
  warp: 0,
  zoom: 1,
  kaleido: 0,
  pixel: 0,
  ghost: 0,
  invert: 0,
  hue: 0,
  sat: 1,
  bright: 1,
  contrast: 1,
  strobe: 0,
  noise: 0.018,
  scan: 0.035,
  vignette: 0.72,
  slice: 0,
  wobble: 0,
  grain: 0,
  tint: [1, 1, 1],
  shakeX: 0,
  shakeY: 0,
  time: 0,
};

export const DRINKS = [
  {
    id: 'neon',
    name: 'NEON SHOT',
    sub: 'electro dye',
    desc: 'all colours ride in circles',
    color: '#ff2ec4',
    dur: 16000,
    cd: 7000,
    apply(v, env, t) {
      v.hue += (t * 0.7 + Math.sin(t * 0.6) * 0.3) * env;
      v.sat += 0.4 * env;
      v.bright += 0.06 * env;
      v.grain += 0.25 * env;
    },
  },
  {
    id: 'double',
    name: 'DOUBLE DOSE',
    sub: 'two bars, two DJs',
    desc: 'everything doubles, reality included',
    color: '#8a5cff',
    dur: 15000,
    cd: 8000,
    apply(v, env) {
      v.ghost += env;
      v.rgb += 0.8 * env;
      v.sat += 0.12 * env;
      v.contrast += 0.12 * env;
    },
  },
  {
    id: 'acid',
    name: 'ACID',
    sub: 'sugar free',
    desc: 'the room bends inside out',
    color: '#8dff2e',
    dur: 20000,
    cd: 9000,
    apply(v, env, t) {
      v.warp += (0.28 + Math.sin(t * 0.7) * 0.1) * env;
      v.wobble += 1.1 * env;
      v.hue += Math.sin(t * 0.9) * 0.55 * env;
      v.sat += 0.38 * env;
      v.rgb += 0.18 * env;
      v.zoom += 0.015 * env;
    },
  },
  {
    id: 'dust',
    name: 'MOON DUST',
    sub: 'glows from within',
    desc: 'the smoke turns to milk',
    color: '#bde6ff',
    dur: 18000,
    cd: 8000,
    apply(v, env, t) {
      v.bright += 0.18 * env;
      v.sat -= 0.14 * env;
      v.ghost += 0.35 * env;
      v.zoom += (0.025 + Math.sin(t * 0.5) * 0.006) * env;
      v.noise += 0.05 * env;
      v.grain += 0.8 * env;
      v.vignette -= 0.18 * env;
      v.tint[0] *= 1 + 0.06 * env;
      v.tint[2] *= 1 + 0.12 * env;
    },
  },
  {
    id: 'energy',
    name: 'ENERGY',
    sub: 'heart at 200',
    desc: 'flashes on the beat, pupils in focus',
    color: '#ffe22e',
    dur: 14000,
    cd: 7000,
    apply(v, env, t, state) {
      const p = Math.min(1.3, state.kickPulse || 0);
      v.bright += (0.12 + p * 0.28) * env;
      v.contrast += 0.18 * env;
      v.zoom += (0.02 + p * 0.025) * env;
      v.rgb += 0.3 * env;
      v.strobe += Math.min(0.16, p * 0.13) * env;
      v.shakeX += (Math.random() - 0.5) * 0.0026 * p * env;
      v.shakeY += (Math.random() - 0.5) * 0.0022 * p * env;
      void t;
    },
  },
  {
    id: 'dark',
    name: 'DARK MATTER',
    sub: 'don\'t ask what\'s inside',
    desc: 'the film develops in reverse',
    color: '#7a2eff',
    dur: 15000,
    cd: 10000,
    apply(v, env, t) {
      v.invert += 0.92 * env;
      v.sat -= 0.5 * env;
      v.bright -= 0.06 * env;
      v.vignette += 0.25 * env;
      v.hue += 0.2 * Math.sin(t * 0.4) * env;
      v.tint[0] *= 1 + 0.25 * env;
      v.tint[1] *= 1 - 0.2 * env;
      v.tint[2] *= 1 + 0.45 * env;
      v.grain += 0.4 * env;
    },
  },
  {
    id: 'glitch',
    name: 'GLITCH',
    sub: 'a glitch in the matrix',
    desc: 'frames tear at the seams',
    color: '#26e5ff',
    dur: 13000,
    cd: 9000,
    apply(v, env, t) {
      const burst = Math.sin(t * 9) > 0.35 ? 1 : 0.35;
      v.pixel += 0.55 * env * burst;
      v.slice += env * burst;
      v.rgb += 0.9 * env;
      v.noise += 0.1 * env;
      v.sat += 0.2 * env;
      v.shakeX += (Math.random() - 0.5) * 0.005 * env * burst;
      v.shakeY += (Math.random() - 0.5) * 0.003 * env * burst;
    },
  },
  {
    id: 'kaleido',
    name: 'KALEIDOSCOPE',
    sub: 'ten thousand shrimp',
    desc: 'the room folds into a mandala',
    color: '#1effc3',
    dur: 17000,
    cd: 9000,
    apply(v, env, t) {
      v.kaleido += env;
      v.sat += 0.28 * env;
      v.hue += Math.sin(t * 0.35) * 0.5 * env;
      v.zoom += 0.03 * env;
      v.rgb += 0.12 * env;
    },
  },
  {
    id: 'fairy',
    name: 'GREEN FAIRY',
    sub: 'absinthe, 45 rpm',
    desc: 'the room blooms in a fairy ring',
    color: '#39ff88',
    dur: 21000,
    cd: 9000,
    apply(v, env, t) {
      // Deliberately never a full kaleido: at 0.8 the mandala still reads as a
      // room, and the wobble is what sells "fairy" rather than KALEIDOSCOPE.
      v.kaleido += 0.8 * env;
      v.wobble += (0.9 + Math.sin(t * 0.5) * 0.15) * env;
      v.hue += Math.sin(t * 0.45) * 0.4 * env;
      v.sat += 0.5 * env;
      // Green bias lives in the tint, so hue keeps drifting without dropping
      // the absinthe colour.
      v.tint[0] *= 1 - 0.15 * env;
      v.tint[1] *= 1 + 0.18 * env;
      v.tint[2] *= 1 - 0.1 * env;
    },
  },
  {
    id: 'shrimp',
    name: 'SHRIMP BLOOD',
    sub: 'iron and chitin',
    desc: 'the pulse hits your eyes in red',
    color: '#e01b2e',
    dur: 18000,
    cd: 8500,
    apply(v, env, t, state) {
      const p = Math.min(1.3, Math.max(0, (state && state.kickPulse) || 0));
      // Kick-timed, not free-running: the strobe/zoom only flare on the beat,
      // which keeps this distinct from ENERGY's constant brightening.
      v.tint[0] *= 1 + 0.5 * env;
      v.tint[1] *= 1 - 0.3 * env;
      v.tint[2] *= 1 - 0.35 * env;
      v.contrast += (0.3 + p * 0.12) * env;
      v.rgb += (0.55 + p * 0.2) * env;
      v.zoom += (0.02 + p * 0.035) * env;
      v.strobe += Math.min(0.12, p * 0.11) * env;
      v.sat += 0.18 * env;
      void t;
    },
  },
  {
    id: 'glass',
    name: 'GLASS GREY',
    sub: 'transparent but noisy',
    desc: 'everything shows through, in a grid',
    color: '#dfe6f2',
    dur: 16000,
    cd: 7500,
    apply(v, env) {
      // Ghost + pixel + scan is a combination no other shot uses: frosted pane
      // rather than the ghost-only DOUBLE DOSE or the pixel-burst GLITCH.
      v.ghost += 0.75 * env;
      v.pixel += 0.4 * env;
      v.rgb += 0.45 * env;
      v.bright += 0.16 * env;
      v.scan += 0.22 * env;
      v.contrast += 0.1 * env;
      v.noise += 0.02 * env;
      v.zoom += 0.012 * env;
    },
  },
  {
    id: 'void',
    name: 'BLACK HOLE',
    sub: 'an event horizon in a glass',
    desc: 'light does not return, frames tear',
    color: '#3b1a52',
    dur: 15000,
    cd: 9500,
    apply(v, env, t) {
      const pull = 0.5 + 0.5 * Math.sin(t * 2.2);
      // Unlike DARK MATTER this is only a partial invert with the colour
      // drained out and slices tearing: no grain, no tint, and it pulls the
      // picture inward instead of leaving the framing alone.
      v.invert += (0.45 + pull * 0.2) * env;
      v.sat -= 0.7 * env;
      v.vignette += 0.28 * env;
      v.slice += (0.35 + pull * 0.35) * env;
      v.zoom -= 0.05 * env;
      v.bright -= 0.08 * env;
      v.noise += 0.03 * env;
    },
  },
];

export class EffectsManager {
  constructor() {
    this.active = [];
    this.lastUsed = {};
    this.unlimited = false;
    this.values = this.blank();
  }

  blank() {
    return { ...BASE, tint: [1, 1, 1] };
  }

  /**
   * Lift (`true`) or restore (`false`) the 3-shot stack cap.
   * Turning off trims immediately to the newest MAX_ACTIVE shots: with 12
   * active, every drink is rejected by `canDrink` (`active`), so a deferred
   * "next drink trims" path is unreachable and the cap could stay off while
   * the UI claims `max 3`. Cooldown bookkeeping is untouched, so a trimmed
   * shot cannot be re-drunk before its cd expires.
   */
  setUnlimited(on) {
    this.unlimited = !!on;
    if (!this.unlimited && this.active.length > MAX_ACTIVE) {
      this.active = this.active.slice(-MAX_ACTIVE);
    }
    return this.unlimited;
  }

  get(id) {
    return DRINKS.find((d) => d.id === id);
  }

  /** true if drinkable; returns {ok, reason} */
  canDrink(drink, now) {
    const remaining = this.cooldownLeft(drink, now);
    if (remaining > 0) return { ok: false, reason: 'cooldown', remaining };
    if (this.active.some((a) => a.drink.id === drink.id)) return { ok: false, reason: 'active' };
    return { ok: true };
  }

  cooldownLeft(drink, now) {
    const last = this.lastUsed[drink.id];
    if (last == null) return 0;
    const used = this.active.find((a) => a.drink.id === drink.id);
    const since = used ? used.t0 : last;
    return Math.max(0, drink.cd - (now - since) * 1000);
  }

  drink(drink, now) {
    const can = this.canDrink(drink, now);
    if (!can.ok) return can;
    while (!this.unlimited && this.active.length >= MAX_ACTIVE) {
      const removed = this.active.shift();
      removed.dead = true;
    }
    this.active.push({ drink, t0: now, dur: drink.dur / 1000 });
    this.lastUsed[drink.id] = now;
    return { ok: true };
  }

  update(now, state) {
    const v = this.blank();
    v.time = now;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      const p = (now - a.t0) / a.dur;
      if (p >= 1 || a.dead) {
        this.active.splice(i, 1);
        continue;
      }
      const fadeIn = clamp(p / 0.05, 0, 1);
      const fadeOut = clamp((1 - p) / 0.1, 0, 1);
      const env = Math.min(1, fadeIn, fadeOut);
      a.drink.apply(v, env, now, state);
    }
    for (const key of Object.keys(LIMITS)) {
      const [lo, hi] = LIMITS[key];
      v[key] = clamp(v[key], lo, hi);
    }
    v.hue = wrapAngle(v.hue);
    v.time = Number.isFinite(now) ? now : 0;
    for (let i = 0; i < 3; i++) v.tint[i] = clamp(v.tint[i], 0, 1.8);
    this.values = v;
    return v;
  }

  progress(now) {
    return this.active.map((a) => ({
      drink: a.drink,
      left: Math.max(0, 1 - (now - a.t0) / a.dur),
      remaining: Math.max(0, (a.dur - (now - a.t0)) * 1000),
    }));
  }
}
