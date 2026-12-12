# TOTENGARNELE

A shrimp rave in the browser: 16 procedural tracks, 12 shots that change the screen and the sound, 7 mini screens mirroring the main LED frame, and several hundred dancing shrimp.

![The TOTENGARNELE club mid-drop](docs/shot-club.jpg)

## What it is

A basement club that lives in one tab. The music is synthesized on the spot, the drums are assembled from MIT/CC0 one-shots, the graphics are drawn on Canvas 2D, and the bar effects run through a WebGL shader. Everything works offline after the first load and installs as a PWA.

- **16 tracks**: hard techno, acid, schranz, gabber, industrial, hard trance, psy, electro, minimal, breakbeat, dark disco, hardcore, hardstyle, hard groove, jungle, progressive trance. Each has its own BPM, key, groove, arrangement, hook and palette.
- **12 drinks** and a hidden button that removes the 3-effect limit. Every shot changes both the picture and the music.
- **7 mini screens** (CH 01–07): each shows the same frame as the main LED, with its own crop and zoom. In text mode every panel shows the full frame so the word fits.
- **~600 shrimp** in the room: 256 px sprites, glasses, glowsticks, phones, a mosh pit, surfers.
- **A bar, a DJ booth, a drone, a disco ball, lasers, smoke, pyro on drops, and sunrise by 07:00.**

> [!WARNING]
> Flashes, strobes and loud sound. If flashing light makes you uncomfortable or can trigger a seizure, do not enter. The `CALM` / `X` button removes flashes, lasers and pyro without leaving the club. More than three effects at once is only available through the secret button; it is a deliberately extreme mode.

## Tech stack

- Vanilla ES modules and Vite 8; no UI framework.
- Canvas 2D for the club, crowd, LED wall and sprites.
- Web Audio API for synthesis, samples, buses, sends and the 16th-note clock; AudioWorklet in background tabs with a `setInterval` fallback.
- WebGL 1 fragment shader for the bar post-effects.
- PWA: manifest, service worker, offline shell and generated PNG icons.
- Node.js 20.19+ (or 22.12+) for the dev server and `node:test`.

## Run

