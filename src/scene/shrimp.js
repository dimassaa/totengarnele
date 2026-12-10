/**
 * Shrimp sprite bakery.
 *
 * Bodies are baked at 256 px (design space is 112 px) so the front rows and
 * the DJ stay sharp. Glasses and glowsticks are separate high-resolution
 * overlays placed on per-pose anchors: that keeps 72 body sprites instead of
 * 288 and makes the accessories crisp at any scale.
 */

export const SHRIMP_COLORS = [
  { main: '#ff3d7f', dark: '#a80b48', light: '#ffc0d6', rim: '#ff6b9d', glow: '#ff2e6a' },
  { main: '#26e5ff', dark: '#0a6b86', light: '#bdfaff', rim: '#6ff0ff', glow: '#00d5ff' },
  { main: '#b6ff2e', dark: '#4d7d00', light: '#e8ffb8', rim: '#d2ff6b', glow: '#9dff00' },
  { main: '#ff8a1f', dark: '#a33c00', light: '#ffd9ad', rim: '#ffab5c', glow: '#ff7a00' },
  { main: '#a06bff', dark: '#4b2396', light: '#ddcaff', rim: '#b795ff', glow: '#8a4dff' },
  { main: '#ffe22e', dark: '#9c7c00', light: '#fff5ad', rim: '#ffef6b', glow: '#ffd400' },
  { main: '#ff4a3d', dark: '#9c1005', light: '#ffb8b0', rim: '#ff7a70', glow: '#ff2a1a' },
  { main: '#2ee6b0', dark: '#0a7558', light: '#b8ffe8', rim: '#6ff5cd', glow: '#00e0a0' },
  { main: '#4a86ff', dark: '#0e2f96', light: '#c2d4ff', rim: '#7aa5ff', glow: '#2f6aff' },
  { main: '#ff2ee6', dark: '#960a83', light: '#ffbdf8', rim: '#ff70ef', glow: '#ff1ad9' },
  { main: '#ffc44d', dark: '#946000', light: '#ffecc2', rim: '#ffd87a', glow: '#ffb300' },
  { main: '#e9e6ff', dark: '#7d789e', light: '#ffffff', rim: '#cfc9ff', glow: '#b9aaff' },
];

export const SHRIMP_POSES = 6;
export const SHRIMP_BASE = 112;
export const SHRIMP_TEX = 256;
const STICK_W = 40;
const STICK_H = 80;
const GLASSES_W = 64;
const GLASSES_H = 32;
const OVERLAY_SCALE = 4;

const POSE = [
  { lean: 0, arms: 'up', mouth: 1, tail: 0.0 },
  { lean: -0.09, arms: 'upL', mouth: 0, tail: -0.12 },
  { lean: 0.09, arms: 'upR', mouth: 0, tail: 0.12 },
  { lean: 0, arms: 'clap', mouth: 1, tail: 0.0 },
  { lean: 0.04, arms: 'out', mouth: 0, tail: 0.08 },
  { lean: -0.12, arms: 'stick', mouth: 1, tail: -0.15 },
];

const TAU = Math.PI * 2;

function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}

function bodyShapes(lean) {
  return [
    [58, 57, 18.5, 17.5, -0.15],
    [57, 69, 16.5, 15, -0.22],
    [51, 79, 14, 13, -0.3],
    [43.5, 87, 11.5, 11, -0.42],
    [35, 93, 9, 8.5, -0.5],
  ].map(([x, y, rx, ry, rot]) => [x + lean * 26, y, rx, ry, rot + lean * 0.2]);
}

function handsFor(lean, arms) {
  return {
    up: [[27 + lean * 26, 16], [91 + lean * 20, 14]],
    upL: [[27 + lean * 26, 16], [86, 84]],
    upR: [[30, 84], [91 + lean * 20, 14]],
    clap: [[51, 51], [69, 51]],
    out: [[11, 54], [103, 50]],
    stick: [[44, 84], [89 + lean * 16, 17]],
  }[arms];
}

