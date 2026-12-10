# Rave v2 — plan

Owner request: implement items 1–6 from the previous review, excluding the tutorial and phone layout. Explicitly asked for parallel subagents and the `subagent-orchestration` skill.

## Rulings (recorded up front)

- **R1 — no git.** The workspace is not a git repository and AGENTS.md forbids initializing one unless asked. The owner asked for orchestration, not commits. Therefore: no branches, no worktrees, no commits. Isolation comes from **disjoint file ownership** plus a base snapshot at `/tmp/rave-v2-base` for diffs. The "one task, one commit" rule is N/A; this is recorded in the ledger and the final report.
- **R2 — no test framework.** The project has none. The owner explicitly asked for tests (item 6). Use Node's built-in `node:test` runner with `npm test`; no third-party dependency. This is an owner-approved exception to the skill's NEEDS_CONTEXT rule.
- **R3 — no model pin.** The user did not pin a model. The harness instruction says not to set a model unless asked, so subagents inherit the session model (`opencode-go/deepseek-v4.1-flash`). Recorded; no silent upgrade.
- **R4 — item 5 scope.** Implement: mixtape recorder, seed/share link, night progression, guest-DJ markers. **Second room is deferred** — it is a multi-day scene/audio feature, not a slice. Recorded in IMPROVEMENTS.md.
- **R5 — item 6 scope.** Implement AudioWorklet clock, Node tests, PWA/offline. Sprite atlas is deferred (same pixels, only fewer canvas objects; not user-visible). Recorded.
- **R6 — no reference listening.** The controller cannot hear. The kick complaint is the primary evidence; acceptance includes measurable click/body ratios and a kick-solo debug API, not a subjective claim.
- **R7 — parallel tasks.** A1/A2 are sequential (same files). B/C/D run in parallel with A1; A2 runs after A1 review. Reviews are read-only and run per task.

## User feedback (binding)

> удар жестковат, как будто кто то постоянно глухо стучит по чему то

Diagnosis from the current code: the kick is a long synth body plus a **sample layer low-passed at 2.8 kHz and played on every beat**, with a soft click, full-band ducking, a 4 ms compressor attack and master tape saturation. The result is a repeated low-mid thud with no beater. The fix must be click-forward, shorter, tuned, and must stop the bass from masking 60–120 Hz.

## Tasks

### A1 — Kick redesign + production mix (items 1, 3)

Files owned: `src/audio/engine.js`, `src/audio/tracks.js`, `src/audio/samples.js`, `public/samples/*` if a new slice is needed.

Required behavior:
1. The kick has an audible beater: a **short high-passed transient** (2.5–6 kHz, 3–8 ms) plus a fast pitch envelope. The body decays in **≤0.32 s**. No sample tail longer than 0.35 s.
2. The sample layer is **sub-only**: low-pass ≈120–160 Hz, gain ≈0.2–0.3, so it adds weight and no dull midrange. A second high-passed slice of the same sample may provide the beater.
3. The kick fundamental is tuned to the track: derive a per-track `kickHz` from the root (document the mapping), and pitch the sample via playbackRate. Two variants (normal/accent) alternate by bar or step.
4. Master chain: compressor attack **≥10 ms** (let the transient through), tape drive **≤1.08**, limiter unchanged.
5. **Sidechain low-shelf** on the music bus: −4…−6 dB at ≈110 Hz ramping back in ≈0.1 s on every kick. Reduce the full-band duck floor to ≥0.55.
6. **Kick rumble**: a low-gain kick → low-pass ≈180 Hz → short reverb return, sidechained/level-safe. It must not add mud; the controller measures and may ask to cut it.
7. **Round-robin**: hats/claps/perc vary by at least gain and playback rate deterministically per step; the same sample must not repeat identically every bar. Add a second hat sample if the bank already has one.
8. Add `audio.setSoloKick(on)` debug API (kick + nothing else) for A/B listening by the owner.
9. Keep the sample licensing and fallback intact. No UI/scene edits.

Acceptance: production build; captured kick has clear >2 kHz transient energy, fundamental in 45–70 Hz, no clipping; `setSoloKick` works.

### A2 — Arrangement, hooks, transitions, seed/order, AudioWorklet (items 2, 6a)

Files owned: `src/audio/engine.js`, `src/audio/tracks.js`, new `src/audio/arrange.js` (optional), `src/audio/clock-worklet.js` or `public/`, `public/`.

Required behavior:
1. **Pre-drop**: last bar of build has a snare roll and a **1/8-note gap** before the drop; the drop impact lands in the gap. Use a master/kick gate or pattern, do not rely on luck.
2. **Release**: bars 4–5 of the first drop are lighter (kick + hats + clap, no bass/acid; or a filter) so the drop breathes. State stays `drop`; the UI does not change.
3. **DJ transition**: on auto-advance, the last 1–2 beats of the outro open the section filter, throw the delay, and cut to the new intro with the impact; no unprocessed hard cut.
4. **Hooks**: every track gets a `hook` pattern (4–16 steps) and a distinctive voice (detuned saw / hoover-ish formant / pluck / rave stab). It plays in drop2 (and optionally the break). The hook must be audible and track-specific.
5. **Variation**: seeded micro-timing (±2–4 ms) on hats/perc, ghost claps, and per-bar fill variation. Keep the existing acid mutation.
6. **Seed/order API** for the UI: `audio.setSeed(n)`, `audio.getSeed()`, `audio.setOrder(indices)`, `audio.getOrder()`, `audio.getSetState()` returning `{seed, order, trackIndex}`. Auto-advance uses the order; the RNG is seeded so acid/hat variation is reproducible.
7. **AudioWorklet clock**: a minimal processor posts ticks from the audio thread; the engine uses it when available, falls back to `setInterval`. Background playback must still work. No new dependencies.
8. Update `tracks.js` with hooks/arrangement tweaks; keep all existing exports.

