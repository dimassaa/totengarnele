# Rave v2 — plan (rev 3)

Owner: implement items 1–6 minus tutorial/mobile, plus git, 4 new drinks, and a secret button that removes the 3-drink cap. Parallel subagents via `subagent-orchestration`.

## Rulings

- **R1 — git.** Base `a815e44` on `main`; integration `rave-v2`. **Commit the plan first**, then create sibling worktrees (`/home/dimass/opencode/57-a1`, `-b`, `-c`, `-d`, `-e1`, `-a2a`, `-a2b`, `-e2`) from `rave-v2`. Worktrees have no `node_modules`; implementers use only `node --check` / `node --test`; the controller builds, browser-tests, merges into `rave-v2`. No push; no merge to `main` without explicit approval. One commit per task on its branch, fix commits on the same branch, one integration docs commit. Briefs/plan paths are absolute in dispatches; reports live in the main `.agent-scratch` (scratch by design).
- **R2 — tests:** Node built-in `node:test`, no dependency.
- **R3 — models:** no pin; subagents inherit the session model.
- **R4 — item 5:** mixtape, seed/share, night, guest-DJ markers. Second room deferred.
- **R5 — item 6:** worklet, tests, PWA. Sprite atlas deferred.
- **R6 — no listening:** kick acceptance uses numeric thresholds + owner solo A/B.
- **R7 — parallel plan:** A1, B, C, D, E1 in parallel from `rave-v2`. A2a after A1 merge; A2b after A2a; E2 after A2b + E1; C2 after C merge (scene-only; parallel with A2a/A2b/E2). B's 12-card/secret acceptance is re-checked by the controller **after E1 merge** (B guards); shuffle/seed after A2b.
- **R8 — bar:** 4 drinks (total 12), hidden button removes max-3; cooldowns remain. Split: E1 = drinks + manager; E2 = engine audio coupling.
- **R9 — no mobile/tutorial.**
- **R11 — owner addendum (visual).** Task C2 after C: 7 mini screens with per-track unique animations, expanded DJ desk gear, more animated props. Scene-only; parallel with A2a/A2b/E2; no UI/audio.
- **R12 — screens.** 7 panels, 8 generators, unique per track, low-res offscreen; scene draw ≤ base +1.5 ms at 1600×900.
- **R10 — docs:** one controller docs commit at integration updates README (12 drinks, keys, unlimited) and IMPROVEMENTS (deferrals/risks).

## User feedback

> удар жестковат, как будто кто то постоянно глухо стучит по чему то

Both dull and harsh. Review findings folded in.

## Tasks

### A1 — Kick + mix

Files: `src/audio/engine.js`, `tracks.js`, `samples.js`, `public/samples/*`.

1. Click band-pass ≈2–6 kHz, 3–8 ms, peak **−3…−6 dB relative to body peak** (not parity), no >7 kHz harshness.
2. Body: pitch sweep **≤2.5×** fundamental over ≤60 ms; second triangle ≤0.12 gain and/or HP; body drive **≤4**; decay ≤0.32 s. **150–400 Hz band energy ≤ body-band energy −6 dB** in a solo capture (numeric acceptance).
3. Sample sub layer LP 120–160 Hz, gain 0.2–0.3, max 0.30 s. Add `baseHz` to the bank meta (measured `kick909≈38.5 Hz`, `kick808≈50.0 Hz`) and tune via playbackRate; no invented rates. A high-passed 25–30 ms slice may be the beater.
4. Tuning: use the existing per-track `kickStyle.pitch` 38–50 Hz; document mapping; do not force 45–70.
5. Master: remove/bypass master tape (1.18→1.08 is a no-op); compressor attack ≥10 ms; if the beater pumps the 1 ms limiter, lower the kick send/threshold; solo peak ≤−3 dBFS.
6. Sidechain low-shelf ≈110 Hz −4…−6 dB, back in ≈0.1 s; full-band duck floor ≥0.55.
7. Rumble only via a dedicated LP 180 Hz reverb/return that bypasses `revHP` and `duck`; low gain or omit.
8. Claps/toms round-robin by gain/rate per bar; hats already random.
9. `setSoloKick(on)` mutes `bedGain`, music/returns and restores exactly.
10. Keep fallback/arrangement/drinks.