function stickFor(pose, lean, arms, hands) {
  if (arms === 'clap') return null;
  let x = hands[1][0];
  let y = hands[1][1];
  let rot = -0.3;
  if (arms === 'upL') { x = hands[0][0]; y = hands[0][1]; rot = 0.4; }
  if (arms === 'out') { x = hands[1][0]; y = hands[1][1]; rot = 1.4; }
  return { x, y, rot };
}

export const SHRIMP_ANCHORS = POSE.map((p) => {
  const hands = handsFor(p.lean, p.arms);
  return {
    head: { x: 60 + p.lean * 26, y: 17, rot: -0.05 },
    stick: stickFor(0, p.lean, p.arms, hands),
  };
});

function drawTail(ctx, pal, lean, wobble) {
  const bx = 29 + lean * 26;
  const by = 95;
  const fan = 0.45 + wobble * 0.18;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-0.5 + lean * 0.3 + wobble * 0.15);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i - 1) * fan);
    ctx.beginPath();
    ctx.ellipse(-9, 2, 14, 6.2, 0, 0, TAU);
    ctx.fillStyle = i === 1 ? pal.main : pal.dark;
    ctx.fill();
    ctx.strokeStyle = 'rgba(12,6,20,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawLegs(ctx, pal, lean) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const x = 50 + i * 5 + lean * 24;
    const y = 79 + i * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 6, y + 9, x - 10, y + 14);
    ctx.strokeStyle = 'rgba(12,6,20,0.85)';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawEyes(ctx, pal, lean) {
  const eyes = [
    { sx: 50 + lean * 26, sy: 30, ex: 41 + lean * 26, ey: 15, r: 7.6 },
    { sx: 70 + lean * 26, sy: 30, ex: 79 + lean * 24, ey: 16, r: 7.2 },
  ];
  for (const e of eyes) {
    ctx.beginPath();
    ctx.moveTo(e.sx, e.sy);
    ctx.quadraticCurveTo((e.sx + e.ex) / 2 + 2, (e.sy + e.ey) / 2, e.ex, e.ey);
    ctx.strokeStyle = 'rgba(12,6,20,0.85)';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ellipse(ctx, e.ex, e.ey, e.r, e.r * 0.96);
    ctx.fillStyle = '#f6f1ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(12,6,20,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(e.ex, e.ey, e.r, e.r * 0.96, 0, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,42,74,0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(e.ex - e.r, e.ey + 2);
    ctx.quadraticCurveTo(e.ex - 2, e.ey + 4, e.ex, e.ey + 1.5);
    ctx.moveTo(e.ex + e.r, e.ey - 2);
    ctx.quadraticCurveTo(e.ex + 2, e.ey - 4, e.ex, e.ey - 1);
    ctx.stroke();
    ctx.restore();

    ellipse(ctx, e.ex + 1.2, e.ey + 0.4, e.r * 0.44, e.r * 0.46);
    ctx.fillStyle = '#160b22';
    ctx.fill();
    ellipse(ctx, e.ex + 2.2, e.ey + 0.8, e.r * 0.2, e.r * 0.22);
    ctx.fillStyle = '#000';
    ctx.fill();
    ellipse(ctx, e.ex - 1.3, e.ey - 2.2, 1.5, 1.5);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
  }
}

function drawAntennae(ctx, pal) {
  ctx.save();
  ctx.lineCap = 'round';
  const strands = [
    [56, 22, 30, -2, 15, 6, 1.6],
    [64, 22, 92, -3, 104, 14, 1.4],
    [52, 27, 22, 12, 12, 24, 1],
  ];
  for (const [x0, y0, cx, cy, x1, y1, w] of strands) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.strokeStyle = 'rgba(12,6,20,0.6)';
    ctx.lineWidth = w + 1.8;
    ctx.stroke();
    ctx.strokeStyle = pal.light;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.restore();
}