Acceptance: build; a captured build→drop shows a measurable gap and impact; `setSeed` reproduces acid notes after the same number of mutations; worklet loads in Chrome; fallback works when disabled.

### B — UX + retention (item 4, 5 UI)

Files owned: `src/ui.js`, `src/main.js`, `index.html`, `src/style.css`, new `src/recorder.js`.

Required behavior:
1. **Shuffle / queue / next-up**: deck toggle for shuffle; the next 1–2 tracks visible; uses `audio.setOrder` when available, otherwise sequential. Persists.
2. **Persistence**: volume, track, auto, shuffle, reduced-flash in `localStorage`; restore after enter.
3. **Reduced flashes / panic**: a visible toggle (help/status) sets `scene.calm = true` and a `calm` class; suppress section flash/strobes/lasers/pyro (C reads the flag). A one-click "PANIC" action. Not a tutorial.
4. **Mixtape recorder**: a deck action records the master for 5 minutes via MediaRecorder (MediaStreamDestination from `audio.master`), shows elapsed time, stops and downloads `.webm` with track/time in the name. No server.
5. **Set share**: "ПОДЕЛИТЬСЯ СЕТОМ" copies a URL with `?seed=&order=&track=`; on load applies it via A2's API (guarded). A toast confirms.
6. **Night clock**: the club clock advances faster than real time (≈8×, ~28 min to 07:00), exposed to `scene.nightPhase` (0..1) from main; document the mapping. Update `document.title` with the current track for background tabs.
7. **Guest DJ markers**: every ~20 min or every 5th track, show a "GUEST DJ" toast with a name; no musical change beyond the normal set.
8. No tutorial, no mobile layout changes. Do not touch `src/audio/**` or `src/scene/**`. Add the PWA registration call to `main.js` (dynamic import of `./pwa.js`, PROD only) and the manifest link to `index.html`.
9. Keyboard: keep existing; add `R` for record? Only if it does not conflict.

Acceptance: headless browser: shuffle changes order; reload restores volume/track; panic kills flashes; recording produces a downloadable blob; `?seed` restores the set; title updates; no console errors.

### C — Night, pyro, calm (item 5 visuals)

Files owned: `src/scene/scene.js`, `src/scene/postfx.js`.

Required behavior:
1. Read `this.nightPhase` (0..1, default 0.12) and `this.calm` (default false) each frame.
2. **Night→dawn**: at low phase, cool/blue fog and dim; at high phase, warm sunrise light through the exit/right wall, slowly brighter; blend with the track palette. No palette rewrite.
3. **Pyro/CO2**: 2–3 stage jets fire on drops (`dropFlash` or section change), with particles that rise/fall and fade; cap N; disabled when `calm`. No performance cliff.
4. **Calm**: no lasers, no strobe flashes, no section white flash, reduced confetti/motion. The scene must still animate.
5. Keep the current composition; no UI/audio edits.

Acceptance: screenshots at nightPhase 0.1 and 0.9; drop pyro visible; calm vs normal screenshot; build.

### D — Tests + PWA (item 6b)

Files owned: `test/**`, `package.json` (only scripts/deps), `public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg`, `src/pwa.js`.

Required behavior:
1. Use Node's built-in `node:test` (R2). Add `"test": "node --test"`. Tests derive from behavior: 13 tracks, valid 16-step patterns, valid arrangements, `sectionForBar` boundaries, `degreeToMidi`, no NaN. Tests must pass on the merged tree.
2. PWA: manifest (name, theme, icons, standalone), service worker with cache-first assets and network-first navigation, versioned cache cleanup, offline shell + samples. Register in production via `src/pwa.js` (`registerPwa()`), no dev registration.
3. Do not touch `src/audio/**`, `src/scene/**`, `src/ui.js`, `src/main.js`, `index.html` (B owns the registration call).
4. Provide a 192/512 icon (SVG acceptable; if not, a PNG generated locally).

Acceptance: `npm test` green; production preview shows manifest, SW registers, offline reload works; build.

## Preflight: shared files / contracts

| Pair | Shared | Ruling |
|---|---|---|
| A1 ↔ A2 | audio files | Sequential; A1 review before A2 dispatch |
| A1/A2 ↔ B | none (B only calls APIs) | Contract: `setSeed/setOrder/getSetState` optional; B guards |
| A1/A2 ↔ C | none | C uses scene flags only |
| B ↔ C | `scene.nightPhase`, `scene.calm` | B sets, C reads with defaults |
| B ↔ D | `src/pwa.js` import + manifest link | D creates; B imports dynamically, no build before both done |
| D ↔ A2 | `tracks.js` tests | Tests assert invariants, not A2's exact values; D runs no full app |
| All ↔ controller | `dist`, dev server | Implementers do not run servers or builds; controller builds and browser-tests |

## Verification

- Production build (`npx vite build`) after merge.
- `npm test`.
- Headless Chrome: enter, kick-solo A/B, shuffle/persist/panic, recorder, set link, night screenshots, pyro, calm, console clean.
- Captured 8 s drop: LUFS, peak, kick spectrum; compare to the base snapshot.
- PWA: preview 4173, manifest 200, SW registers, offline reload.
- No commits; report the absence (R1).

## Commit list

N/A — no git (R1). Deliverables are working files, a report, and the updated ledger.
