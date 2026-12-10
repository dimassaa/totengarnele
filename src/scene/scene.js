/**
 * The room: industrial basement, LED wall, DJ booth, bar, lasers and a lot
 * of dancing shrimp. Canvas 2D, pre-baked sprites, additive light layers.
 * The 16th-note clock comes from the audio engine.
 */

import { makeBigShrimp, makeShadow, SHRIMP_COLORS } from './shrimp.js';import { paletteOf } from './palettes.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Pyro pool size. Fixed at construction so a burst never allocates mid-frame.
const PYRO_MAX = 240;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const LED_MODES = ['rings', 'bars', 'eye', 'mascot', 'spiral', 'grid', 'text', 'checker'];

// Which shrimp colour reads best against each room palette.
const PAL_COLOR = {
  blood: 6, acid: 2, rust: 3, magenta: 9, toxic: 5, violet: 4, teal: 7,
  cyan: 1, amber: 10, lime: 2, ice: 11, inferno: 6, pink: 0,
};

export class ClubScene {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.sprites = sprites;
    this.W = 1280;
    this.H = 720;
    this.dpr = 1;
    this.time = 0;
    this.crowd = [];
    this.dust = [];
    this.confetti = [];
    this.lasers = [];
    this.particlesReady = false;
    this.palette = paletteOf({ palette: 'blood' });
    this.trackIndex = -1;
    this.ledMode = 'rings';
    this.djSprites = null;
    this.djPalette = 0;
    this.lastSection = 'intro';
    this.sectionAge = 0;
    this.barRect = { x: 0, y: 0, w: 0, h: 0 };
    this.djRect = { x: 0, y: 0, w: 0, h: 0 };
    this.hoverBar = false;
    this.hoverDJ = false;
    this.energy = 0.8;
    this.dropFlash = 0;
    this._prevFlash = 0;
    // Set every frame by main (B): clock time of day and the calm/panic mode.
    // nightPhase 0 = 03:12 (deep night), 1 = 07:00 (dawn).
    this.nightPhase = 0.12;
    this.calm = false;
    this.surfers = [
      { p: 0.1, y: 0.5, speed: 0.045, color: 3, phase: 0.2 },
      { p: 0.62, y: 0.47, speed: -0.036, color: 8, phase: 0.7 },
    ];
    this.beatHistory = [];
    this._lastKick = 0;
    this.setupLED();
    this.setupPyro();
  }

  setupLED() {
    this.led = document.createElement('canvas');
    this.led.width = 240;
    this.led.height = 132;
    this.ledCtx = this.led.getContext('2d');
    this.ledCtx.imageSmoothingEnabled = false;
  }

  /**
   * Three stage jets (two pyro, one CO2). Particle objects are preallocated and
   * reused, so a burst allocates nothing and can never exceed PYRO_MAX.
   */
  setupPyro() {
    this.pyro = Array.from({ length: PYRO_MAX }, () => ({
      alive: false, x: 0, y: 0, vx: 0, vy: 0, grav: 0,
      life: 0, max: 1, size: 1, hot: 0, co2: false,
    }));
    this.pyroCursor = 0;
    this.pyroBurst = 0;      // remaining emission window, seconds
    this.pyroEmit = 0;       // fractional particle accumulator
    this.pyroCooldown = 0;   // guards double triggers on the same drop
    this.pyroJets = [
      { xf: 0.34, co2: false },
      { xf: 0.5, co2: true },
      { xf: 0.66, co2: false },
    ];
  }

  resize(cssW, cssH, dpr) {
    this.dpr = dpr;
    this.W = cssW;
    this.H = cssH;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildCrowd();
    this.buildDust();
  }

  setTrack(track, index) {
    if (index === this.trackIndex) return;
    this.trackIndex = index;
    this.palette = paletteOf(track);
    this.energy = track.energy ?? 0.8;
    this.ledMode = LED_MODES[index % LED_MODES.length];
    this.djPalette = PAL_COLOR[track.palette] ?? 9;
    this.djSprites = null;
    if (!this.calm) this.spawnConfetti(60);
  }

  ensureDJ() {
    if (this.djSprites) return;
    this.djSprites = [];
    this.djShadows = [];
    for (let p = 0; p < 6; p++) {
      const spr = makeBigShrimp(this.djPalette, p, 320);
      this.djSprites.push(spr);
      this.djShadows.push(makeShadow(spr));
    }
  }

  buildCrowd() {
    const { W, H } = this;
    const crowd = [];
    const rows = 15;
    let li = 0;
    for (let r = 0; r < rows; r++) {
      const rf = r / (rows - 1);
      const rowY = H * (0.64 + 0.4 * Math.pow(rf, 1.45));
      const baseH = H * (0.032 + 0.118 * Math.pow(rf, 1.9));
      const spacing = Math.max(13, baseH * 0.6);
      const count = clamp(Math.round(W / spacing), 6, 60);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count) * W + (Math.random() - 0.4) * spacing * 0.85;
        const inPit = rf > 0.52 && Math.abs(x / W - 0.5) < 0.135;
        if (inPit && Math.random() < 0.55) continue;
        const h = baseH * (0.86 + Math.random() * 0.28);
        crowd.push({
          x,
          y: rowY + (Math.random() - 0.5) * baseH * 0.5,
          h,
          depth: rf,
          color: (li * 5 + r * 3 + Math.floor(Math.random() * 4)) % 12,
          phase: Math.random(),
          glasses: Math.random() < 0.27,
          stick: Math.random() < 0.4,
          flip: Math.random() < 0.22,
          pit: inPit,
          jumper: !inPit && rf > 0.35 && Math.random() < 0.16,
          lean: (Math.random() - 0.5) * 0.2,
          alpha: 0.42 + rf * 0.58,
          offbeat: Math.random() < 0.3 ? 0.5 : 0,
          blink: Math.random() * 10,
          phone: rf > 0.28 && Math.random() < 0.035,
        });
        li++;
      }
    }
    crowd.sort((a, b) => a.y - b.y);
    this.crowd = crowd;

    this.barRect = {
      x: 0,
      y: H * 0.28,
      w: Math.min(W * 0.23, 340),
      h: H * 0.72,
    };
    this.djRect = {
      x: W * 0.5 - Math.min(W * 0.13, 200),
      y: H * 0.28,
      w: Math.min(W * 0.26, 400),
      h: H * 0.26,
    };
    if (!this.lasers.length) {
      this.lasers = Array.from({ length: 8 }, (_, i) => ({
        phase: Math.random() * TAU,
        speed: 0.22 + Math.random() * 0.3,
        spread: (i - 3.5) * 0.1,
        color: i % 2,
        w: 4 + Math.random() * 5,
      }));
    }
  }

  buildDust() {
    const { W, H } = this;
    this.dust = Array.from({ length: Math.round((W * H) / 16000) }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      z: 0.2 + Math.random() * 0.8,
      s: 0.5 + Math.random() * 1.8,
      sp: 2 + Math.random() * 9,
      ph: Math.random() * TAU,
    }));
  }

  spawnConfetti(n = 160) {
    const colors = SHRIMP_COLORS.map((c) => c.main);
    for (let i = 0; i < n; i++) {
      this.confetti.push({
        x: Math.random() * this.W,
        y: -20 - Math.random() * this.H * 0.4,
        vx: (Math.random() - 0.5) * 70,
        vy: 40 + Math.random() * 120,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 12,
        w: 3 + Math.random() * 6,
        h: 8 + Math.random() * 12,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
      });
    }
    if (this.confetti.length > 420) this.confetti.splice(0, this.confetti.length - 420);
  }

  hitTest(x, y) {
    const b = this.barRect;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return 'bar';
    const d = this.djRect;
    if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) return 'dj';
    return null;
  }

  update(dt, state) {
    this.time += dt;
    const sec = state.section.name;
    // External dropFlash jumps (drink click, section change) land between
    // frames; compare against the value left at the end of the previous one.
    const flashSpike = this.dropFlash - this._prevFlash > 0.25;

    // Calm kills confetti and the canvas white flash on the spot; the crowd,
    // LED wall and bar keep animating because they are not effects.
    if (this.calm) {
      this.dropFlash = 0;
      if (this.confetti.length) this.confetti.length = 0;
      this.stopPyro();
    }

    if (sec !== this.lastSection) {
      this.lastSection = sec;
      this.sectionAge = 0;
      if ((sec === 'drop' || sec === 'drop2') && !this.calm) {
        this.dropFlash = 1;
        this.spawnConfetti(240);
        this.triggerPyro();
      }
    }
    this.sectionAge += dt;

    // A dropFlash spike that did not come from the section change still
    // counts as a drop for the jets.
    if (flashSpike) this.triggerPyro();

    this.dropFlash = Math.max(0, this.dropFlash - dt * 1.6);
    this._prevFlash = this.dropFlash;
    this.updatePyro(dt);

    // confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt * 0.09;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 40 * dt;
      c.vx += Math.sin(this.time * 2 + c.rot) * 14 * dt;
      c.rot += c.vr * dt;
      if (c.life <= 0 || c.y > this.H + 40) this.confetti.splice(i, 1);
    }
    for (const d of this.dust) {
      d.y -= d.sp * dt * d.z;
      d.x += Math.sin(this.time * 0.4 + d.ph) * 6 * dt;
      if (d.y < -10) { d.y = this.H + 10; d.x = Math.random() * this.W; }
    }
    for (const s of this.surfers) {
      s.p += s.speed * dt;
      if (s.p > 1.1) s.p = -0.1;
      if (s.p < -0.1) s.p = 1.1;
    }
    this.heat = this.sectionHeat(sec) * this.energy;
  }

  sectionHeat(sec) {
    switch (sec) {
      case 'drop': return 1;
      case 'drop2': return 1.12;
      case 'build': return 0.68;
      case 'break': return 0.3;
      case 'outro': return 0.45;
      default: return 0.5;
    }
  }

  // =====================================================================
  // pyro / CO2 jets
  // =====================================================================

  triggerPyro() {
    if (this.calm || this.pyroCooldown > 0) return;
    this.pyroCooldown = 3.2;
    this.pyroBurst = 0.75;
  }

  stopPyro() {
    this.pyroBurst = 0;
    this.pyroCooldown = 0;
    for (const p of this.pyro) p.alive = false;
  }

  emitPyro(jet) {
    // Round-robin over the pool. If every slot is live, nothing is emitted:
    // the pool is a hard cap at PYRO_MAX, not a growing array.
    let slot = -1;
    for (let i = 0; i < this.pyro.length; i++) {
      const idx = (this.pyroCursor + i) % this.pyro.length;
      if (!this.pyro[idx].alive) { slot = idx; break; }
    }
    if (slot < 0) return;
    this.pyroCursor = (slot + 1) % this.pyro.length;

    const { W, H } = this;
    const p = this.pyro[slot];
    const co2 = jet.co2;
    p.alive = true;
    p.co2 = co2;
    p.x = W * jet.xf + (Math.random() - 0.5) * H * 0.012;
    p.y = H * 0.63 + (Math.random() - 0.5) * H * 0.006;
    p.vx = (Math.random() - 0.5) * W * 0.06;
    p.vy = -H * (0.42 + Math.random() * 0.55) * (co2 ? 0.55 : 1);
    // Fire decelerates and falls; CO2 is heavy and sinks back to the stage.
    p.grav = H * (co2 ? 0.06 : 0.55);
    p.life = 0.55 + Math.random() * 0.7;
    p.max = p.life;
    p.size = co2 ? 4 + Math.random() * 7 : 2 + Math.random() * 4;
    p.hot = Math.random();
  }

  updatePyro(dt) {
    this.pyroCooldown = Math.max(0, this.pyroCooldown - dt);
    if (this.pyroBurst > 0) {
      this.pyroBurst = Math.max(0, this.pyroBurst - dt);
      this.pyroEmit += dt * 210;
      const n = Math.floor(this.pyroEmit);
      this.pyroEmit -= n;
      for (let i = 0; i < n; i++) this.emitPyro(this.pyroJets[i % this.pyroJets.length]);
    }
    const drag = 1 - Math.min(0.6, 1.4 * dt);
    for (const p of this.pyro) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy += p.grav * dt;
      p.vx *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  drawPyro(g) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.pyro) {
      if (!p.alive) continue;
      const k = clamp(p.life / p.max, 0, 1);
      if (p.co2) {
        g.fillStyle = `rgba(150,205,255,${(0.30 * k).toFixed(3)})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size * (0.6 + k * 0.7), 0, TAU);
        g.fill();
      } else {
        // White-hot at birth, orange, then red as the spark cools; `hot` adds
        // per-particle variance so the column is not one flat colour.
        const f = clamp(1 - k + p.hot * 0.15, 0, 1);
        const gr = Math.round(238 - f * 170);
        const bl = Math.round(160 - f * 145);
        g.fillStyle = `rgba(255,${gr},${bl},${(0.55 * k).toFixed(3)})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size * (0.45 + k * 0.55), 0, TAU);
        g.fill();
      }
    }
    g.restore();
  }

  draw(state) {
    const g = this.g;
    const { W, H } = this;
    const pal = this.palette;
    const heat = this.heat ?? 0.7;
    const pulse = clamp(state.kickPulse, 0, 1.35);
    const t = this.time;

    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.save();

    const shake = pulse * heat * 3.2 * (this.calm ? 0.3 : 1);
    const driftX = Math.sin(t * 0.11) * W * 0.004;
    const driftY = Math.cos(t * 0.085) * H * 0.003;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    g.translate(W / 2 + sx + driftX, H / 2 + sy + driftY);
    g.scale(1.032 + pulse * heat * 0.005, 1.032 + pulse * heat * 0.005);
    g.translate(-W / 2, -H / 2);

    this.drawRoom(g, pal, t, state);
    this.drawDawn(g, t);
    this.drawLED(g, pal, state, pulse);
    this.drawLights(g, pal, state, pulse);
    this.drawDJ(g, pal, state, pulse, t);
    this.drawCrowd(g, pal, state, pulse, t, heat);
    this.drawBar(g, pal, state, pulse, t);
    this.drawSpeakers(g, pal, pulse, t);
    this.drawLasers(g, pal, state, pulse, t, heat);
    this.drawPyro(g);
    this.drawParticles(g, pal, pulse);
    this.drawForeground(g, pal, t, pulse);

    g.restore();

    this.drawGrade(g);

    // atmospheric grade on top of the scene
    const vig = g.createRadialGradient(W * 0.5, H * 0.46, H * 0.18, W * 0.5, H * 0.46, Math.max(W, H) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);

    if (this.dropFlash > 0 && !this.calm) {
      g.fillStyle = `rgba(255,255,255,${this.dropFlash * 0.18})`;
      g.fillRect(0, 0, W, H);
    }
  }

  // =====================================================================
  // time of day
  // =====================================================================

  /** Room-scoped light: cool night wash, then sunrise through the exit wall. */
  drawDawn(g, t) {
    const { W, H } = this;
    const phase = clamp(this.nightPhase ?? 0.12, 0, 1);
    const cool = 1 - smoothstep(0, 0.5, phase);
    const warm = smoothstep(0.3, 1, phase);

    if (cool > 0.01) {
      const grd = g.createLinearGradient(0, 0, 0, H * 0.8);
      grd.addColorStop(0, `rgba(18,32,66,${(0.10 * cool).toFixed(3)})`);
      grd.addColorStop(1, `rgba(4,8,20,${(0.04 * cool).toFixed(3)})`);
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H * 0.8);
    }

    if (warm < 0.01) return;

    // The exit sits on the right wall; dawn comes through it.
    const ex = W * 0.856;
    const ey = H * 0.32;
    const shimmer = 1 + Math.sin(t * 0.4) * 0.04;
    g.save();
    g.globalCompositeOperation = 'lighter';

    const glow = g.createRadialGradient(ex, ey, 6, ex, ey, W * 0.42);
    glow.addColorStop(0, `rgba(255,178,96,${(0.30 * warm * shimmer).toFixed(3)})`);
    glow.addColorStop(0.35, `rgba(255,132,58,${(0.12 * warm).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(W * 0.42, 0, W * 0.58, H * 0.8);

    const beam = g.createLinearGradient(ex, ey, ex - W * 0.24, H * 0.64);
    beam.addColorStop(0, `rgba(255,196,120,${(0.20 * warm * shimmer).toFixed(3)})`);
    beam.addColorStop(0.55, `rgba(255,138,62,${(0.07 * warm).toFixed(3)})`);
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(ex - 22, ey + 9);
    g.lineTo(ex + 20, ey + 9);
    g.lineTo(ex - W * 0.06, H * 0.66);
    g.lineTo(ex - W * 0.42, H * 0.66);
    g.closePath();
    g.fill();

    const pool = g.createRadialGradient(ex - W * 0.24, H * 0.62, 8, ex - W * 0.24, H * 0.62, W * 0.22);
    pool.addColorStop(0, `rgba(255,168,92,${(0.12 * warm).toFixed(3)})`);
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool;
    g.fillRect(ex - W * 0.5, H * 0.46, W * 0.52, H * 0.3);

    g.restore();
  }

  /** Screen-space grade: night is darker, dawn lifts the top-right corner. */
  drawGrade(g) {
    const { W, H } = this;
    const phase = clamp(this.nightPhase ?? 0.12, 0, 1);
    const night = 1 - smoothstep(0, 0.6, phase);
    const warm = smoothstep(0.35, 1, phase);

    if (night > 0.01) {
      g.fillStyle = `rgba(0,0,0,${(0.10 * night).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }
    if (warm > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const lift = g.createLinearGradient(W * 0.2, 0, W, H * 0.55);
      lift.addColorStop(0, `rgba(255,140,70,${(0.02 * warm).toFixed(3)})`);
      lift.addColorStop(1, `rgba(255,198,130,${(0.07 * warm).toFixed(3)})`);
      g.fillStyle = lift;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
  }

  // =====================================================================
  // room
  // =====================================================================

  drawRoom(g, pal, t, state) {
    const { W, H } = this;
    const grad = g.createLinearGradient(0, 0, 0, H * 0.7);
    grad.addColorStop(0, pal.bg1);
    grad.addColorStop(0.55, pal.wall);
    grad.addColorStop(1, pal.bg2);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // giant industrial arch
    const ax = W * 0.04;
    const aw = W * 0.92;
    const ay = H * 0.36;
    const ah = H * 0.34;
    g.beginPath();
    g.moveTo(ax, ay + ah);
    g.lineTo(ax, ay + ah * 0.34);
    g.quadraticCurveTo(ax + aw * 0.18, ay - ah * 0.16, W / 2, ay - ah * 0.16);
    g.quadraticCurveTo(ax + aw * 0.82, ay - ah * 0.16, ax + aw, ay + ah * 0.34);
    g.lineTo(ax + aw, ay + ah);
    g.closePath();
    const wallGrad = g.createLinearGradient(0, ay - ah * 0.2, 0, ay + ah);
    wallGrad.addColorStop(0, 'rgba(255,255,255,0.035)');
    wallGrad.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = wallGrad;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    g.lineWidth = 2;
    g.stroke();

    // girders
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = 'rgba(0,0,0,0.65)';
    for (let i = 1; i < 12; i++) {
      const x = (W / 12) * i;
      g.lineWidth = i % 3 === 0 ? 14 : 5;
      g.beginPath();
      g.moveTo(x, H * 0.05);
      g.lineTo(x - 10, H * 0.5);
      g.stroke();
    }
    g.globalAlpha = 0.28;
    g.strokeStyle = pal.rim;
    for (let i = 1; i < 12; i++) {
      const x = (W / 12) * i;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 4, H * 0.09);
      g.lineTo(x - 12, H * 0.49);
      g.stroke();
    }
    g.restore();

    // pipes along the ceiling
    for (let i = 0; i < 3; i++) {
      const y = H * (0.03 + i * 0.017);
      g.strokeStyle = i === 1 ? 'rgba(255,255,255,0.075)' : 'rgba(0,0,0,0.55)';
      g.lineWidth = 6 - i;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y + 6);
      g.stroke();
    }

    // exit sign
    g.save();
    g.globalAlpha = 0.5 + Math.sin(t * 2) * 0.08;
    g.fillStyle = '#041b0d';
    rr(g, W * 0.825, H * 0.3, 62, 22, 3);
    g.fill();
    g.strokeStyle = 'rgba(80,255,140,0.5)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = 'rgba(120,255,170,0.85)';
    g.font = '700 11px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.fillText('ВЫХОД', W * 0.825 + 31, H * 0.3 + 15);
    g.restore();

    // truss
    const trussY = H * 0.085;
    g.strokeStyle = 'rgba(24,20,30,0.95)';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(W * 0.06, trussY);
    g.lineTo(W * 0.94, trussY);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W * 0.06, trussY - 2);
    g.lineTo(W * 0.94, trussY - 2);
    g.stroke();
    for (let i = 0; i < 22; i++) {
      const x = W * (0.06 + (i / 21) * 0.88);
      g.strokeStyle = 'rgba(10,8,14,0.9)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x, trussY - 7);
      g.lineTo(x + 16, trussY + 7);
      g.stroke();
    }

    // moving-head cans on the truss
    for (let i = 0; i < 8; i++) {
      const x = W * (0.1 + i * 0.114);
      g.fillStyle = '#0a080f';
      rr(g, x - 9, trussY + 4, 18, 16, 3);
      g.fill();
      g.fillStyle = i % 2 ? pal.laser : pal.laser2;
      g.globalAlpha = 0.55 + clamp(state.kickPulse, 0, 1) * 0.4;
      g.beginPath();
      g.arc(x, trussY + 20, 3.2, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }

    // floor glow
    const floorY = H * 0.5;
    const fl = g.createLinearGradient(0, floorY, 0, H);
    fl.addColorStop(0, pal.floor);
    fl.addColorStop(0.6, pal.bg2);
    fl.addColorStop(1, '#020104');
    g.fillStyle = fl;
    g.fillRect(0, floorY, W, H - floorY);

    const pool = g.createRadialGradient(W * 0.5, H * 0.52, 20, W * 0.5, H * 0.52, W * 0.45);
    pool.addColorStop(0, this.rgba(pal.rim, 0.16));
    pool.addColorStop(0.5, this.rgba(pal.ledB, 0.06));
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool;
    g.fillRect(0, floorY, W, H - floorY);

    // cables
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(W * (0.1 + i * 0.25), 0);
      g.bezierCurveTo(W * (0.15 + i * 0.24), H * 0.12, W * (0.05 + i * 0.28), H * 0.2, W * (0.11 + i * 0.23), H * 0.3);
      g.stroke();
    }
  }

  rgba(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // =====================================================================
  // LED wall
  // =====================================================================

  drawLED(g, pal, state, pulse) {
    const { W, H } = this;
    const lw = Math.min(W * 0.64, H * 1.1);
    const lh = lw * 0.34;
    const lx = (W - lw) / 2;
    const ly = H * 0.15;
    const led = this.led;
    const lg = this.ledCtx;
    const w = led.width;
    const h = led.height;
    const t = state.stepFloat;
    const mode = this.ledMode;
    const sec = state.section.name;

    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalAlpha = 1;
    lg.fillStyle = '#050208';
    lg.fillRect(0, 0, w, h);

    const dim = sec === 'break' ? 0.62 : sec === 'intro' ? 0.7 : 1;

    if (mode === 'rings') {
      lg.fillStyle = this.rgba(pal.ledA, 0.1);
      lg.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const p = ((t * 0.045 + i * 0.13) % 1);
        const r = p * w * 0.62;
        lg.strokeStyle = this.rgba(i % 2 ? pal.ledB : pal.ledA, (1 - p) * 0.9 * dim);
        lg.lineWidth = 3 + (1 - p) * 8;
        lg.beginPath();
        lg.arc(w / 2, h / 2, r, 0, TAU);
        lg.stroke();
      }
      lg.fillStyle = this.rgba(pal.ledC, 0.9 * dim);
      lg.beginPath();
      lg.arc(w / 2, h / 2, 10 + pulse * 12, 0, TAU);
      lg.fill();
    } else if (mode === 'bars') {
      const bars = 22;
      const bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const v = 0.18 + Math.abs(Math.sin(t * 0.19 + i * 0.6)) * 0.5 + pulse * 0.3;
        const bh = v * h * 0.82;
        const hue = i / bars;
        lg.fillStyle = this.rgba(hue > 0.5 ? pal.ledA : pal.ledB, 0.85 * dim);
        lg.fillRect(i * bw + 1, h - bh, bw - 2, bh);
        lg.fillStyle = this.rgba(pal.ledC, 0.5 * dim);
        lg.fillRect(i * bw + 1, h - bh, bw - 2, 2);
      }
      lg.fillStyle = this.rgba(pal.ledC, 0.15);
      lg.fillRect(0, h * 0.2, w, 1);
    } else if (mode === 'eye') {
      const blink = Math.sin(t * 0.045) > 0.965 ? 0.08 : 1;
      lg.save();
      lg.translate(w / 2, h / 2);
      lg.fillStyle = this.rgba(pal.ledA, 0.09);
      lg.fillRect(-w / 2, -h / 2, w, h);
      lg.beginPath();
      lg.ellipse(0, 0, w * 0.33, h * 0.4 * blink, 0, 0, TAU);
      lg.fillStyle = this.rgba(pal.ledC, 0.9 * dim);
      lg.fill();
      lg.beginPath();
      lg.arc(Math.sin(t * 0.03) * w * 0.07, 0, h * 0.2 * blink, 0, TAU);
      lg.fillStyle = this.rgba(pal.ledB, 1);
      lg.fill();
      lg.beginPath();
      lg.arc(Math.sin(t * 0.03) * w * 0.07, 0, h * 0.095 * blink, 0, TAU);
      lg.fillStyle = '#07030c';
      lg.fill();
      lg.beginPath();
      lg.ellipse(-w * 0.05, -h * 0.07, 12, 8, -0.5, 0, TAU);
      lg.fillStyle = 'rgba(255,255,255,0.5)';
      lg.fill();
      lg.restore();
      lg.strokeStyle = this.rgba(pal.ledA, 0.5);
      lg.lineWidth = 2;
      lg.beginPath();
      lg.ellipse(w / 2, h / 2, w * 0.36, h * 0.44, 0, 0, TAU);
      lg.stroke();
    } else if (mode === 'mascot') {
      const mPose = Math.floor(t * 0.4) % 6;
      const spr = this.sprites.bodies[this.djPalette][mPose];
      lg.fillStyle = this.rgba(pal.ledA, 0.08);
      lg.fillRect(0, 0, w, h);
      const size = h * 0.95;
      const bob = Math.sin(t * 0.22) * h * 0.03;
      lg.save();
      lg.globalAlpha = 0.9 * dim;
      lg.drawImage(spr, w / 2 - size / 2, h - size + bob, size, size);
      this.drawAccessories(lg, w / 2 - size / 2, h - size + bob, size, size, mPose, true, false, this.djPalette);
      lg.restore();
      lg.fillStyle = this.rgba(pal.ledA, 0.35);
      for (let i = 0; i < 6; i++) {
        const bx = ((t * 0.7 + i * 37) % w);
        lg.fillRect(bx, h - 6, 10, 3);
      }
    } else if (mode === 'spiral') {
      const cx = w / 2;
      const cy = h / 2;
      lg.save();
      lg.translate(cx, cy);
      lg.rotate(t * 0.04);
      for (let i = 0; i < 160; i++) {
        const a = i * 0.21;
        const r = i * 1.05;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.55;
        lg.fillStyle = this.rgba(i % 2 ? pal.ledA : pal.ledB, (0.7 - i / 260) * dim);
        lg.fillRect(x, y, 3, 3);
      }
      lg.restore();
      lg.strokeStyle = this.rgba(pal.ledC, 0.35);
      lg.lineWidth = 1;
      lg.beginPath();
      lg.arc(w / 2, h / 2, h * 0.44 * (0.8 + pulse * 0.2), 0, TAU);
      lg.stroke();
    } else if (mode === 'grid') {
      lg.fillStyle = this.rgba(pal.ledA, 0.08);
      lg.fillRect(0, 0, w, h);
      lg.strokeStyle = this.rgba(pal.ledB, 0.55 * dim);
      lg.lineWidth = 1.5;
      const hy = h * 0.32;
      for (let i = 0; i < 9; i++) {
        const f = (i / 8) ** 2;
        const y = hy + f * h * 0.7;
        lg.beginPath();
        lg.moveTo(0, y);
        lg.lineTo(w, y);
        lg.stroke();
      }
      const off = (t * 0.035) % 1;
      for (let i = -8; i <= 8; i++) {
        const x0 = w / 2 + i * w * 0.055;
        lg.beginPath();
        lg.moveTo(w / 2 + i * w * 0.16, h);
        lg.lineTo(w / 2 + i * w * 0.045, hy);
        lg.stroke();
      }
      lg.fillStyle = this.rgba(pal.ledC, 0.7);
      lg.fillRect(0, hy + off * h * 0.5, w, 2);
    } else if (mode === 'text') {
      lg.fillStyle = this.rgba(pal.ledA, 0.12);
      lg.fillRect(0, 0, w, h);
      lg.textAlign = 'center';
      lg.font = '900 26px Unbounded, sans-serif';
      lg.fillStyle = this.rgba(pal.ledC, 0.95 * dim);
      lg.fillText('TOTENGARNELE', w / 2, h * 0.46);
      lg.font = '700 12px "JetBrains Mono", monospace';
      lg.fillStyle = this.rgba(pal.ledB, 0.9);
      lg.fillText('КРЕВЕТОЧНЫЙ РЕЙВ · 18+', w / 2, h * 0.62);
      lg.font = '700 9px "JetBrains Mono", monospace';
      lg.fillStyle = this.rgba(pal.ledA, 0.7);
      lg.fillText('СЕГОДНЯ · ВСЮ НОЧЬ · БЕЗ ОСТАНОВКИ', w / 2, h * 0.76);
      if (pulse > 0.55) {
        lg.fillStyle = 'rgba(255,255,255,0.08)';
        lg.fillRect(0, Math.random() * h, w, 3);
      }
      lg.fillStyle = this.rgba(pal.ledA, 0.25 + pulse * 0.2);
      const lineW = w * 0.7;
      lg.fillRect((w - lineW) / 2, h * 0.52, lineW, 2);
    } else {
      const cell = 14;
      for (let yy = 0; yy < h; yy += cell) {
        for (let xx = 0; xx < w; xx += cell) {
          const v = Math.sin((xx + t * 4) * 0.05) + Math.cos((yy + t * 3) * 0.06);
          lg.fillStyle = v > 0 ? this.rgba(pal.ledA, 0.55 * dim) : this.rgba(pal.ledB, 0.45 * dim);
          lg.fillRect(xx, yy, cell - 3, cell - 3);
        }
      }
    }

    // scan beams on the panel
    lg.fillStyle = 'rgba(255,255,255,0.045)';
    const scanY = (state.stepFloat * 3) % h;
    lg.fillRect(0, scanY, w, 8);

    // draw panel
    g.save();
    g.shadowColor = this.rgba(pal.ledA, 0.75);
    g.shadowBlur = 30;
    g.fillStyle = '#050208';
    rr(g, lx - 8, ly - 8, lw + 16, lh + 16, 6);
    g.fill();
    g.shadowBlur = 0;
    g.imageSmoothingEnabled = false;
    g.drawImage(led, lx, ly, lw, lh);
    g.imageSmoothingEnabled = true;
    g.fillStyle = 'rgba(4,1,8,0.16)';
    g.fillRect(lx, ly, lw, lh);
    // LED pitch grid
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= lw; x += lw / 34) {
      g.moveTo(lx + x, ly);
      g.lineTo(lx + x, ly + lh);
    }
    for (let y = 0; y <= lh; y += lh / 19) {
      g.moveTo(lx, ly + y);
      g.lineTo(lx + lw, ly + y);
    }
    g.stroke();
    g.strokeStyle = this.rgba(pal.ledA, 0.5);
    g.lineWidth = 2;
    rr(g, lx - 8, ly - 8, lw + 16, lh + 16, 6);
    g.stroke();
    g.restore();

    // spill light from the screen into the room
    const spill = g.createRadialGradient(W / 2, ly + lh, 10, W / 2, ly + lh, lw * 0.7);
    spill.addColorStop(0, this.rgba(pal.ledA, 0.13 + pulse * 0.06));
    spill.addColorStop(0.5, this.rgba(pal.ledB, 0.05));
    spill.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spill;
    g.fillRect(lx - lw * 0.3, ly, lw * 1.6, lh * 2.2);
  }

  drawLights(g, pal, state, pulse) {
    const { W, H } = this;
    const t = this.time;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // soft haze spots from the truss
    for (let i = 0; i < 5; i++) {
      const x = W * (0.18 + i * 0.16) + Math.sin(t * 0.25 + i) * 40;
      const grd = g.createRadialGradient(x, H * 0.11, 2, x, H * 0.11, H * 0.5);
      grd.addColorStop(0, this.rgba(i % 2 ? pal.ledA : pal.ledB, 0.09 + pulse * 0.05));
      grd.addColorStop(0.45, this.rgba(i % 2 ? pal.ledA : pal.ledB, 0.03));
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(x - 6, H * 0.1);
      g.lineTo(x - H * 0.22, H * 0.88);
      g.lineTo(x + H * 0.22, H * 0.88);
      g.lineTo(x + 6, H * 0.1);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  // =====================================================================
  // bar
  // =====================================================================

  drawBar(g, pal, state, pulse, t) {
    const { W, H } = this;
    const bw = Math.min(W * 0.235, 350);
    const y0 = H * 0.3;
    const bh = H * 0.7;
    const counterY = y0 + bh * 0.6;
    const cx = bw * 0.56;

    g.save();

    // dark alcove the bar lives in
    const bg = g.createLinearGradient(0, y0, bw, H);
    bg.addColorStop(0, 'rgba(14,7,22,0.96)');
    bg.addColorStop(0.55, 'rgba(7,3,12,0.97)');
    bg.addColorStop(1, 'rgba(3,1,6,1)');
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(0, y0);
    g.lineTo(bw, y0 + 8);
    g.lineTo(bw, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    g.strokeStyle = this.rgba(pal.ledA, this.hoverBar ? 0.55 : 0.24);
    g.lineWidth = 1.5;
    g.stroke();

    // warm spill from the shelves
    const warm = g.createRadialGradient(bw * 0.5, y0 + bh * 0.3, 10, bw * 0.5, y0 + bh * 0.3, bw * 0.85);
    warm.addColorStop(0, this.rgba(pal.ledA, 0.14));
    warm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = warm;
    g.fillRect(0, y0, bw, bh * 0.6);

    // neon tube down the right edge
    g.save();
    g.shadowColor = pal.ledA;
    g.shadowBlur = 16;
    g.fillStyle = this.rgba(pal.ledA, 0.8);
    g.fillRect(bw - 11, y0 + 18, 2, counterY - y0 - 40);
    g.restore();

    // backlit shelves
    const shelfTop = y0 + bh * 0.16;
    const shelfH = bh * 0.28;
    g.fillStyle = this.rgba(pal.ledA, 0.1 + pulse * 0.03);
    g.fillRect(8, shelfTop, bw - 16, shelfH);
    g.strokeStyle = this.rgba(pal.ledA, 0.16);
    g.lineWidth = 1;
    g.strokeRect(8.5, shelfTop + 0.5, bw - 17, shelfH - 1);
    for (let row = 0; row < 2; row++) {
      const base = shelfTop + shelfH * (0.42 + row * 0.42);
      g.fillStyle = 'rgba(0,0,0,0.7)';
      g.fillRect(10, base + 2, bw - 20, 3);
      for (let i = 0; i < 9; i++) {
        const bx = 18 + i * ((bw - 34) / 8.4);
        const bh2 = 22 + ((i * 7 + row * 5) % 13);
        const bw2 = 6 + (i % 3);
        const col = SHRIMP_COLORS[(i * 5 + row * 3) % 12].main;
        g.fillStyle = this.rgba(col, 0.7);
        g.beginPath();
        g.roundRect(bx, base - bh2, bw2, bh2, 2);
        g.fill();
        g.fillStyle = this.rgba(col, 0.9);
        g.fillRect(bx + 1, base - bh2 + 6, bw2 - 2, bh2 - 10);
        g.fillStyle = 'rgba(255,255,255,0.4)';
        g.fillRect(bx + 0.8, base - bh2 + 5, 1.3, bh2 * 0.55);
        g.fillStyle = 'rgba(10,6,14,0.92)';
        g.fillRect(bx + bw2 * 0.28, base - bh2 - 7, bw2 * 0.44, 8);
        g.fillStyle = this.rgba(pal.ledC, 0.6);
        g.fillRect(bx + bw2 * 0.28, base - bh2 - 8, bw2 * 0.44, 2);
      }
    }
    const shelfGlow = g.createLinearGradient(0, shelfTop, 0, shelfTop + shelfH);
    shelfGlow.addColorStop(0, this.rgba(pal.ledA, 0.16));
    shelfGlow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shelfGlow;
    g.fillRect(8, shelfTop, bw - 16, shelfH);
    // LED strip under the shelves
    g.fillStyle = this.rgba(pal.ledA, 0.7 + pulse * 0.25);
    g.fillRect(10, shelfTop + shelfH - 2, bw - 20, 2);

    // neon sign
    g.save();
    g.textAlign = 'center';
    g.font = '900 28px Unbounded, sans-serif';
    g.shadowColor = pal.ledA;
    g.shadowBlur = 22;
    g.fillStyle = 'rgba(255,240,248,0.96)';
    g.fillText('БАР', bw * 0.5, y0 + bh * 0.095);
    g.shadowBlur = 0;
    g.font = '700 8px "JetBrains Mono", monospace';
    g.fillStyle = this.rgba(pal.ledB, 0.85);
    g.fillText('ТОКСИЧНЫЙ ПРИЛИВ', bw * 0.5, y0 + bh * 0.095 + 15);
    g.restore();

    // bartender: upper body behind the counter, shaking something illegal
    const bPose = Math.floor(state.stepFloat * 0.35) % 6;
    const bColor = (this.djPalette + 5) % 12;
    const spr = this.sprites.bodies[bColor][bPose];
    const sh = bh * 0.17;
    const shake = Math.sin(t * 8.5) * 0.09;
    g.save();
    g.translate(cx, counterY - 8);
    g.rotate(shake);
    g.globalAlpha = 0.94;
    g.drawImage(spr, -sh / 2, -sh * 0.96, sh, sh);
    this.drawAccessories(g, -sh / 2, -sh * 0.96, sh, sh, bPose, true, false, bColor);
    g.restore();

    // shaker in the air
    g.save();
    g.translate(cx + sh * 0.3, counterY - sh * 0.52);
    g.rotate(shake * 2);
    g.fillStyle = 'rgba(170,180,205,0.5)';
    rr(g, -3.5, -9, 7, 16, 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(-2.5, -7, 1.3, 11);
    g.restore();

    // counter top
    g.fillStyle = '#0c0714';
    g.beginPath();
    g.moveTo(0, counterY);
    g.lineTo(bw, counterY - 10);
    g.lineTo(bw, counterY + 18);
    g.lineTo(0, counterY + 26);
    g.closePath();
    g.fill();
    g.strokeStyle = this.rgba(pal.ledA, 0.35 + pulse * 0.2);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, counterY + 1);
    g.lineTo(bw, counterY - 9);
    g.stroke();
    // front face
    const front = g.createLinearGradient(0, counterY + 20, 0, H);
    front.addColorStop(0, '#100a1a');
    front.addColorStop(1, '#030106');
    g.fillStyle = front;
    g.beginPath();
    g.moveTo(0, counterY + 26);
    g.lineTo(bw, counterY + 18);
    g.lineTo(bw, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    // rivets / panels
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    g.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const x = (bw / 5) * i;
      g.beginPath();
      g.moveTo(x, counterY + 30);
      g.lineTo(x, H);
      g.stroke();
    }
    g.fillStyle = this.rgba(pal.ledA, 0.5 + pulse * 0.3);
    g.fillRect(12, counterY + 34, bw - 24, 2);

    // flyer taped to the front of the bar
    const px = 18;
    const py = counterY + 52;
    const pw = bw - 36;
    const ph = Math.max(70, Math.min(140, H - py - 60));
    g.fillStyle = 'rgba(255,255,255,0.028)';
    g.strokeStyle = this.rgba(pal.ledA, 0.22);
    g.lineWidth = 1;
    rr(g, px, py, pw, ph, 2);
    g.fill();
    g.stroke();
    const flyer = this.sprites.bodies[(this.djPalette + 3) % 12][0];
    g.globalAlpha = 0.16;
    g.drawImage(flyer, px + pw / 2 - ph * 0.32, py + 6, ph * 0.64, ph * 0.64);
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.font = '900 12px Unbounded, sans-serif';
    g.fillStyle = this.rgba(pal.ledC, 0.55);
    g.fillText('TOTENGARNELE', px + pw / 2, py + ph - 26);
    g.font = '700 6px "JetBrains Mono", monospace';
    g.fillStyle = this.rgba(pal.ledB, 0.7);
    g.fillText('ЖИВЫЕ КРЕВЕТКИ · КАЖДУЮ НОЧЬ', px + pw / 2, py + ph - 13);

    g.font = '700 7px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.fillStyle = this.rgba(pal.ledC, 0.35);
    g.fillText('КРЕВЕТКА · ЛЁД · СТРАХ', bw * 0.5, H - 14);

    // glasses on the counter
    for (let i = 0; i < 4; i++) {
      const gx = 18 + i * ((bw - 36) / 4);
      const gy = counterY - 6 - i;
      g.fillStyle = 'rgba(190,240,255,0.14)';
      rr(g, gx, gy - 12, 7, 12, 2);
      g.fill();
      g.fillStyle = this.rgba(SHRIMP_COLORS[(i * 4) % 12].main, 0.7);
      g.fillRect(gx + 1, gy - 7, 5, 6);
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.lineWidth = 0.8;
      g.strokeRect(gx + 0.5, gy - 11.5, 6, 11);
    }

    // hover affordance
    if (this.hoverBar) {
      g.strokeStyle = this.rgba(pal.ledC, 0.6);
      g.lineWidth = 2;
      g.strokeRect(3, y0 + 3, bw - 6, H - y0 - 6);
      g.font = '700 9px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillStyle = this.rgba(pal.ledC, 0.9);
      g.fillText('[ ОТКРЫТЬ МЕНЮ · B ]', bw * 0.5, counterY + 72);
    }
    g.restore();
  }

  // =====================================================================
  // DJ
  // =====================================================================

  drawDJ(g, pal, state, pulse, t) {
    const { W, H } = this;
    this.ensureDJ();
    const cx = W * 0.5;
    const deskY = H * 0.545;
    const bw = Math.min(W * 0.3, H * 0.54);
    const scale = bw * 0.54;
    const heat = this.heat ?? 0.8;

    g.save();

    // stage riser
    g.fillStyle = '#070410';
    g.beginPath();
    g.moveTo(cx - bw * 0.72, deskY + H * 0.01);
    g.lineTo(cx + bw * 0.72, deskY + H * 0.01);
    g.lineTo(cx + bw * 0.64, H * 0.66);
    g.lineTo(cx - bw * 0.64, H * 0.66);
    g.closePath();
    g.fill();
    g.strokeStyle = this.rgba(pal.ledA, 0.2);
    g.lineWidth = 1.5;
    g.stroke();

    // spot from the rig
    const spot = g.createLinearGradient(cx, H * 0.08, cx, deskY + H * 0.02);
    spot.addColorStop(0, this.rgba(pal.ledA, 0.16 + pulse * 0.05));
    spot.addColorStop(0.7, this.rgba(pal.ledA, 0.05));
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spot;
    g.beginPath();
    g.moveTo(cx - W * 0.02, H * 0.08);
    g.lineTo(cx + W * 0.02, H * 0.08);
    g.lineTo(cx + bw * 0.7, deskY + H * 0.03);
    g.lineTo(cx - bw * 0.7, deskY + H * 0.03);
    g.closePath();
    g.fill();

    // the shrimp behind the decks
    const pose = Math.floor(state.stepFloat * 0.5) % 6;
    const bob = -Math.abs(Math.sin(state.beat * Math.PI)) * 7 * heat;
    const spr = this.djSprites[pose];
    g.save();
    g.translate(cx, deskY + H * 0.015 + bob);
    g.rotate(Math.sin(state.beat * Math.PI * 0.5) * 0.025);
    g.globalAlpha = 0.55;
    g.drawImage(this.djShadows[pose], -scale / 2 + 7, -scale * 0.98 + 6, scale, scale);
    g.globalAlpha = 0.98;
    g.drawImage(spr, -scale / 2, -scale * 0.98, scale, scale);
    this.drawAccessories(g, -scale / 2, -scale * 0.98, scale, scale, pose, true, true, this.djPalette);
    // headphones
    const hy = -scale * 0.72;
    g.strokeStyle = '#0c0912';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(0, hy, scale * 0.24, Math.PI * 1.04, Math.PI * 1.96);
    g.stroke();
    g.strokeStyle = pal.rim;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, hy, scale * 0.24, Math.PI * 1.06, Math.PI * 1.94);
    g.stroke();
    for (const side of [-1, 1]) {
      g.fillStyle = '#0c0912';
      g.beginPath();
      g.ellipse(side * scale * 0.24, hy + scale * 0.03, scale * 0.048, scale * 0.068, side * 0.2, 0, TAU);
      g.fill();
      g.fillStyle = this.rgba(pal.ledA, 0.9);
      g.beginPath();
      g.arc(side * scale * 0.24, hy + scale * 0.03, 2.4, 0, TAU);
      g.fill();
    }
    g.restore();

    // booth desk
    const deskH = H * 0.075;
    g.fillStyle = '#0a0712';
    rr(g, cx - bw / 2, deskY, bw, deskH, 6);
    g.fill();
    g.strokeStyle = this.rgba(pal.ledA, 0.3);
    g.lineWidth = 1.5;
    g.stroke();
    const front = g.createLinearGradient(0, deskY, 0, deskY + deskH);
    front.addColorStop(0, 'rgba(255,255,255,0.04)');
    front.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = front;
    g.fillRect(cx - bw / 2 + 2, deskY + 2, bw - 4, deskH - 4);
    g.fillStyle = this.rgba(pal.ledA, 0.6 + pulse * 0.3);
    g.fillRect(cx - bw / 2 + 8, deskY + deskH - 6, bw - 16, 2.5);

    // logo plate
    g.textAlign = 'center';
    g.font = '900 10px Unbounded, sans-serif';
    g.fillStyle = this.rgba(pal.ledC, 0.48);
    g.fillText('TOTENGARNELE', cx, deskY + deskH * 0.46);
    g.font = '700 6px "JetBrains Mono", monospace';
    g.fillStyle = this.rgba(pal.ledA, 0.65);
    g.fillText('LIVE · SHRIMP UNIT', cx, deskY + deskH * 0.7);

    // decks + mixer
    for (const side of [-1, 1]) {
      const dx = cx + side * bw * 0.31;
      const dy = deskY - H * 0.008;
      const dw = bw * 0.19;
      const dh = H * 0.058;
      g.fillStyle = '#14101f';
      rr(g, dx - dw / 2, dy - dh, dw, dh, 4);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.09)';
      g.lineWidth = 1;
      g.stroke();
      const px = dx - dw * 0.17;
      const py = dy - dh * 0.5;
      const pr = dh * 0.3;
      g.fillStyle = '#050309';
      g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
      g.strokeStyle = this.rgba(side < 0 ? pal.ledA : pal.ledB, 0.85);
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(px, py, pr, 0, TAU); g.stroke();
      const ang = state.stepFloat * (side < 0 ? 1.2 : -1.5);
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(ang) * pr * 0.75, py + Math.sin(ang) * pr * 0.75);
      g.stroke();
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i === Math.floor(state.stepFloat) % 3
          ? this.rgba(pal.ledA, 0.95)
          : 'rgba(255,255,255,0.1)';
        g.fillRect(dx + dw * 0.08, dy - dh * 0.82 + i * dh * 0.22, dw * 0.16, dh * 0.1);
      }
    }

    const mw = bw * 0.16;
    g.fillStyle = '#100c1a';
    rr(g, cx - mw / 2, deskY - H * 0.045, mw, H * 0.04, 3);
    g.fill();
    for (let i = 0; i < 3; i++) {
      const fx = cx - mw / 2 + mw * (0.25 + i * 0.25);
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(fx, deskY - H * 0.041);
      g.lineTo(fx, deskY - H * 0.011);
      g.stroke();
      g.fillStyle = this.rgba(pal.ledB, 0.75);
      g.fillRect(fx - 1.8, deskY - H * 0.041 + (state.stepFloat * 5 + i * 7) % (H * 0.024), 3.6, 2);
    }

    g.restore();

    // purple wash under the stage
    const dg = g.createRadialGradient(cx, deskY + deskH, 10, cx, deskY + deskH, bw * 0.6);
    dg.addColorStop(0, this.rgba(pal.ledA, 0.16 + pulse * 0.1));
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = dg;
    g.fillRect(cx - bw * 0.75, deskY - H * 0.08, bw * 1.5, H * 0.24);
    void t;
  }

  // =====================================================================
  // crowd
  // =====================================================================

  /** Place the high-res glasses / glowstick overlays on a body's anchors. */
  drawAccessories(g, x0, y0, w, h, pose, glasses, stick, colorIdx) {
    const bank = this.sprites;
    const a = bank.anchors[pose];
    const kx = w / bank.base;
    const ky = h / bank.base;
    if (glasses && this.sprites.glasses) {
      const head = a.head;
      g.save();
      g.translate(x0 + head.x * kx, y0 + head.y * ky);
      g.rotate(head.rot);
      g.drawImage(bank.glasses, -32 * kx, -16 * ky, 64 * kx, 32 * ky);
      g.restore();
    }
    if (stick && a.stick && bank.sticks) {
      const sa = a.stick;
      g.save();
      g.translate(x0 + sa.x * kx, y0 + sa.y * ky);
      g.rotate(sa.rot);
      g.drawImage(bank.sticks[colorIdx], -20 * kx, -40 * ky, 40 * kx, 80 * ky);
      g.restore();
    }
  }

  drawCrowd(g, pal, state, pulse, t, heat) {
    const { W, H } = this;
    const beat = state.beat;
    const playing = state.playing;
    const sec = state.section.name;
    const hype = sec === 'break' ? 0.35 : sec === 'intro' ? 0.55 : sec === 'outro' ? 0.5 : 1;
    const poseRate = sec === 'break' ? 0.22 : 0.52;
    let lastDepth = -1;

    g.save();
    for (let i = 0; i < this.crowd.length; i++) {
      const s = this.crowd[i];
      if (lastDepth >= 0 && s.depth > 0.55 && lastDepth <= 0.55) {
        // fog band between the back and the front of the crowd
        const fy = H * 0.64;
        const fog = g.createLinearGradient(0, fy - H * 0.06, 0, fy + H * 0.12);
        fog.addColorStop(0, 'rgba(0,0,0,0)');
        fog.addColorStop(0.5, this.rgba(pal.fog, 0.38));
        fog.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = fog;
        g.fillRect(0, fy - H * 0.06, W, H * 0.18);
      }
      lastDepth = s.depth;

      const poseSpeed = s.offbeat ? 0.5 : 1;
      let pose = Math.floor(beat * poseRate * poseSpeed + s.phase * 6) % 6;
      if (pose < 0) pose += 6;
      if (sec === 'break' && pose > 3) pose = (pose + 2) % 6;
      const spr = this.sprites.bodies[s.color][pose];
      if (!spr) continue;

      const bounce = Math.abs(Math.sin((beat + s.phase * 0.5) * Math.PI));
      const amp = s.h * (s.pit ? 0.16 : s.jumper ? 0.2 : 0.06) * (0.4 + hype * 0.9);
      let y = s.y - bounce * amp;
      let x = s.x + Math.sin(beat * Math.PI + s.phase * TAU) * s.h * 0.045 * hype * (s.pit ? 3 : 1);
      let rot = Math.sin(beat * TAU + s.phase * TAU) * 0.06 * hype + s.lean;
      let alpha = s.alpha;

      if (s.jumper && sec !== 'break' && Math.sin((beat + s.phase) * Math.PI) > 0.92) {
        y -= s.h * 0.16;
        rot += 0.12;
      }
      if (s.pit) {
        rot += Math.sin(t * 4 + s.phase * 9) * 0.16;
        x += Math.cos(t * 3.4 + s.phase * 7) * s.h * 0.1;
      }
      if (!playing) { y = s.y; rot = s.lean; }

      const w = s.h * 0.78;
      g.save();
      g.globalAlpha = alpha;
      g.translate(x, y);
      g.rotate(rot);
      g.scale(s.flip ? -1 : 1, 1);
      g.drawImage(spr, -w / 2, -s.h, w, s.h);
      this.drawAccessories(g, -w / 2, -s.h, w, s.h, pose, s.glasses, s.stick, s.color);
      g.restore();

      if (s.phone) {
        const px = x + s.h * (s.flip ? -0.2 : 0.2);
        const py = y - s.h * 0.92;
        g.fillStyle = 'rgba(210,235,255,0.85)';
        g.fillRect(px, py, 2.5, 5);
        g.fillStyle = 'rgba(150,205,255,0.1)';
        g.beginPath();
        g.arc(px + 1, py + 2, s.h * 0.1, 0, TAU);
        g.fill();
      }
    }
    g.restore();

    // crowd haze + light response
    const haze = g.createLinearGradient(0, H * 0.6, 0, H * 1.02);
    haze.addColorStop(0, this.rgba(pal.fog, 0.18));
    haze.addColorStop(0.5, this.rgba(pal.fog, 0.05));
    haze.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = haze;
    g.fillRect(0, H * 0.6, W, H * 0.45);
    void pulse;

    // crowd surfers during the drops
    if (heat > 0.85) {
      for (const sf of this.surfers) {
        const x = sf.p * W;
        const y = H * (0.6 + sf.y * 0.06) + Math.sin(t * 0.8 + sf.phase * 6) * 5;
        const sh = H * 0.078;
        const pose = Math.floor(beat * 0.5 + sf.phase * 6) % 6;
        const spr = this.sprites.bodies[sf.color][pose];
        g.save();
        g.translate(x, y);
        g.rotate(1.28 + Math.sin(t * 0.9 + sf.phase * 5) * 0.14);
        g.drawImage(spr, -sh * 0.45, -sh * 0.95, sh, sh);
        this.drawAccessories(g, -sh * 0.45, -sh * 0.95, sh, sh, pose, false, true, sf.color);
        g.restore();
        // hands holding the surfer up
        g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.lineWidth = 3;
        for (let i = -2; i <= 2; i++) {
          g.beginPath();
          g.moveTo(x + i * sh * 0.16, y + sh * 0.12);
          g.lineTo(x + i * sh * 0.2, y + sh * 0.34);
          g.stroke();
        }
      }
    }
  }

  // =====================================================================
  // lights, particles, foreground
  // =====================================================================

  drawLasers(g, pal, state, pulse, t, heat) {
    const { W, H } = this;
    if (this.calm) return;
    if (heat < 0.45 && state.section.name === 'break') return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const heatMul = 0.45 + heat * 0.55;
    const n = this.lasers.length;
    for (let i = 0; i < n; i++) {
      if (heat < 0.6 && i % 2 === 1) continue;
      const l = this.lasers[i];
      const ox = W * (0.1 + (i / (n - 1)) * 0.8);
      const oy = H * 0.085;
      const sweep = Math.sin(t * l.speed + l.phase) * (0.35 + heat * 0.35);
      const ang = Math.PI / 2 + l.spread + sweep * 0.5;
      const len = H * 1.15;
      const ex = ox + Math.cos(ang) * len;
      const ey = oy + Math.sin(ang) * len;
      const spread = 0.014 + pulse * 0.014;
      const nx = Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      const half = Math.tan(spread) * len;
      const col = i % 2 ? pal.laser2 : pal.laser;
      const grd = g.createLinearGradient(ox, oy, ex, ey);
      grd.addColorStop(0, this.rgba(col, (0.58 + pulse * 0.25) * heatMul));
      grd.addColorStop(0.45, this.rgba(col, 0.16 * heatMul));
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ex + nx * half * 2.6, ey + ny * half * 2.6);
      g.lineTo(ex - nx * half * 2.6, ey - ny * half * 2.6);
      g.closePath();
      g.globalAlpha = 0.35;
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ex + nx * half, ey + ny * half);
      g.lineTo(ex - nx * half, ey - ny * half);
      g.closePath();
      g.fill();
      g.strokeStyle = this.rgba(col, 0.75);
      g.lineWidth = l.w * 0.55;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ex, ey);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.2)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ex, ey);
      g.stroke();
      g.fillStyle = this.rgba(col, 0.95);
      g.beginPath();
      g.arc(ox, oy, 3, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  drawParticles(g, pal, pulse) {
    const { W, H } = this;
    g.save();
    // dust
    g.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      g.fillStyle = `rgba(255,245,230,${0.08 + d.z * 0.12})`;
      g.fillRect(d.x, d.y, d.s, d.s);
    }
    // confetti
    for (const c of this.confetti) {
      g.save();
      g.translate(c.x, c.y);
      g.rotate(c.rot);
      g.fillStyle = c.color;
      g.globalAlpha = clamp(c.life, 0, 1);
      g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      g.restore();
    }
    g.restore();

    // heat shimmer on the bottom
    if (pulse > 0.8) {
      g.fillStyle = this.rgba(pal.ledA, 0.015 * pulse);
      g.fillRect(0, H * 0.5, W, H * 0.5);
    }
  }

  drawSpeakers(g, pal, pulse, t) {
    const { W, H } = this;
    const size = Math.min(W * 0.1, H * 0.18);
    const x = W - size * 1.1;
    const y = H * 0.56;
    const h = H * 0.44;
    g.save();
    g.fillStyle = 'rgba(4,3,7,0.97)';
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x + size * 0.06, y);
    g.lineTo(x + size * 0.94, y + 6);
    g.lineTo(x + size, y + h);
    g.closePath();
    g.fill();
    g.strokeStyle = this.rgba(pal.rim, 0.28);
    g.lineWidth = 1.5;
    g.stroke();
    // grille
    g.save();
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x + size * 0.06, y);
    g.lineTo(x + size * 0.94, y + 6);
    g.lineTo(x + size, y + h);
    g.closePath();
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.045)';
    g.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const yy = y + (i / 26) * h;
      g.beginPath();
      g.moveTo(x, yy);
      g.lineTo(x + size, yy + 3);
      g.stroke();
    }
    const sheen = g.createLinearGradient(x, 0, x + size, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.25, 'rgba(255,255,255,0.015)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = sheen;
    g.fillRect(x, y, size, h);
    g.restore();
    // inner neon strip so the stack reads against the black
    g.save();
    g.shadowColor = pal.ledA;
    g.shadowBlur = 12;
    g.fillStyle = this.rgba(pal.ledA, 0.8 + pulse * 0.2);
    g.fillRect(x + 2, y + 14, 3, h - 30);
    g.restore();
    for (let i = 0; i < 2; i++) {
      const cx = x + size * 0.5;
      const cy = y + h * (0.27 + i * 0.33);
      const r = size * (0.34 - i * 0.05);
      const push = 1 + clamp(pulse, 0, 1.2) * 0.05;
      g.fillStyle = '#0b0812';
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.09)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#060409';
      g.beginPath(); g.arc(cx, cy, r * 0.55 * push, 0, TAU); g.fill();
      g.fillStyle = this.rgba(pal.ledA, 0.22 + pulse * 0.4);
      g.beginPath(); g.arc(cx, cy, r * 0.16 * push, 0, TAU); g.fill();
      g.strokeStyle = this.rgba(pal.ledB, 0.3);
      g.lineWidth = 1;
      g.beginPath(); g.arc(cx, cy, r * 0.9, 0, TAU); g.stroke();
    }
    g.font = '900 7px Unbounded, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = this.rgba(pal.ledC, 0.2);
    g.fillText('TOTENGARNELE', x + size * 0.5, y + h * 0.9);
    g.restore();
    void t;
  }

  drawForeground(g, pal, t, pulse) {
    const { W, H } = this;
    // dark silhouettes of the first row, cropped by the frame
    g.save();
    for (let i = 0; i < 4; i++) {
      const x = W * (0.12 + i * 0.25) + Math.sin(t * 0.5 + i) * 10;
      const h = H * 0.3;
      g.globalAlpha = 0.55;
      g.fillStyle = '#020104';
      g.beginPath();
      g.ellipse(x, H * 1.02, h * 0.36, h * 0.42, 0, Math.PI, 0);
      g.fill();
      // antennae
      g.strokeStyle = 'rgba(0,0,0,0.8)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - h * 0.1, H * 0.74);
      g.quadraticCurveTo(x - h * 0.3, H * 0.62, x - h * 0.22, H * 0.55);
      g.stroke();
      g.beginPath();
      g.moveTo(x + h * 0.1, H * 0.74);
      g.quadraticCurveTo(x + h * 0.3, H * 0.6, x + h * 0.26, H * 0.54);
      g.stroke();
    }
    g.restore();

    // horizontal light flare at the bottom
    const grd = g.createLinearGradient(0, H * 0.86, 0, H);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, this.rgba(pal.fog, 0.5 + pulse * 0.1));
    g.fillStyle = grd;
    g.fillRect(0, H * 0.86, W, H * 0.14);
  }
}
