# Rave v3 milestone 2 — groove templates and per-track space

Status: approved by the owner in chat ("продолжай") after milestone 1.

## Goal

Make the drums breathe by genre instead of using one global ghost-note
probability, and give each track its own send character. Two tasks with a fixed
data contract, implemented in parallel because their write sets are disjoint.

## Contract (both tasks)

`tracks.js` may declare an optional `groove` object on any track:

```js
groove: {
  hatGhost: 0.06,   // extra off-step hat probability, 0..0.2
  clapGhost: 0.22,  // offbeat ghost-clap probability, 0..0.35
  percGhost: 0,     // extra off-16th perc probability, 0..0.15
  ride: 0,          // ride909 offbeat probability in drops, 0..0.15
  space: 1,         // reverb/delay send multiplier, 0.85..1.15
  human: 1,         // micro-timing multiplier, 0.7..1.3
}
```

Engine defaults are the pre-groove base thresholds (`hatGhost 0.06`,
`clapGhost 0.22`, `percGhost 0`, `ride 0`, `space 1`, `human 1`). A missing
`groove` keeps those thresholds and gains the specified build ×1.25 / drop2
×1.1 boosts; no other behaviour changes. Every authored track carries its own
values. `space` scales the existing rev/del sends; it does not add effects or
change levels beyond those sends.

## Task G — engine consumption (`src/audio/engine.js` only)

- Add `GROOVE_DEFAULTS`; resolve `this._groove = { ...GROOVE_DEFAULTS,
  ...(track.groove || {}) }` in the constructor and `applyTrack()`.
- `_micro()` multiplies its 2–4 ms offset by `_groove.human`; no new RNG call.
- `_send()` multiplies `rev`/`del` gain by `_groove.space`; no extra nodes.
- Ghost hat probability: `_groove.hatGhost`, with a build ×1.25 and drop2 ×1.1
  boost.
- Ghost clap probability: `_groove.clapGhost`, drop2 ×1.1.
- New ghost perc: only in `drop`/`drop2`, not release/gap, only when
  `_groove.percGhost > 0`; probability `percGhost`, quiet, panned, off-16th.
- New ride: only when `samples.ready`, `_groove.ride > 0`, drop/drop2; one
  `ride909` hit on the offbeat quarter (step % 4 === 2) with probability
  `ride`, quiet.
- Do not touch kick, bass, acid, stab, pad, lead, hook, patterns, or gains.
- No test file changes (Task T owns it).

## Task T — track data (`src/audio/tracks.js`, `test/tracks.test.js`)

- Add the six-field default `groove` to `base` with the exact defaults above.
- Add exactly these per-track values:

| id | hatGhost | clapGhost | percGhost | ride | space | human |
|---|---|---|---|---|---|---|
| mjasorubka | 0.10 | 0.24 | 0.05 | 0.05 | 1.00 | 0.90 |
| acidtrip | 0.12 | 0.26 | 0.06 | 0.08 | 1.05 | 0.85 |
| schranz | 0.05 | 0.18 | 0.10 | 0 | 0.92 | 1.15 |
| gabber | 0.04 | 0.15 | 0.04 | 0 | 0.88 | 1.00 |
| totentanz | 0.10 | 0.28 | 0.08 | 0.06 | 1.10 | 1.20 |
| trance | 0.12 | 0.20 | 0.03 | 0.10 | 1.15 | 0.90 |
| psy | 0.14 | 0.22 | 0.05 | 0.08 | 1.10 | 0.85 |
| electro | 0.08 | 0.20 | 0.09 | 0 | 1.00 | 1.10 |
| minimal | 0.03 | 0.10 | 0.02 | 0 | 0.90 | 1.00 |
| breakbeat | 0.10 | 0.25 | 0.07 | 0.03 | 1.05 | 1.20 |
| darkdisco | 0.08 | 0.22 | 0.06 | 0 | 1.10 | 1.00 |
| hell | 0.05 | 0.18 | 0.05 | 0 | 0.90 | 1.00 |
| hardstyle | 0.06 | 0.20 | 0.04 | 0 | 1.00 | 1.00 |

  `ride` is zero on every 808-kit track (`gabber`, `electro`, `hell`, `hardstyle`, `darkdisco`) because the bank has only `ride909`.
- Add one test `groove settings stay in a usable range`: every track has all six
  numeric fields within the contract ranges; no extra/missing fields.
- Do not touch engine.js.

## Out of scope

- New tracks/content (milestone 3).
- Any change to the kick, bass, acid, pads, hooks, or patterns.
- Stage 3 measurement bench.
- UI, drinks, scene, PWA.

## Commit list (standing approval)

- `docs: add the v3 groove milestone plan`
- `feat: drive ghost drums and sends from per-track groove` (G squash)
- `feat: author per-track groove settings` (T squash)
- Fix-round commits on the unshared task branches, one final fix wave.

## Parallelism and files

- G: `src/audio/engine.js` only, worktree `/home/dimass/opencode/57-groove`,
  branch `task/groove`.
- T: `src/audio/tracks.js` and `test/tracks.test.js`, worktree
  `/home/dimass/opencode/57-groovedata`, branch `task/groovedata`.
- Disjoint write sets; no shared runtime or port. Implementers do not run a
  dev server; the controller owns 5175 and the full suite.

## Acceptance

- Missing `groove` = base thresholds plus the specified build/drop2 boosts; defaults match the contract.
- Per-track values exactly as the table; data test in range.
- `node --check`, `node --test test/tracks.test.js` (17 tests), `vite build`.
- Browser: all 13 tracks start, no console errors, the master does not hit
  the limiter harder than before; enter a drop on a 909 track with `ride > 0`
  and on an 808 track; `__rave.audio._groove` matches the current track.
- Listening is the owner's gate; no measurement bench.

## Risks

- Groove probabilities can make busy genres cluttered. Mitigation: small
  probabilities, drop-only ghost perc/ride, owner listening.
- `space` changes send depth on every voice. Range 0.85–1.15 only; if the mix
  loses focus, set `space` back to 1 for the offending track.
- Ride909 on a 909 track only; all five 808 tracks (including darkdisco) stay at 0.
