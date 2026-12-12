# Rave v4 final pass — remaining collisions, articulation, kick tail, rooms

Status: owner asked to apply the remaining v4 gaps and prepare the repo for GitHub.

## Code

### F2 — engine (`src/audio/engine.js`, `test/tracks.test.js`)

- **Per-step hook gates:** `hook.gate` / `hookB.gate`, a 16- or 32-character
  string; `.`/space mutes that step. A 32-char gate repeats over two bars
  (`(curBar % 2) * 16 + step`). No gate = current behavior.
- **Kick tail:** `kickStyle.tail` (0–0.4 s) and `kickStyle.tailGain` (0–0.16).
  A low sine at `pitch * 0.5`, low-passed, starts halfway through the body and
  decays over `tail`; default 0, A1 click/body untouched.
- **Per-track room:** precompute four synthetic IRs (1.4 / 2.2 / 2.9 / 4.2 s);
  `fx.room` 0–3 selects one in `applyTrack` (default 2 = current 2.9 s).
- **Break-slice player:** deferred; the sample bank has no licensed break loop,
  only one-shots. A slice player without a loop would be a rename, not a
  feature. Recorded in `IMPROVEMENTS.md`.
- Tests: hook gate lengths/chars, no new test count.

### F1 — data (`src/audio/tracks.js`)

- MINIMAL bass: give it a unique cell (`2:0, 6:3, 10:0, 14:7`) so it no longer
  matches HARDSTYLE's `2/6/10/14` root pulse.
- FINAL HELL / SCHRANZ FX: separate profiles (`hell rev .95/del .70`,
  `schranz .85/.80`).
- DUST PUMP arrangement: unique 44-bar form
  `intro4, build2, drop16, break4, build2, drop2 12, outro4`; SHRIMP JUNGLE
  keeps its 60-bar default.
- Author `fx.room` for the old tracks (dry industrial/minimal, long trance/psy),
  `kickStyle.tail` for gabber/hell/hardstyle, and 32-step `hook.gate` rests for
  trance, minimal and breakbeat.
- No new engine voices; new tracks 13–15 stay musically unchanged except the
  global pad shift already applied.

### F3 — GitHub prep

- Remove scratch/worktrees/dist/temp; keep only source, public assets, tests,
  docs screenshots, README, LICENSE, IMPROVEMENTS.
- MIT `LICENSE`, copyright 2026 dimassaa.
- README: final English polish, badges optional, install/build/test, controls,
  architecture, license/credits, screenshots.
- Propose repo name, description, release text, topics in chat; no push.

## Acceptance

- 18/18 tests; build; Chrome all 16 tracks start; no console errors.
- No site Cyrillic; PWA cache bumped.
- `main` untouched, no push.