### A2a — Gap, release, transition

Files: `src/audio/engine.js`, `tracks.js`.

1. **Pre-drop 1/8 gap** must silence both the music bus **and the kick bus** (gabber/breakbeat have step-15 kicks). Add a kick gate or skip those steps; the fill ends before it, the gap is fully silent, and the impact/crash lands on the next bar line — not inside the gap.
2. **Release**: bars 5–6 of first drop (index 4–5) = kick/hats/clap only; no bass/acid/lead; section stays `drop`.
3. **Transition lives in `applyTrack()`** (the shared seam for auto-advance, `select`, next/prev), not in `next()`: last outro bar opens the filter + delay/reverb tail; new intro gets the impact. `next()` only chooses the index.
4. No UI.

### A2b — Hooks, variation, seed/order, worklet

Files: `src/audio/engine.js`, `tracks.js`, `public/clock-worklet.js`.

1. 13 hooks, **16-char** patterns, distinct voice, nonzero gain, play in drop2, differ from lead.
2. Seeded micro-timing ±2–4 ms (kick on grid), ghost claps, per-bar fills; keep acid mutation.
3. Order API: `order` is an array of **TRACKS indices**; `select(i)` takes a TRACKS index; manual select **syncs the cursor** to that track's position; next/prev/auto-advance walk the order and **wrap**; invalid `setOrder` returns false, no corruption. `setSeed/getSeed/getOrder/getSetState`. `?track=` is a TRACKS index (parsed by B).
4. Worklet `public/clock-worklet.js` posts every **1024 frames**; `?noworklet`/`audio.useWorklet=false` fallback; no double-drive.
5. No UI; no URL parsing (B).

### B — UX, bar UI, secret, retention

Files: `src/ui.js`, `src/main.js`, `index.html`, `src/style.css`, `src/recorder.js`.

1. Shuffle/next-up using `audio.setOrder` when present; else manual fallback; persist.
2. Persist volume/track/auto/shuffle/calm/unlimited/seed/order; restore after enter; invalid JSON ignored.
3. Calm/panic: `scene.calm`, `.calm`, persist; B hides DOM `.section-flash`/`.enter-strobe` and zeroes `fx.strobe/shake`; C owns canvas.
4. Mixtape recorder 5 min, download webm.
5. **Parse/validate `?seed&order&track` in main** (B), apply after enter via A2b API; copy/share link.
6. **One clock** (existing `clockSeconds`), 8×, `getNightPhase()`; main sets `scene.nightPhase`.
7. Guest DJ toast every 5th track; document title.
8. **12 drinks**: grid scrolls, keys 1–9/0, 11–12 click; fx stack scrolls/collapses; footer `макс. 3` vs `∞`.
9. **Secret**: a 10–14 px **mouse-only** dot (`tabindex="-1" aria-hidden="true"`, no label/title, opacity ≈0.08, hover glow) in the bar footer; toggles `effects.setUnlimited` (guarded), persists `tg.unlimited`, toast, red `∞`. Not a normal control.
10. PWA manifest link + guarded PROD dynamic import.
11. No tutorial/mobile.

**Acceptance split:** B's code review checks UI wiring; the controller verifies 12 cards/secret/unlimited **after E1** and shuffle/seed **after A2b**.

### C — Night, pyro, calm

Files: `src/scene/scene.js`, `postfx.js`.

Defaults `nightPhase`/`calm`; cool→warm dawn; 2–3 pyro jets ≤240 particles; calm suppresses lasers/canvas flash/confetti/pyro and reduces shake; crowd/LED animate. No UI/audio.

