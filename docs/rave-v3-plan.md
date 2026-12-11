# Rave v3 plan — mirrored mini screens and phrase movement

Status: approved by the owner in chat ("приступай, запускай и оркестрируй
параллельных субагентов"). Milestone 1 only. Layers 2 (groove/sound design)
and 4 (new tracks) follow in later milestones after this one is reviewed.

## Goal

1. The seven mini LED panels mirror the main LED's current per-track animation.
   Each panel shows the same frame with its own fixed crop and zoom, not seven
   unrelated generators.
2. The music gains in-key movement inside a track: a per-track phrase
   progression shifts the pitched layers every four bars, and the second drop
   lifts the lead/hook. No new timbres, levels, or patterns.

## Owner decisions

- Skip stage 3 (offline loudness/spectrum bench): the owner says the music has
  been landing well, so no measurement pass.
- Mini screens: same animation as the main screen, each panel with its own
  offset and zoom (owner's words: «каждая панель с сдвигом, зумом»).
- Proceed immediately with parallel subagents. Standing approval covers the
  plan commit, one squash commit per task, fix-round commits on unshared task
  branches, and one final fix wave. No push, no merge to `main`.

## Scope

### Task S — mini screens mirror the main LED

Files: `src/scene/scene.js` only.

- `drawLED()` already renders the current track's mode into the 240×132
  `this.led` canvas before `drawMiniScreens()` runs.
- `renderMini()` must draw a crop of `this.led` into the panel's 72×40 canvas
  instead of running the eight mini generators.
- Seven fixed crops, normalized around the crop centre on the LED canvas:
  `{z, x, y}` with `z` 1.00–1.36 and `x,y` 0.15–0.85. The CH06 entry is a
  centre macro after review found the original 1.24/0.38/0.62 clamped into the
  same left-bottom view as CH04. Crop source is clamped inside the LED so no
  panel samples black.
- The panel shows the offscreen animation at its natural 72×40 aspect, not the
  wall's 1.62× horizontal stretch. The wall's dark tint and pitch grid are
  bezel treatment, not animation, and stay wall-only.
- Calm dims the panel with a translucent black overlay (0.22), matching the
  old calm intent; section dim is already baked into `drawLED`.
- Delete the now-unused `MINI_MODES` generator code and any helper that only
  served it. Keep `MINI_W/H`, `MINI_PANELS`, `miniRect`, the CH labels, status
  dot, bezel, cable, and night tint.
- No new `shadowBlur`, no per-frame allocations beyond the existing draw.

### Task M1 — phrase movement and a lifted second drop

Files: `src/audio/tracks.js`, `src/audio/engine.js` only.

- Add `prog` (four scale-degree offsets) to every track. Base default `[0]`.
  Values are in-key relative movements; exact per-track arrays in the brief.
- In `barBoundary()`, compute `_barShift = prog[floor(curBar / 4) % prog.length]`.
  Reset it on `applyTrack()`.
- In `scheduleStep()`, add `_barShift` to the degree of `bass`, `acid`, `stab`
  (each chord note), `lead`, and `hook` before `degreeToMidi()`. Do not shift
  drums, pad (it has its own chord progression), or sub-drone.
- In `drop2`, add `SECOND_DROP_LIFT = 2` degrees to `lead` and `hook` only.
  The second drop gets a lift without changing its rhythm or sound.
- Preserve all existing patterns, timbres, gains, sends, seed determinism, and
  the 15 existing track tests.

## Out of scope

- Stage 3 measurement bench.
- Groove templates and sound-design work (layer 2).
- New tracks/content (layer 4).
- The second room, sprite atlas, mobile layout, tutorial.
- Any change to drinks, UI, PWA, recorder, or scene performance beyond S.

## Commit list (standing approval)

- `docs: add the v3 mirror and phrase-movement plan` (plan commit)
- `feat: mirror the main LED on every mini screen` (squash of `task/screens`)
- `feat: add in-key phrase movement to the tracks` (squash of `task/music1`)
- Fix-round commits on each unshared task branch as needed.
- One final fix wave commit on `rave-v2`.

## Ownership and parallelism

- `task/screens` and worktree `/home/dimass/opencode/57-screens`: scene.js only.
- `task/music1` and worktree `/home/dimass/opencode/57-music1`: tracks.js and
  engine.js only.
- Disjoint write sets; no shared runtime state; no dev servers in implementers.
  The controller runs the full suite and the browser gate.
- No `node_modules` in the worktrees; `node --check` and `node --test` only.

## Acceptance

- Screens: at 1600×900 and 1280×720 on tracks 0 and 3, all seven panels show
  the main LED's current pattern with visibly different framing; switching the
  track changes both the LED and every panel; CH labels/status dot/calm remain;
  no console errors; `node --check` and `vite build` pass.
- Music: every track has a valid four-entry `prog`; `_barShift` is recomputed
  every four bars and stays in `[-3, 5]`; the `+2` lift is applied to lead/hook
  only in `drop2` (the first `drop` has no lead/hook to compare against); the
  mix does not clip or change level; all 15 existing tests plus the new one and
  the build pass. Listening is the owner's gate; no loudness bench this round.
- No commit to `main`, no push.

## Risks

- Music: transposing motifs can clash with the programmed contour. Mitigation:
  in-key degree shifts only, four-bar phrases, no timbre changes. Cost if
  wrong: revert the task commit; the old patterns are data-only.
- Screens: crops can sample outside the LED or make text unreadable. Mitigation:
  clamped source rects, fixed table, browser capture on two tracks and two
  viewports.
- Merge: none in this milestone, files are disjoint.

## Process ruling

The owner explicitly ordered immediate execution and parallel subagents. The
controller reviewed this plan against the real code before dispatch; the formal
plan-review gate was waived as a hard gate and recorded in the ledger. A
read-only plan review was still run opportunistically; its findings are
adjudicated in the ledger. Task reviewers still gate each task, and the
milestone gets a final whole-branch review plus one fix wave.