You need Node.js 20.19+ (or 22.12+) and a browser with Web Audio and WebGL.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npm run preview    # static dist/, PWA registers only here
npm test           # node:test, track invariants + locale guard
```

`dist/` is plain static output. There are no external CDNs: the fonts and the drum bank live in `public/`, and the audio and scene are generated at runtime.

## Controls

| Key | Action |
| --- | --- |
| `Space` | pause / resume |
| `←` / `→` | previous / next track |
| `B` | bar menu |
| `T` | playlist |
| `1`–`9`, `0` | shots 1–10; 11–12 by click |
| `M` | mute / unmute |
| `H` | hide the interface |
| `F` | fullscreen |
| `X` | calm / panic |
| `?` | help |
| `Esc` | close panels |

On the deck: `SHUFFLE`, `CALM`, `X`, `REC` (a 5-minute mixtape in `.webm`), `AUTO`. The set link is in the playlist footer. Click the bar counter to open the menu; click the DJ to queue the next track.

## Bar

| Shot | Effect | Duration |
| --- | --- | --- |
| NEON SHOT | colours ride in circles, chorus | 16 s |
| DOUBLE DOSE | double vision, RGB, chorus | 15 s |
| ACID | warp, waves, 2.6 kHz filter, delay | 20 s |
| MOON DUST | glow, smoke, grain, long delay | 18 s |
| ENERGY | beat-synced flashes, brightness, shelf | 14 s |
| DARK MATTER | inversion, low-pass, delay | 15 s |
| GLITCH | pixels, slices, gate stutter | 13 s |
| KALEIDOSCOPE | mandala, chorus, delay | 17 s |
| GREEN FAIRY | partial mandala, green shift, 5 kHz filter | 21 s |
| SHRIMP BLOOD | red tint, kick-timed strobe, 3.2 kHz filter | 18 s |
| GLASS GREY | ghost, pixels, scanlines, 9 kHz filter | 16 s |
| BLACK HOLE | inversion, slices, vignette, 700 Hz filter | 15 s |

**The secret button** is a nearly invisible dot (opacity 0.08) in the bottom-right corner of the bar menu footer. It appears on hover; clicking it lifts the 3-active-effect cap, shows `∞ NO LIMIT`, and persists after a reload. Cooldowns remain; only the count is uncapped. Turning it off immediately leaves the 3 newest effects.

![The bar, 12 drinks and the secret mode](docs/shot-acid.jpg)

## Tracks

| # | Track / artist | Genre | BPM |
| --- | --- | --- | --- |
| 01 | MEAT GRINDER / DJ SHRIMP | Hard Techno | 152 |
| 02 | ACID TRIP / MOLLUSK-303 | Acid Techno | 142 |
| 03 | SCHRANZ SLAUGHTER / CARAPACE | Schranz | 158 |
| 04 | GABBER SHRIMP / KRILL BRIGADE | Gabber | 178 |
| 05 | TOTENTANZ / HYDRA | Industrial | 146 |
| 06 | TRANCE HYPNOSIS / DJ AQUARIUM | Hard Trance | 150 |
| 07 | PSYCHO AQUARIUM / SHRIMP SHAMAN | Psytrance | 146 |
| 08 | ELECTRO KRILL / ROBO CRAB | Electro | 132 |
| 09 | MINIMAL MONOLITH / SILENT CRAB | Minimal | 128 |
| 10 | BREAKBEAT BUNKER / BROKEN TAIL | Breakbeat | 140 |
| 11 | DARK DISCO / COUNT SQUID | Dark Disco | 124 |
| 12 | FINAL HELL / SHRIMP CHOIR | Hardcore | 170 |
| 13 | HARDSTYLE TIDE / TIDE BRIGADE | Hardstyle | 155 |
| 14 | DUST PUMP / GROOVE SHRIMP | Hard Groove | 146 |
| 15 | SHRIMP JUNGLE / KRILL COMMANDO | Jungle | 168 |
| 16 | COLD DAWN / AURORA SHRIMP | Progressive Trance | 136 |

Structure: intro → build → drop → break → build → drop2 → outro, with per-track bar counts and release windows since v4. Inside are 16-step patterns, swing, ghost notes, fills, acid mutations every 4 bars, and per-track phrase movement: a `prog` offset transposes the pitched layers in key every four bars, and drop2 lifts lead and hook by two scale degrees; the hook itself is a separate voice that by default enters only in drop2. Order can be shuffled; seed/order replay via `?seed=&order=&track=`.

## How it works

**Sound.** `src/audio/engine.js` is a lookahead scheduler; steps are tied to `AudioContext.currentTime`, so the lights, mini screens and shrimp read the same grid. Kick: a short body ≤0.32 s, an audible beater around −4…−6 dB below the body, a sample sub layer below 140 Hz, tuned to the key. Drums are a hybrid of synthesis and 25 one-shots from `rave-kit.wav` (808, 909-style, VCSL percussion). The chain includes a sidechain shelf at 110 Hz, a separate kick rumble, a master compressor/limiter, a reverb with pre-delay and EQ, and a ping-pong delay. The arrangement filter closes on builds, the gate cuts the last two beats, and the drop opens the filter over 0.4 s; track transitions use filter/echo and an impact. A background tab uses `clock-worklet.js` (a post every 1024 frames) or the `setInterval` fallback with `?noworklet`. Each track also carries a six-field `groove` (ghost hats, ghost claps, ghost percussion, ride, send space, human micro-timing), so the drums breathe by genre.

**Old-track individuality.** The 13 original tracks each have their own arrangement and hook (plus a second `hookB` for drop2), and a distinct combination of bass, drum, timbre and FX choices; some still share a bass cell or a send profile. The engine exposes the switches that make this data-driven — per-track `release` and `hookIn`/`leadIn`, separate hook/lead octaves, per-track `lift`, break overrides (`brk`), pad phrase shift, `wave`/`detune`/`voices` on bass, acid, lead, stab and pad, a real reverse-bass envelope, engine-side hat/openhat/clap sample overrides, and `fx.rev`/`fx.del` send levels.

**Scene.** `src/scene/scene.js` is an industrial basement: an LED wall, 7 mini screens (CH 01–07) mirroring the main LED frame with their own crop and zoom (no separate generators; in text mode all panels show the full frame so the word fits), two decks and two CDJs, a 4-channel mixer, a drum machine, an FX rack, a laptop, a fan, a drone, a disco ball, swinging lamps, a neon banner and a shrimp at the bar. Shrimp sprites: 12 colours × 6 poses, 256 px bodies, with glasses/glowsticks as separate 4× overlays on per-pose anchors. The night turns to dawn by 07:00; drops fire pyro/CO₂, and `calm` removes lasers, flashes and pyro. DUST PUMP, SHRIMP JUNGLE and COLD DAWN own the `dust`, `jungle` and `dawn` LED modes, so their mini screens are not reused from older tracks.

**Effects.** `src/scene/postfx.js` is one WebGL shader: warp, wobble, RGB split, ghost, kaleidoscope, pixelate, slice, hue/contrast/tint, scanlines, noise, strobe, vignette. `src/scene/drinks.js` fades parameters in and out and enforces the limit/cooldowns. `audio.setDrinkFx()` drives the music filter, chorus, delay and glitch gate in parallel.

**Interface.** `src/ui.js`/`src/main.js`: 12 cards, the hidden secret, shuffle/next-up, persistence in `localStorage`, a night clock (8×, 03:12→07:00 ≈ 28.5 min), the recorder, the set link, and a guest DJ. `src/pwa.js` + `public/sw.js` provide the offline shell, manifest and icons; `test/tracks.test.js` holds the track invariants, and `test/locale.test.js` guards the shipped files against Cyrillic.

![Mini screens mirroring the main LED: rings and the full text frame](docs/shot-minis.jpg)

## Debug

- `?sharp` — do not lower the post-processing resolution on slow WebGL.
- `?nofx` — no WebGL post pass.
- `?noworklet` — force `setInterval` instead of AudioWorklet.
- `?seed=<n>&order=<0,1,...>&track=<n>` — a reproducible set.
- `window.__rave` — `audio`, `scene`, `effects`, `perf`. Kick solo: `__rave.audio.setSoloKick(true)` / `false`.

## Verification

- `npm test` — 18/18 on Node 26; `npx vite build` builds.
- PWA: preview, manifest 200, SW active, `rave-v3-6` + runtime caches, and an offline reload works after the preview is stopped.
- Browser (Chrome, 1600×900 / 1280×577 / 390×844 for entry): 12 cards, the `∞` secret, 4–6 simultaneous effects, chip scrolling, calm, recorder → “mixtape saved”, night clock, track title, shuffle, seed/order/link, `?noworklet` fallback; the 7 mini screens mirror the main LED on tracks 0 (rings) and 3 (mascot) at 1600×900 and 1280×720.
- Audio via `MediaRecorder`: drop −16.5 LUFS, peak −2.8 dB; kick solo peak −3.9, 150–400 Hz 9.8 dB below the low end, 2–6 kHz −41 dB, above 7 kHz −50 dB; the build→drop gap is visible in the waveform; `setSoloKick` mutes the room and the returns.
- Scene: ~4.8 ms per 1600×900 draw in headless software; the post pass costs ~84 ms in software (20 FPS), and it is cheap on a real GPU. The numbers come from headless, not from the target GPU.

## Limits

- **Not checked by ear.** The mix was tuned by measurements and samples; the kick is about 3.5 dB quieter than before. A/B: `setSoloKick(true)` and the volume; if it sounds thin, raise `KICK_BODY`, not the click.
- **12 effects / unlimited** — an extreme mode: photosensitivity and performance are the user's responsibility; `CALM` is mandatory.
- **Mobile layout and tutorial** — out of scope; mobile portrait only crops the scene.
- **The second room and the sprite atlas** are deferred.
- **The PWA cache** is versioned by hand (`rave-v3-6`); bump it after a deploy or the offline shell stays stale.
- **Tests** — track invariants and the locale guard; there are no end-to-end or audio tests, and the browser is checked manually.

## Structure

```
index.html               HUD, bar, playlist, entry markup
src/main.js              boot, render loop, module wiring
src/ui.js                HUD, 12 drinks, secret, recorder UI, clock
src/recorder.js          MediaRecorder → webm
src/pwa.js               SW registration (production)
src/audio/tracks.js      16 presets, hooks, arrangements
src/audio/engine.js      synthesis, sampler, sequencer, seed/order, mixer
src/audio/samples.js     drum bank loading
src/scene/scene.js       club, crowd, 7 mini screens, gear, light
src/scene/shrimp.js      256 px bodies + overlays
src/scene/postfx.js      WebGL effects
src/scene/drinks.js      12 shots, limit/unlimited
src/scene/palettes.js    palettes
public/samples/          rave-kit.wav/.json + licenses
public/clock-worklet.js  audio clock for the background
public/sw.js, manifest   PWA
test/tracks.test.js      node:test
test/locale.test.js      Cyrillic guard
docs/                    screenshots
LICENSE                  MIT
```


## License

MIT © 2026 [dimassaa](https://github.com/dimassaa). See [`LICENSE`](LICENSE).

The Unbounded and JetBrains Mono fonts are SIL OFL 1.1 (`public/fonts/OFL-*.txt`). The drum one-shots are FluidR3 (MIT, Frank Wen), HS-TR-808 (MIT, HammerSound) and VCSL (CC0); texts and attribution are in `public/samples/LICENSES/`.
