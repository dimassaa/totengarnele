import './style.css';
import { RaveAudio } from './audio/engine.js';
import { TRACKS } from './audio/tracks.js';
import { buildShrimpSprites } from './scene/shrimp.js';
import { ClubScene } from './scene/scene.js';
import { PostFX } from './scene/postfx.js';
import { EffectsManager } from './scene/drinks.js';
import { createUI } from './ui.js';
import { createRecorder } from './recorder.js';

const $ = (id) => document.getElementById(id);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NATURAL_ORDER = TRACKS.map((_, i) => i);
const GUEST_DJS = ['МОЛЛЮСК-303', 'ХОР КРЕВЕТОК', 'DJ ПАНЦИРЬ', 'КРИЛЬ-9', 'ГЛУБИНА 7'];

/**
 * localStorage wrapper. A corrupt or blocked store must never break the club;
 * every read falls back, every write is best effort.
 */
const store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(`tg.${key}`);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(`tg.${key}`, JSON.stringify(value));
    } catch {
      /* private mode / quota: persistence is optional */
    }
  },
};

const isTrackIndex = (n) => Number.isInteger(n) && n >= 0 && n < TRACKS.length;

/** An order is valid only if it is a permutation of every track index. */
function validOrder(order) {
  if (!Array.isArray(order) || order.length !== TRACKS.length) return false;
  const seen = new Set();
  for (const n of order) {
    if (!isTrackIndex(n) || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

function randomSeed() {
  return (Math.random() * 0x7fffffff) | 0;
}

/** mulberry32: the same seed yields the same running order, so links replay. */
function shuffleFromSeed(seed) {
  let s = (Number(seed) || 0) >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = NATURAL_ORDER.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Set link: `?seed=<n>&order=<comma list>&track=<n>`. Each field validates on
 * its own; anything invalid is ignored so ordinary URLs are untouched.
 */
function parseSetLink(params) {
  const link = { seed: null, order: null, track: null };
  if (params.get('seed')) {
    const seed = Number(params.get('seed'));
    if (Number.isInteger(seed) && seed >= 0) link.seed = seed;
  }
  if (params.get('order')) {
    const order = params.get('order').split(',').map((s) => Number(s.trim()));
    if (validOrder(order)) link.order = order;
  }
  if (params.get('track')) {
    const track = Number(params.get('track'));
    if (isTrackIndex(track)) link.track = track;
  }
  return link;
}

async function boot() {
  const stage = $('stage');
  const view = $('view');
  const sceneCanvas = document.createElement('canvas');
  const effects = new EffectsManager();
  const audio = new RaveAudio();
  const recorder = createRecorder(audio);
  const params = new URLSearchParams(location.search);
  const link = parseSetLink(params);
  const adaptiveQuality = !params.has('sharp');
  const disableFx = params.has('nofx');

  const storedSeed = store.read('seed', null);
  const storedOrder = store.read('order', null);
  const storedTrack = store.read('track', null);
  const storedVolume = store.read('volume', 72);
  const settings = {
    // JSON-valid junk (`null`, `"x"`, `{}`) must fall back to the default, not
    // silence the club through Number(...) || 0.
    volume: clamp(typeof storedVolume === 'number' && Number.isFinite(storedVolume) ? storedVolume : 72, 0, 100),
    auto: store.read('auto', true) !== false,
    shuffle: store.read('shuffle', false) === true,
    calm: store.read('calm', false) === true,
    unlimited: store.read('unlimited', false) === true,
    seed: Number.isInteger(storedSeed) ? storedSeed : randomSeed(),
    order: validOrder(storedOrder) ? storedOrder.slice() : null,
    track: isTrackIndex(storedTrack) ? storedTrack : null,
  };

  // Calm is applied before the club is visible, so a restored calm session
  // never strobes on entry either.
  document.documentElement.classList.toggle('calm', settings.calm);
  const volEl = $('vol');
  if (volEl) {
    volEl.value = String(Math.round(settings.volume));
    $('volNum').textContent = String(Math.round(settings.volume));
  }

  let ui = null;
  let scene = null;
  let post = null;
  let volTimer = 0;
  let resolveReady;
  const readyPromise = new Promise((r) => { resolveReady = r; });

  const setLoading = (p) => {
    const el = $('loadPct');
    if (el) el.textContent = `${Math.round(p * 100)}%`;
    if (p >= 1) $('loading')?.classList.add('done');
  };

  // --- running order ------------------------------------------------------
  /** Engine order API ships with A2b; until then the UI walks its own order. */
  function hasOrderApi() {
    return typeof audio.setOrder === 'function' && typeof audio.getOrder === 'function';
  }

  function engineOrder() {
    if (typeof audio.getOrder !== 'function') return null;
    try {
      const order = audio.getOrder();
      return validOrder(order) ? order : null;
    } catch {
      return null;
    }
  }

  function currentOrder() {
    return engineOrder() || (validOrder(settings.order) ? settings.order : NATURAL_ORDER);
  }

  function nextUpIndex() {
    const order = currentOrder();
    const cur = audio.pendingIndex != null ? audio.pendingIndex : audio.trackIndex;
    const pos = order.indexOf(cur);
    return pos < 0 ? order[0] : order[(pos + 1) % order.length];
  }

  function updateNextUp() {
    if (!ui) return;
    const tr = TRACKS[nextUpIndex()];
    ui.setNext(tr ? tr.title : '');
  }

  function applyOrderToEngine() {
    if (typeof audio.setOrder !== 'function') return;
    try {
      audio.setOrder(settings.order);
    } catch (err) {
      console.warn('setOrder failed', err);
    }
  }

  function stepTrack(dir) {
    if (!audio.ready) return;
    if (hasOrderApi()) {
      // The engine owns the running order, wrapping included.
      if (dir > 0) audio.next();
      else audio.prev();
      return;
    }
    const order = currentOrder();
    const cur = audio.pendingIndex != null ? audio.pendingIndex : audio.trackIndex;
    const pos = order.indexOf(cur);
    const idx = order[(Math.max(0, pos) + dir + order.length) % order.length];
    audio.select(idx, !audio.playing);
  }

  // --- persistence-backed controls ---------------------------------------
  function setShuffle(on, announce = true) {
    settings.shuffle = !!on;
    if (settings.shuffle) {
      // Enabling always draws a new order. A valid order can come from a set
      // link with `shuffle` off, and reusing it made the toast lie. The order
      // gets its own salt: `settings.seed` stays the engine's seed, so a share
      // link replays the same micro-variation instead of resetting the RNG
      // mid-set after every shuffle press.
      settings.order = shuffleFromSeed(randomSeed());
    } else {
      settings.order = NATURAL_ORDER.slice();
    }
    store.write('shuffle', settings.shuffle);
    store.write('order', settings.order);
    applyOrderToEngine();
    ui.setShuffle(settings.shuffle);
    updateNextUp();
    if (announce) {
      ui.toast(settings.shuffle ? 'порядок перемешан · <b>SHUFFLE</b>' : 'порядок по списку');
    }
  }

  function setCalm(on, announce = true) {
    settings.calm = !!on;
    document.documentElement.classList.toggle('calm', settings.calm);
    if (scene) scene.calm = settings.calm;
    store.write('calm', settings.calm);
    ui.setCalm(settings.calm);
    if (announce) ui.toast(settings.calm ? 'спокойный режим · без вспышек' : 'вспышки вернулись');
  }

  function setUnlimited(on, announce = true) {
    settings.unlimited = !!on;
    store.write('unlimited', settings.unlimited);
    // setUnlimited arrives with E1; until then the UI state stands alone.
    if (typeof effects.setUnlimited === 'function') {
      try {
        effects.setUnlimited(settings.unlimited);
      } catch (err) {
        console.warn('setUnlimited failed', err);
      }
    }
    ui.setUnlimited(settings.unlimited);
    if (announce) {
      ui.toast(settings.unlimited ? 'ОГРАНИЧЕНИЕ СНЯТО · НЕ БЛЕЙМИ НАС' : 'ЛИМИТ 3 ВОЗВРАЩЁН', 3200);
    }
  }

  async function shareSet() {
    const url = new URL(location.href);
    url.searchParams.set('seed', String(settings.seed));
    url.searchParams.set('order', currentOrder().join(','));
    url.searchParams.set('track', String(audio.ready ? audio.trackIndex : settings.track ?? 0));
    const text = url.toString();
    try {
      await navigator.clipboard.writeText(text);
      ui.toast('ссылка на сет скопирована');
    } catch {
      window.prompt('Ссылка на сет', text);
    }
  }

  function toggleRecording() {
    if (recorder.isRecording()) return recorder.stop();
    const res = recorder.start(5);
    if (!res.ok) {
      ui.toast(res.reason === 'recording' ? 'запись уже идёт' : 'запись не поддерживается в этом браузере');
      return false;
    }
    ui.setRecording(true, 0);
    ui.toast('● ЗАПИСЬ · макс. 5 мин', 2600);
    return true;
  }

  /** Applied after init, so the engine exists; values survive across reloads. */
  function restoreSession() {
    if (link.seed != null) settings.seed = link.seed;
    if (typeof audio.setSeed === 'function') {
      try {
        audio.setSeed(settings.seed);
      } catch (err) {
        console.warn('setSeed failed', err);
      }
    }
    store.write('seed', settings.seed);

    let order = settings.order;
    const isNatural = !validOrder(order) || order.every((n, i) => n === i);
    if (link.order) order = link.order.slice();
    else if (settings.shuffle && isNatural) order = shuffleFromSeed(settings.seed);
    else if (!validOrder(order)) order = NATURAL_ORDER.slice();
    settings.order = order;
    store.write('order', order);
    if (typeof audio.setOrder === 'function') {
      try {
        // A rejection leaves the manual order in place; it never corrupts settings.
        if (audio.setOrder(order) === false) console.warn('engine rejected order');
      } catch (err) {
        console.warn('setOrder failed', err);
      }
    }

    const track = link.track ?? settings.track;
    if (isTrackIndex(track)) audio.select(track, true);

    if (typeof effects.setUnlimited === 'function') {
      try {
        effects.setUnlimited(settings.unlimited);
      } catch (err) {
        console.warn('setUnlimited failed', err);
      }
    }
    if (scene) scene.calm = settings.calm;
    if (link.seed != null || link.order || link.track != null) {
      ui.toast('сет из ссылки · <b>поехали</b>', 3200);
    }
  }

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
        audio.setVolume(settings.volume / 100);
        audio.volume = settings.volume / 100;
        audio.autoAdvance = settings.auto;
        restoreSession();
        ui.enterDone();
        ui.setPlaying(true);
        ui.setAuto(settings.auto);
        updateNextUp();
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
      stepTrack(1);
      ui.toast('диджей готовит следующий трек');
      updateNextUp();
    },
    onPrev() {
      if (!audio.ready) return;
      stepTrack(-1);
      ui.toast('диджей листает назад');
      updateNextUp();
    },
    onSelectTrack(i) {
      if (!audio.ready) return;
      if (i === audio.trackIndex && audio.pendingIndex == null) return;
      audio.select(i, !audio.playing);
      store.write('track', i);
      ui.toast(`<b>${TRACKS[i].title}</b> · ${TRACKS[i].genre}`, 2200);
      updateNextUp();
    },
    onVolume(v) {
      audio.setVolume(v);
      audio.volume = v;
      settings.volume = Math.round(v * 100);
      // Dragging fires per pixel: debounce the write, never write per frame.
      clearTimeout(volTimer);
      volTimer = setTimeout(() => store.write('volume', settings.volume), 250);
    },
    onAuto(on) {
      settings.auto = !!on;
      audio.autoAdvance = settings.auto;
      store.write('auto', settings.auto);
      ui.setAuto(settings.auto);
      ui.toast(on ? 'автосмена включена' : 'трек будет крутиться по кругу');
    },
    onShuffle: setShuffle,
    onCalm: setCalm,
    onUnlimited: setUnlimited,
    onShare: shareSet,
    onRecord: toggleRecording,
  });

  // The UI reflects restored state before entry; audio-side restore waits for init.
  ui.setShuffle(settings.shuffle);
  ui.setCalm(settings.calm);
  ui.setUnlimited(settings.unlimited);
  ui.setRecording(false);

  $('enterBtn').addEventListener('click', enter);
  document.addEventListener('visibilitychange', () => {
    if (audio.ready) audio.setBackground(document.hidden);
  });

  // Sprites are cheap individually, expensive together. Bake in colour chunks
  // so the entrance screen paints and the counter moves.
  setLoading(0.01);
  const sprites = await buildShrimpSprites(setLoading);

  scene = new ClubScene(sceneCanvas, sprites);
  scene.calm = settings.calm;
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
      stepTrack(1);
      ui.toast('диджей кивает и меняет пластинку');
      updateNextUp();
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
  window.__rave = { audio, effects, scene, post, recorder, store, perf: { draw: 0, post: 0, fps: 0 } };

  let last = performance.now();
  let lastUi = 0;
  let lastTrackToast = -1;
  let trackNumber = 0;
  let lastRecUi = 0;
  let wasRecording = false;

  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    const now = ts / 1000;
    const live = audio.ready ? audio.getState() : idleState(now);
    if (audio.ready) live.spectrum = audio.getSpectrum();
    // Mirror the UI-level calm flag onto the frame state so every consumer
    // reads one object; a typo here would silently drop the photosensitivity
    // promise, so the flag travels with `live`.
    live.calm = settings.calm;

    // Calm and night phase live on the scene object; C reads them from there.
    scene.calm = live.calm;
    scene.nightPhase = ui.getNightPhase();
    scene.setTrack(live.track, live.trackIndex);
    scene.update(dt, live);
    const t0 = performance.now();
    scene.draw(live);
    const t1 = performance.now();
    const fx = effects.update(now, live);
    // B's half of the calm contract: the stage goes quiet, but drinks write
    // full-screen uniforms too. Freeze every channel that can pulse the whole
    // frame (luminance, tear, chromatic split, strobe, shake) and keep only the
    // static grade/tint, otherwise CALM still flashes through a drink.
    if (live.calm) {
      fx.strobe = 0;
      fx.shakeX = 0;
      fx.shakeY = 0;
      fx.bright = 1;
      fx.contrast = 1;
      fx.rgb = 0;
      fx.slice = 0;
      // Glitch's pixel amount oscillates with the slice burst; cap it so the
      // grid stays in a low, subtle band instead of a full-strength pulse.
      fx.pixel = Math.min(fx.pixel, 0.25);
    }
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
        ui.update(live, effects, now);
        lastUi = now;
      }
      // The track write has to happen even while paused: next/prev and the DJ
      // click select immediately. Only the toasts and the guest-DJ count are
      // play-time events, so pausing and browsing cannot fake a guest slot.
      if (live.playing && trackNumber === 0) trackNumber = 1; // entry track is #1
      if (live.trackIndex !== lastTrackToast) {
        const firstSeen = lastTrackToast < 0;
        lastTrackToast = live.trackIndex;
        store.write('track', live.trackIndex);
        updateNextUp();
        if (live.playing) {
          if (!firstSeen) {
            trackNumber += 1;
            ui.toast(`на сцене <b>${live.track.title}</b> · ${live.track.genre}`, 3000);
          }
          if (trackNumber % 5 === 0) {
            const alias = GUEST_DJS[(trackNumber / 5 - 1) % GUEST_DJS.length];
            ui.toast(`GUEST DJ: <b>${alias}</b>`, 3000);
          }
        }
      }

      const recOn = recorder.isRecording();
      if (recOn) {
        wasRecording = true;
        if (now - lastRecUi > 0.4) {
          lastRecUi = now;
          ui.setRecording(true, recorder.elapsedMs());
        }
      } else if (wasRecording) {
        // Stop requested: drop the REC state now; the outcome toast waits for
        // the recorder's own result so an encode error never reads as saved.
        wasRecording = false;
        ui.setRecording(false);
      }
      const recResult = recorder.takeResult();
      if (recResult) {
        if (!recorder.isRecording()) {
          wasRecording = false;
          ui.setRecording(false);
        }
        ui.toast(recResult.ok ? 'микстейп сохранён' : 'запись сорвалась · файла нет', 3000);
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

// PWA plumbing belongs to Task D; the import is guarded so a dev build and a
// tree without pwa.js keep working.
if (import.meta.env.PROD) {
  import('./pwa.js')
    .then((m) => m.registerPwa())
    .catch(() => {});
}