### C2 — Mini screens, DJ gear, extra props (owner addendum)

Files: `src/scene/scene.js` (optional `palettes.js`).

1. **7 mini screens** (much smaller than the main LED): two flanking the stage, two on the booth, one above the bar, one on the speaker stack, one on the truss. Bezel/glow/`CH 0N`/blinking dot; low-res offscreen (~72×40). 8 generators (equalizer, rings, tunnel, scope/Lissajous, glyph rain, eye, radar, waveform) mapped so all 13 tracks produce unique combinations; animate from step/level/kick/palette.
2. **DJ desk**: 4 decks or 2 decks+2 CDJs, 4-channel mixer, laptop waveform, 16-pad drum machine, FX unit, rack, spinning fan, headphones, cup, cables; animate platters/pads/faders/laptop/fan.
3. **More props**: camera drone circling above the crowd with a blinking light; disco ball with rotating dots; 2–3 swaying lamps; `TOTENGARNELE` neon/banner; a shrimp on the bar. At least four new animated props; no duplicate pyro.
4. Read `nightPhase`/`calm`; calm disables strobe-like flashes. No per-prop shadowBlur; cap particles.
5. No UI/audio/drinks.

Acceptance: two tracks show different mini animations; DJ desk crop; drone/disco; perf ≤ +1.5 ms; build.

### D — Tests + PWA

Files: `test/**`, `package.json` (script), `public/manifest.webmanifest`, `sw.js`, `icon*`, `src/pwa.js`.

1. `node:test` invariants: 13 tracks; pattern fields length **0 or 16**; note grids 16; arrangements; `sectionForBar`; `degreeToMidi`; no NaN; tracks DOM-free; hooks if present are 16.
2. PWA: manifest; SW versioned; **precache each URL with individual `.add().catch()`** (so `/clock-worklet.js` absent at D's branch does not fail install); runtime cache for hashed assets; navigation fallback; skip dev paths; cleanup; `registerPwa()` PROD-only.
3. Icons 192/512 + SVG. No index/main edits.

### E1 — Drinks + unlimited manager (parallel)

Files: `src/scene/drinks.js` only.

1. 4 new drinks (12 total), unique visual profiles from existing uniforms (suggest: fairy/absinthe, blood, glass, void); durations/cooldowns/colors distinct; no shader changes.
2. `unlimited=false`, `setUnlimited(on)`; no eviction at 3 when on; cooldowns unchanged.
3. **Clamp every uniform** in `update()` (including grain/hue/shakeX/Y) before enabling unlimited; strobe ≤0.2. No audio coupling (E2).

### E2 — New-drink audio coupling (after A2b+E1)

Files: `src/audio/engine.js`.

Add `has('<new-id>')` cases in `setDrinkFx` for the four new drinks (cutoff/chorus/delay/shelf/glitch), same clamp/restore. Keep old 8. No UI/drinks edits.

## Preflight

| Pair | Shared | Rule |
|---|---|---|
| A1/A2a/A2b/E2 | engine.js | serial A1→A2a→A2b→E2 |
| A1 etc ↔ E1 | drinks.js | E1 parallel; no overlap |
| B ↔ E1 | DRINKS/setUnlimited | B guards; post-E1 controller checks |
| B ↔ A2b | seed/order | post-A2b checks |
| B ↔ C | scene.calm/nightPhase; DOM/CANVAS flash | split explicit |
| B ↔ D | pwa.js/manifest | D creates, B imports/links |
| D ↔ A2b | worklet | SW per-URL catch |
| All | builds/servers | controller only |

## Verification

Build; `npm test`; browser; kick solo thresholds; gap/release/transition; hooks/seed/order/worklet; 12 drinks/secret/unlimited on/off/persist; calm; recorder; link; night/pyro screenshots; PWA manifest/SW/offline. Final review.

## Commit list

Plan commit → A1 → A2a → A2b → B → C → D → E1 → E2 → C2 → integration docs/final fixes. No main/push.
