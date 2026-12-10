/**
 * Bar menu. Every drink is a timed post-processing state: the screen is the
 * high, the music never stops. Values stack, capped to keep the picture
 * readable and below seizure territory.
 */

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
    name: 'НЕОН-ШОТ',
    sub: 'краситель «электро»',
    desc: 'все цвета едут по кругу',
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
    name: 'ДВОЙНАЯ ДОЗА',
    sub: 'два бара, два диджея',
    desc: 'двоится всё, включая реальность',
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
    name: 'КИСЛОТА',
    sub: 'без сахара',
    desc: 'комната выгибается наизнанку',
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
    name: 'ЛУННАЯ ПЫЛЬ',
    sub: 'светится изнутри',
    desc: 'дым становится молоком',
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
    name: 'ЭНЕРГЕТИК',
    sub: 'сердце на 200',
    desc: 'вспышки в такт, зрачки в фокус',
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
    name: 'ТЁМНАЯ МАТЕРИЯ',
    sub: 'не спрашивай, что внутри',
    desc: 'пленка проявляется наоборот',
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
    name: 'ГЛЮК',
    sub: 'ошибка в матрице',
    desc: 'кадры рвутся по швам',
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
    name: 'КАЛЕЙДОСКОП',
    sub: 'десять тысяч креветок',
    desc: 'зал складывается в мандалу',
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
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class EffectsManager {
  constructor() {
    this.active = [];
    this.lastUsed = {};
    this.values = this.blank();
  }

  blank() {
    return { ...BASE, tint: [1, 1, 1] };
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
    if (this.active.length >= 3) {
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
    v.rgb = clamp(v.rgb, 0, 1.2);
    v.warp = clamp(v.warp, -0.4, 0.5);
    v.zoom = clamp(v.zoom, 0.85, 1.25);
    v.kaleido = clamp(v.kaleido, 0, 1);
    v.pixel = clamp(v.pixel, 0, 1);
    v.ghost = clamp(v.ghost, 0, 1.3);
    v.invert = clamp(v.invert, 0, 1);
    v.sat = clamp(v.sat, 0, 2.2);
    v.bright = clamp(v.bright, 0.4, 1.7);
    v.contrast = clamp(v.contrast, 0.7, 1.7);
    v.strobe = clamp(v.strobe, 0, 0.2);
    v.noise = clamp(v.noise, 0, 0.2);
    v.vignette = clamp(v.vignette, 0, 1);
    v.slice = clamp(v.slice, 0, 1);
    v.wobble = clamp(v.wobble, 0, 1.4);
    v.time = now;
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
