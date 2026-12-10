import './style.css';
import { RaveAudio } from './audio/engine.js';
import { TRACKS } from './audio/tracks.js';
import { buildShrimpSprites } from './scene/shrimp.js';
import { ClubScene } from './scene/scene.js';
import { PostFX } from './scene/postfx.js';
import { EffectsManager } from './scene/drinks.js';
import { createUI } from './ui.js';

const $ = (id) => document.getElementById(id);

async function boot() {
  const stage = $('stage');
  const view = $('view');
  const sceneCanvas = document.createElement('canvas');
  const effects = new EffectsManager();
  const audio = new RaveAudio();
  const params = new URLSearchParams(location.search);
  const adaptiveQuality = !params.has('sharp');
  const disableFx = params.has('nofx');

  let ui = null;
  let scene = null;
  let post = null;
  let resolveReady;
  const readyPromise = new Promise((r) => { resolveReady = r; });

  const setLoading = (p) => {
    const el = $('loadPct');
    if (el) el.textContent = `${Math.round(p * 100)}%`;
    if (p >= 1) $('loading')?.classList.add('done');
  };

  let entering = false;
  function enter() {
    if (audio.ready || entering) return;
    entering = true;
    const btn = $('enterBtn');
    if (btn) btn.disabled = true;
    // Start audio inside the gesture for mobile autoplay policies; the scene
    // can finish baking in parallel.
    const initPromise = audio.init();
    readyPromise.then(async () => {
      try {
        await initPromise;
        audio.setVolume(Number($('vol').value) / 100);
        audio.autoAdvance = $('autoBtn').classList.contains('on');
        ui.enterDone();
        ui.setPlaying(true);
        ui.setAuto(audio.autoAdvance);
        setTimeout(() => ui.toast('добро пожаловать в <b>ТОТЕНГАРНЕЛЕ</b>', 3200), 400);
        setTimeout(() => ui.toast('бар слева · <b>B</b> или клик по стойке', 3800), 3800);
      } catch (err) {
        console.error(err);
        entering = false;
        if (btn) btn.disabled = false;
        ui.toast('браузер не дал звук — попробуй ещё раз');
      }
    });
  }

  ui = createUI({
    onDrink(drink) {
      const now = performance.now() / 1000;
      const res = effects.drink(drink, now);
      if (!res.ok) {
        if (res.reason === 'active') ui.toast(`<b>${drink.name}</b> уже в крови`);
        else ui.toast(`бар делает следующий · ещё <b>${Math.ceil((res.remaining || 0) / 1000)}с</b>`);
        return;
      }
      if (audio.ready) audio.drinkSfx(1);
      ui.toast(`<b>${drink.name}</b> · ${drink.desc}`, 3000);
      if (scene) scene.dropFlash = Math.max(scene.dropFlash, 0.35);
    },
    async onPlay() {
      if (!audio.ready) return;
      const playing = await audio.toggle();
      ui.setPlaying(playing);
      ui.toast(playing ? 'музыка пошла' : 'пауза · бар не закрывается');
    },
    onNext() {
      if (!audio.ready) return;
      audio.next();
      ui.toast('диджей готовит следующий трек');
    },
    onPrev() {
      if (!audio.ready) return;
      audio.prev();
      ui.toast('диджей листает назад');
    },
    onSelectTrack(i) {
      if (!audio.ready) return;
      if (i === audio.trackIndex && audio.pendingIndex == null) return;
      audio.select(i, !audio.playing);
      ui.toast(`<b>${TRACKS[i].title}</b> · ${TRACKS[i].genre}`, 2200);
    },
    onVolume(v) {
      audio.setVolume(v);
      audio.volume = v;
    },
    onAuto(on) {
      audio.autoAdvance = on;
      ui.setAuto(on);
      ui.toast(on ? 'автосмена включена' : 'трек будет крутиться по кругу');
    },
  });

  $('enterBtn').addEventListener('click', enter);
  document.addEventListener('visibilitychange', () => {
    if (audio.ready) audio.setBackground(document.hidden);
  });

  // Sprites are cheap individually, expensive together. Bake in colour chunks
  // so the entrance screen paints and the counter moves.
  setLoading(0.01);
  const sprites = await buildShrimpSprites(setLoading);

  scene = new ClubScene(sceneCanvas, sprites);
  scene.setTrack(TRACKS[0], 0);

  post = new PostFX(view);
  if (!post.ok || disableFx) {
    view.replaceWith(sceneCanvas);
    sceneCanvas.id = 'view';
    sceneCanvas.style.cssText = 'display:block;width:100%;height:100%;';
    post = null;
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const budget = 1920 * 1080;
    const scale = Math.min(1, Math.sqrt(budget / Math.max(1, w * h * dpr * dpr)));
    scene.resize(w, h, Math.max(0.75, dpr * scale));
    resizePost();
    if (ui && scene.crowd.length) ui.setCrowd(scene.crowd.length);
  }
  let postScale = 1;
  function resizePost() {
    if (!post) return;
    post.resize(
      Math.max(320, Math.round(sceneCanvas.width * postScale)),
      Math.max(180, Math.round(sceneCanvas.height * postScale)),
    );
  }
  window.addEventListener('resize', resize);
  resize();

  // Room interaction: the bar and the DJ are physical objects too.
  stage.addEventListener('pointermove', (e) => {
    if (!audio.ready) return;
    const hit = scene.hitTest(e.clientX, e.clientY);
    stage.style.cursor = hit === 'bar' ? 'pointer' : hit === 'dj' ? 'crosshair' : 'default';
    scene.hoverBar = hit === 'bar';
    scene.hoverDJ = hit === 'dj';
  });
  stage.addEventListener('click', (e) => {
    if (!audio.ready) return;
    const hit = scene.hitTest(e.clientX, e.clientY);
    if (hit === 'bar') ui.toggleBar();
    if (hit === 'dj') {
      audio.next();
      ui.toast('диджей кивает и меняет пластинку');
    }
  });

  const idleState = (now) => {
    const beatT = now * 2.4;
    return {
      playing: false,
      now,
      bpm: 152,
      track: TRACKS[0],
      trackIndex: 0,
      bar: 0,
      section: { name: 'intro', bars: 8, index: 0, progress: 0, first: true, last: false },
      step: 0,
      stepFloat: beatT * 4,
      phase: 0,
      beat: beatT,
      barFloat: beatT / 4,
      kickPulse: 0.12,
      level: 0.15,
      spectrum: null,
    };
  };

  resolveReady();
  window.__rave = { audio, effects, scene, post, perf: { draw: 0, post: 0, fps: 0 } };

  let last = performance.now();
  let lastUi = 0;
  let lastTrackToast = -1;

  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    const now = ts / 1000;
    const state = audio.ready ? audio.getState() : idleState(now);
    if (audio.ready) state.spectrum = audio.getSpectrum();

    scene.setTrack(state.track, state.trackIndex);
    scene.update(dt, state);
    const t0 = performance.now();
    scene.draw(state);
    const t1 = performance.now();
    const fx = effects.update(now, state);
    if (audio.ready) audio.setDrinkFx(effects.active.map((a) => a.drink.id));
    if (post) post.render(sceneCanvas, fx);
    const t2 = performance.now();
    if (window.__rave) {
      const p = window.__rave.perf;
      p.draw = p.draw * 0.9 + (t1 - t0) * 0.1;
      p.post = p.post * 0.9 + (t2 - t1) * 0.1;
      p.fps = p.fps * 0.9 + (1 / Math.max(dt, 0.001)) * 0.1;
      p.frames = (p.frames || 0) + 1;
      p.acc = (p.acc || 0) + (t2 - t1);
      if (p.frames >= 90) {
        const avg = p.acc / p.frames;
        p.avg = avg;
        if (adaptiveQuality && avg > 26 && postScale > 0.72) {
          postScale = Math.max(0.7, postScale * 0.78);
          resizePost();
        }
        p.frames = 0;
        p.acc = 0;
      }
    }

    if (audio.ready) {
      if (now - lastUi > 0.05) {
        ui.update(state, effects, now);
        lastUi = now;
      }
      if (state.playing && state.trackIndex !== lastTrackToast) {
        if (lastTrackToast >= 0) {
          ui.toast(`на сцене <b>${state.track.title}</b> · ${state.track.genre}`, 3000);
        }
        lastTrackToast = state.trackIndex;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error('boot failed', err);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'ОШИБКА ЗАГРУЗКИ · ОТКРОЙ КОНСОЛЬ';
});