function armPath(ctx, pal, sx, sy, ex, ey, bend = 8) {
  const mx = (sx + ex) / 2;
  const my = (sy + ey) / 2;
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const dir = ex > sx ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx + nx * bend * dir, my + ny * bend * dir, ex, ey);
  ctx.strokeStyle = 'rgba(12,6,20,0.88)';
  ctx.lineWidth = 8.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = pal.main;
  ctx.lineWidth = 5.4;
  ctx.stroke();
}

function drawArm(ctx, pal, side, ex, ey) {
  const sx = side < 0 ? 42 : 76;
  const sy = 60;
  armPath(ctx, pal, sx, sy, ex, ey, side < 0 ? -10 : 10);
  ctx.save();
  ctx.translate(ex, ey);
  const ang = Math.atan2(ey - sy, ex - sx);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(6, -4.6);
  ctx.lineTo(5, -1);
  ctx.lineTo(-3, 2);
  ctx.closePath();
  ctx.fillStyle = pal.light;
  ctx.strokeStyle = 'rgba(12,6,20,0.85)';
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, 2);
  ctx.lineTo(5, 4.4);
  ctx.lineTo(4, 1);
  ctx.closePath();
  ctx.fillStyle = pal.light;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMouth(ctx, open) {
  ctx.save();
  ctx.translate(64, 49);
  ctx.beginPath();
  if (open) {
    ctx.ellipse(0, 3, 5.2, 4.4, 0.1, 0, TAU);
    ctx.fillStyle = '#2a0a18';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 5.4, 3, 2, 0, 0, TAU);
    ctx.fillStyle = '#ff6a9c';
    ctx.fill();
  } else {
    ctx.moveTo(-4, 2);
    ctx.quadraticCurveTo(0, 5, 4, 2);
    ctx.strokeStyle = 'rgba(20,6,16,0.8)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlassesShape(ctx) {
  const lens = (x) => {
    ctx.beginPath();
    ctx.roundRect(x, -11, 22, 20, 7);
    ctx.fillStyle = '#0b0714';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  // temples + bridge
  ctx.fillStyle = '#0b0714';
  ctx.fillRect(-30, -8, 5, 3);
  ctx.fillRect(25, -8, 5, 3);
  ctx.fillRect(-4, -5, 8, 3.4);
  lens(-26);
  lens(4);
  // mirrored glints
  ctx.beginPath();
  ctx.moveTo(-23, -7);
  ctx.lineTo(-14, -9);
  ctx.lineTo(-21, 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(150,240,255,0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, 2);
  ctx.lineTo(19, -8);
  ctx.lineTo(13, 4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,120,220,0.38)';
  ctx.fill();
  // top frame reflection
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(-26, -11.5, 22, 1.2);
  ctx.fillRect(4, -11.5, 22, 1.2);
}

function drawStickShape(ctx, pal) {
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(-3.5, -16, 7, 32, 3.5);
  ctx.fillStyle = pal.glow;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.roundRect(-1.4, -13, 2.8, 22, 1.4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-3.5, -16, 7, 32, 3.5);
  ctx.stroke();
}

function renderBody(pal, pose, tex = SHRIMP_TEX) {
  const c = document.createElement('canvas');
  c.width = tex;
  c.height = tex;
  const ctx = c.getContext('2d');
  const S = tex / SHRIMP_BASE;
  ctx.scale(S, S);
  ctx.lineJoin = 'round';
  const p = POSE[pose];
  const lean = p.lean;

  // glow aura
  ctx.save();
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 14;
  ctx.fillStyle = pal.main;
  ctx.strokeStyle = pal.main;
  ctx.lineWidth = 3;
  for (const [x, y, rx, ry, rot] of bodyShapes(lean)) {
    ellipse(ctx, x, y, rx, ry, rot);
    ctx.fill();
  }
  ellipse(ctx, 60 + lean * 26, 40, 19.5, 21, -0.12);
  ctx.fill();
  ctx.restore();

  drawAntennae(ctx, pal);
  drawTail(ctx, pal, lean, p.tail);
  drawLegs(ctx, pal, lean);

  const shapes = bodyShapes(lean);
  for (let i = shapes.length - 1; i >= 0; i--) {
    const [x, y, rx, ry, rot] = shapes[i];
    ellipse(ctx, x, y, rx, ry, rot);
    ctx.fillStyle = pal.main;
    ctx.fill();
    ctx.strokeStyle = 'rgba(12,6,20,0.88)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.save();
    ellipse(ctx, x, y, rx, ry, rot);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(x + 5, y + 7, rx * 1.05, ry * 0.8, rot - 0.2, 0, TAU);
    ctx.fillStyle = pal.dark;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.28, y - ry * 0.38, rx * 0.42, ry * 0.22, rot - 0.5, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(60 + lean * 26, 40);
  ctx.rotate(-0.1);
  ellipse(ctx, 0, 0, 19.5, 21);
  ctx.fillStyle = pal.main;
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,6,20,0.9)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, -20);
  ctx.lineTo(1, -29);
  ctx.lineTo(7, -18);
  ctx.closePath();
  ctx.fillStyle = pal.dark;
  ctx.fill();
  ctx.stroke();
  ellipse(ctx, -2, 4, 14, 13);
  ctx.fillStyle = pal.light;
  ctx.globalAlpha = 0.18;
  ctx.fill();
  ctx.globalAlpha = 1;
  ellipse(ctx, -6, -8, 8, 5, -0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.fill();
  ctx.restore();

  drawMouth(ctx, p.mouth);
  drawEyes(ctx, pal, lean);

  const hands = handsFor(lean, p.arms);
  drawArm(ctx, pal, -1, hands[0][0], hands[0][1]);
  drawArm(ctx, pal, 1, hands[1][0], hands[1][1]);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(78 + lean * 26, 47, 1.6, 0, TAU);
  ctx.fill();

  return c;
}

function renderGlasses() {
  const c = document.createElement('canvas');
  c.width = GLASSES_W * OVERLAY_SCALE;
  c.height = GLASSES_H * OVERLAY_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(OVERLAY_SCALE, OVERLAY_SCALE);
  ctx.translate(GLASSES_W / 2, GLASSES_H / 2);
  drawGlassesShape(ctx);
  return c;
}

function renderStick(pal) {
  const c = document.createElement('canvas');
  c.width = STICK_W * OVERLAY_SCALE;
  c.height = STICK_H * OVERLAY_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(OVERLAY_SCALE, OVERLAY_SCALE);
  ctx.translate(STICK_W / 2, STICK_H / 2);
  drawStickShape(ctx, pal);
  return c;
}

export async function buildShrimpSprites(onProgress) {
  const bodies = [];
  let done = 0;
  const total = SHRIMP_COLORS.length * SHRIMP_POSES;
  for (let ci = 0; ci < SHRIMP_COLORS.length; ci++) {
    const perColor = [];
    for (let p = 0; p < SHRIMP_POSES; p++) {
      perColor.push(renderBody(SHRIMP_COLORS[ci], p, SHRIMP_TEX));
      done++;
    }
    bodies.push(perColor);
    if (onProgress) onProgress(done / total);
    await new Promise((r) => setTimeout(r, 0));
  }
  const sticks = SHRIMP_COLORS.map((p) => renderStick(p));
  return {
    bodies,
    sticks,
    glasses: renderGlasses(),
    anchors: SHRIMP_ANCHORS,
    base: SHRIMP_BASE,
    overlay: { stickW: STICK_W, stickH: STICK_H, glassesW: GLASSES_W, glassesH: GLASSES_H },
  };
}

/** High-resolution body for the DJ (and the LED mascot). */
export function makeBigShrimp(paletteIndex, pose, size = 320) {
  return renderBody(SHRIMP_COLORS[paletteIndex % SHRIMP_COLORS.length], pose, size);
}

/** Solid silhouette of a sprite, for drop shadows under the stage lights. */
export function makeShadow(src, color = 'rgba(6,2,10,0.9)') {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}
