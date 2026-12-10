/** DOM shell: HUD, bar menu, playlist, transport, keyboard, toasts. */

import { DRINKS } from './scene/drinks.js';
import { TRACKS, totalBars } from './audio/tracks.js';
import { paletteOf } from './scene/palettes.js';

const SECTION_LABEL = {
  intro: 'INTRO',
  build: 'BUILD',
  drop: 'DROP',
  break: 'BREAK',
  drop2: 'DROP II',
  outro: 'OUTRO',
};

const SECTION_FLASH = {
  intro: 'INTRO',
  build: 'BUILD',
  drop: 'DROP',
  break: 'ПЕРЕДЫШКА',
  drop2: 'ЕЩЁ',
  outro: 'OUTRO',
};

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createUI(handlers) {
  const els = {
    genre: $('genre'),
    bpm: $('bpm'),
    section: $('section'),
    title: $('trackTitle'),
    artist: $('trackArtist'),
    clock: $('clock'),
    live: $('live'),
    deckTitle: $('deckTitle'),
    deckArtist: $('deckArtist'),
    deckGenre: $('deckGenre'),
    viz: $('viz'),
    fxStack: $('fxStack'),
    drinks: $('drinks'),
    trackList: $('trackList'),
    barPanel: $('barPanel'),
    playlist: $('playlist'),
    barBtn: $('barBtn'),
    listBtn: $('listBtn'),
    playBtn: $('playBtn'),
    autoBtn: $('autoBtn'),
    vol: $('vol'),
    volNum: $('volNum'),
    arrangeFill: $('arrangeFill'),
    crowdCount: $('crowdCount'),
    help: $('help'),
    sectionFlash: $('sectionFlash'),
    logo: document.querySelector('.hud .logo'),
    toasts: $('toasts'),
    ui: $('ui'),
    enter: $('enter'),
    hint: $('hint'),
    next: $('deckNext'),
    shuffleBtn: $('shuffleBtn'),
    calmBtn: $('calmBtn'),
    calmXBtn: $('calmXBtn'),
    recBtn: $('recBtn'),
    shareBtn: $('shareBtn'),
    secretBtn: $('secretBtn'),
    barLimit: $('barLimit'),
  };

  // --- visualiser bars --------------------------------------------------
  const BARS = 34;
  for (let i = 0; i < BARS; i++) {
    const s = document.createElement('span');
    els.viz.appendChild(s);
  }
  const vizBars = Array.from(els.viz.children);

  // --- drinks -----------------------------------------------------------
  const drinkEls = new Map();
  for (const drink of DRINKS) {
    const btn = document.createElement('button');
    btn.className = 'drink';
    btn.style.setProperty('--c', drink.color);
    btn.dataset.id = drink.id;
    btn.innerHTML = `
      <span class="dn">${drink.name}</span>
      <span class="ds">${drink.desc}</span>
      <span class="dm"><b></b><span class="dmeta">${(drink.dur / 1000) | 0} СЕК</span></span>
      <span class="timer"><i></i></span>`;
    btn.addEventListener('click', () => handlers.onDrink(drink));
    els.drinks.appendChild(btn);
    drinkEls.set(drink.id, { btn, meta: btn.querySelector('.dmeta'), timer: btn.querySelector('.timer i') });
  }

  // --- playlist ---------------------------------------------------------
  const trackRows = [];
  TRACKS.forEach((tr, i) => {
    const b = document.createElement('button');
    b.className = 'track-row';
    b.dataset.index = String(i);
    b.innerHTML = `
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <span class="tinfo"><span class="tt">${tr.title}</span><span class="tg">${tr.genre} · ${tr.artist}</span></span>
      <span class="tb">${tr.bpm} <span class="eq"><i></i><i></i><i></i></span></span>`;
    b.addEventListener('click', () => handlers.onSelectTrack(i));
    els.trackList.appendChild(b);
    trackRows.push(b);
  });

  // --- panels -----------------------------------------------------------
  function setPanel(which, open) {
    const el = which === 'bar' ? els.barPanel : els.playlist;
    const other = which === 'bar' ? els.playlist : els.barPanel;
    if (open) other.classList.remove('open');
    el.classList.toggle('open', open);
    el.setAttribute('aria-hidden', String(!open));
    els.barBtn.classList.toggle('on', which === 'bar' && open);
    els.listBtn.classList.toggle('on', which === 'list' && open);
  }

  function toggleBar(force) {
    const open = force ?? !els.barPanel.classList.contains('open');
    setPanel('bar', open);
    if (open) setPanel('list', false);
  }
  function toggleList(force) {
    const open = force ?? !els.playlist.classList.contains('open');
    setPanel('list', open);
    if (open) setPanel('bar', false);
  }

  els.barBtn.addEventListener('click', () => toggleBar());
  els.listBtn.addEventListener('click', () => toggleList());
  document.querySelectorAll('[data-close]').forEach((b) => {
    b.addEventListener('click', () => setPanel(b.dataset.close === 'barPanel' ? 'bar' : 'list', false));
  });

  // --- transport --------------------------------------------------------
  els.playBtn.addEventListener('click', () => handlers.onPlay());
  $('prevBtn').addEventListener('click', () => handlers.onPrev());
  $('nextBtn').addEventListener('click', () => handlers.onNext());
  els.vol.addEventListener('input', () => {
    const v = Number(els.vol.value);
    els.volNum.textContent = String(v);
    handlers.onVolume(v / 100);
  });
  els.autoBtn.addEventListener('click', () => {
    handlers.onAuto(!els.autoBtn.classList.contains('on'));
  });

  // --- retention controls -------------------------------------------------
  // ui owns the visual toggle state; main owns persistence and audio calls.
  const toggleState = { shuffle: false, calm: false, unlimited: false };

  els.shuffleBtn.addEventListener('click', () => handlers.onShuffle(!toggleState.shuffle));
  els.calmBtn.addEventListener('click', () => handlers.onCalm(!toggleState.calm));
  els.calmXBtn.addEventListener('click', () => handlers.onCalm(true));
  els.recBtn.addEventListener('click', () => handlers.onRecord());
  els.shareBtn.addEventListener('click', () => handlers.onShare());
  // Mouse-only by design: no tab stop, no accessible name, no tooltip.
  els.secretBtn.addEventListener('click', () => handlers.onUnlimited(!toggleState.unlimited));

  // --- help -------------------------------------------------------------
  function toggleHelp(open) {
    const on = open ?? !els.help.classList.contains('open');
    els.help.classList.toggle('open', on);
    els.help.setAttribute('aria-hidden', String(!on));
  }
  $('helpBtn').addEventListener('click', () => toggleHelp());
  $('helpClose').addEventListener('click', () => toggleHelp(false));
  els.help.addEventListener('click', (e) => { if (e.target === els.help) toggleHelp(false); });

  $('fsBtn').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  });
  $('showUi').addEventListener('click', () => toggleUI(false));

  // --- keyboard ---------------------------------------------------------
  function toggleUI(hide) {
    const hidden = hide ?? !els.ui.classList.contains('hidden');
    els.ui.classList.toggle('hidden', hidden);
    if (hidden) toast('интерфейс спрятан · <b>H</b> вернуть');
  }

  let muted = false;
  let lastVol = 72;
  function toggleMute() {
    muted = !muted;
    if (muted) {
      lastVol = Number(els.vol.value) || 72;
      els.vol.value = '0';
      els.volNum.textContent = '0';
      handlers.onVolume(0);
      toast('звук выключен · <b>M</b>');
    } else {
      els.vol.value = String(lastVol);
      els.volNum.textContent = String(lastVol);
      handlers.onVolume(lastVol / 100);
      toast('звук включён');
    }
  }

  window.addEventListener('keydown', (e) => {
    const entered = els.enter.classList.contains('gone');
    if (e.key === 'Escape') {
      toggleHelp(false);
      setPanel('bar', false);
      setPanel('list', false);
      if (els.ui.classList.contains('hidden')) toggleUI(false);
      return;
    }
    if (!entered) return;
    if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return;
    const k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); handlers.onPlay(); }
    else if (e.key === 'ArrowRight') handlers.onNext();
    else if (e.key === 'ArrowLeft') handlers.onPrev();
    else if (k === 'b') toggleBar();
    else if (k === 't') toggleList();
    else if (k === 'h') toggleUI();
    else if (k === 'm') toggleMute();
    else if (k === '?' || (e.key === '/' && e.shiftKey)) toggleHelp();
    else if (k === 'x') handlers.onCalm(true);
    else if (k === 'f') {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.();
    } else if (/^[1-9]$/.test(k)) {
      const d = DRINKS[Number(k) - 1];
      if (d) handlers.onDrink(d);
    } else if (k === '0') {
      // Drinks 11 and 12 have no key: click only.
      const d = DRINKS[9];
      if (d) handlers.onDrink(d);
    }
  });

  // --- toasts / flash ---------------------------------------------------
  function toast(html, ttl = 2600) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    els.toasts.appendChild(t);
    while (els.toasts.children.length > 3) els.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 420);
    }, ttl);
  }

  let lastFlash = '';
  function flashSection(name) {
    // Calm mode is a photosensitivity promise: no DOM flashes at all.
    if (document.documentElement.classList.contains('calm')) return;
    const word = SECTION_FLASH[name] || name.toUpperCase();
    if (word === lastFlash) return;
    lastFlash = word;
    els.sectionFlash.textContent = word;
    els.sectionFlash.classList.remove('go');
    void els.sectionFlash.offsetWidth;
    els.sectionFlash.classList.add('go');
    els.logo.classList.remove('hit');
    void els.logo.offsetWidth;
    els.logo.classList.add('hit');
    setTimeout(() => els.logo.classList.remove('hit'), 320);
  }

  // --- update -----------------------------------------------------------
  let uiClock = 0;
  let lastTrack = -1;
  let lastSection = '';
  let lastFxKey = '';
  // One clock for the whole app. The night runs 8× real time: 03:12 → 07:00
  // is ≈28.5 real minutes; getNightPhase() feeds the scene from it.
  const NIGHT_START = 3 * 3600 + 12 * 60;
  const NIGHT_END = 7 * 3600;
  const NIGHT_SPEED = 8;
  let clockSeconds = NIGHT_START;
  let lastClockUpdate = 0;

  function getNightPhase() {
    return clamp((clockSeconds - NIGHT_START) / (NIGHT_END - NIGHT_START), 0, 1);
  }

  function fmtClock(total) {
    const h = Math.floor(total / 3600) % 24;
    const m = Math.floor((total % 3600) / 60);
    const s = Math.floor(total % 60);
    return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function update(state, effects, now) {
    const tr = state.track;

    // text (cheap, every frame is fine but keep it tidy)
    if (state.trackIndex !== lastTrack) {
      lastTrack = state.trackIndex;
      els.title.textContent = tr.title;
      els.artist.textContent = tr.artist;
      els.deckTitle.textContent = tr.title;
      els.deckArtist.textContent = tr.artist;
      els.deckGenre.textContent = tr.genre;
      els.genre.textContent = tr.genre;
      els.bpm.textContent = String(tr.bpm);
      document.title = `TOTENGARNELE — ${tr.title}`;
      trackRows.forEach((row, i) => {
        row.classList.toggle('current', i === state.trackIndex);
      });
      const pal = paletteOf(tr);
      document.documentElement.style.setProperty('--accent', pal.ui);
      document.documentElement.style.setProperty('--accent2', pal.ui2);
    }

    const secName = state.section?.name || 'intro';
    if (secName !== lastSection) {
      lastSection = secName;
      els.section.textContent = SECTION_LABEL[secName] || secName;
      if (state.playing) {
        flashSection(secName);
        const msg = {
          drop: 'ДРОП · держись за бар',
          drop2: 'ВТОРОЙ ДРОП · <b>жёстче</b>',
          break: 'передышка · <b>бар открыт</b>',
          build: 'разогрев',
          outro: 'финал · следующий диджей',
        }[secName];
        if (msg) toast(msg, 2200);
      }
    }
    if (now - uiClock < 0.09) return;
    uiClock = now;

    // viz
    const level = state.level || 0;
    const t = now;
    const spectrum = state.spectrum;
    for (let i = 0; i < vizBars.length; i++) {
      let v;
      if (spectrum && spectrum.length) {
        const idx = Math.floor((i / vizBars.length) ** 1.7 * (spectrum.length * 0.7));
        v = spectrum[idx] / 255;
      } else {
        v = 0.1 + Math.abs(Math.sin(t * 2.2 + i * 0.5)) * level;
      }
      const wob = 0.7 + 0.3 * Math.sin(t * 5 + i);
      vizBars[i].style.transform = `scaleY(${clamp(0.06 + v * wob * 1.25, 0.06, 1)})`;
    }

    // clock
    const realNow = Date.now();
    if (realNow - lastClockUpdate > 500) {
      if (lastClockUpdate) clockSeconds += ((realNow - lastClockUpdate) / 1000) * NIGHT_SPEED;
      lastClockUpdate = realNow;
      els.clock.textContent = fmtClock(clockSeconds);
    }

    els.live.classList.toggle('off', !state.playing);
    const total = totalBars(tr);
    if (els.arrangeFill && total) {
      els.arrangeFill.style.width = `${Math.min(100, (state.bar / total) * 100)}%`;
    }

    // active effects
    const active = effects.progress(now);
    const fxKey = active.map((a) => a.drink.id).sort().join(',');
    if (fxKey !== lastFxKey) {
      lastFxKey = fxKey;
      els.fxStack.innerHTML = active
        .map(
          (a) =>
            `<div class="fx-chip" data-fx="${a.drink.id}" style="--c:${a.drink.color}">
               <span class="fx-label"><b>${a.drink.name}</b> · ${(a.remaining / 1000).toFixed(0)}с</span>
               <div class="fx-bar"><i style="width:${a.left * 100}%"></i></div>
             </div>`
        )
        .join('');
    } else {
      active.forEach((a) => {
        const chip = els.fxStack.querySelector(`[data-fx="${a.drink.id}"]`);
        if (!chip) return;
        const label = chip.querySelector('.fx-label');
        if (label) label.innerHTML = `<b>${a.drink.name}</b> · ${(a.remaining / 1000).toFixed(0)}с`;
        const bar = chip.querySelector('.fx-bar i');
        if (bar) bar.style.width = `${a.left * 100}%`;
      });
    }

    // drinks
    for (const drink of DRINKS) {
      const ui = drinkEls.get(drink.id);
      const act = active.find((a) => a.drink.id === drink.id);
      const cd = effects.cooldownLeft(drink, now);
      const can = effects.canDrink(drink, now);
      ui.btn.classList.toggle('active', !!act);
      ui.btn.classList.toggle('disabled', !can.ok);
      if (act) {
        ui.timer.style.width = `${act.left * 100}%`;
        ui.meta.textContent = `АКТИВЕН ${Math.ceil(act.remaining / 1000)} С`;
      } else if (cd > 0) {
        ui.timer.style.width = `${(1 - cd / drink.cd) * 100}%`;
        ui.meta.textContent = `ОСТЫВАЕТ ${Math.ceil(cd / 1000)} С`;
      } else {
        ui.timer.style.width = '0%';
        ui.meta.textContent = `${(drink.dur / 1000) | 0} СЕК`;
      }
    }
  }

  function setPlaying(playing) {
    els.playBtn.classList.toggle('paused', !playing);
    els.playBtn.title = playing ? 'Пауза (Space)' : 'Продолжить (Space)';
    els.live.classList.toggle('off', !playing);
  }

  function setAuto(on) {
    els.autoBtn.classList.toggle('on', on);
    els.autoBtn.textContent = on ? 'AUTO ON' : 'AUTO OFF';
  }

  function setShuffle(on) {
    toggleState.shuffle = !!on;
    els.shuffleBtn.classList.toggle('on', on);
  }

  function setCalm(on) {
    toggleState.calm = !!on;
    els.calmBtn.classList.toggle('on', on);
    els.calmXBtn.classList.toggle('on', on);
  }

  function setUnlimited(on) {
    toggleState.unlimited = !!on;
    els.barLimit.textContent = on ? '∞ БЕЗ ЛИМИТА' : 'макс. 3 эффекта';
    els.secretBtn.classList.toggle('on', on);
    els.secretBtn.textContent = on ? '∞' : '';
  }

  let nextTitle = '';
  function setNext(title) {
    if (title === nextTitle) return;
    nextTitle = title;
    els.next.textContent = title ? `СЛЕДУЮЩИЙ: ${title}` : '';
  }

  let recSecond = -1;
  function setRecording(on, ms = 0) {
    els.recBtn.classList.toggle('on', on);
    if (!on) {
      els.recBtn.textContent = 'ЗАПИСЬ';
      recSecond = -1;
      return;
    }
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec === recSecond) return;
    recSecond = sec;
    els.recBtn.textContent = `● REC ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function setLoading(pct) {
    const el = $('loadPct');
    if (el) el.textContent = `${Math.round(pct * 100)}%`;
    if (pct >= 1) $('loading')?.classList.add('done');
  }

  function setCrowd(n) {
    if (els.crowdCount) els.crowdCount.textContent = String(n);
  }

  function enterDone() {
    els.enter.classList.add('gone');
    els.ui.classList.remove('hidden');
  }

  return {
    update,
    toast,
    flashSection,
    setPlaying,
    setAuto,
    setShuffle,
    setCalm,
    setUnlimited,
    setNext,
    setRecording,
    getNightPhase,
    setLoading,
    setCrowd,
    enterDone,
    toggleBar,
    toggleList,
  };
}
