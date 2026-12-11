# Rave v3 — three new tracks

Status: owner request ("запускай") after the English localization.

## Goal

Add three tracks in new lanes, keep the existing 13 and all audio behavior
intact, and update the hardcoded track counts and tables.

## Tracks (fixed metadata)

| id | title / artist | genre | BPM | root | scale | palette | kit | perc | energy |
|---|---|---|---|---|---|---|---|---|---|
| dustpump | DUST PUMP / GROOVE SHRIMP | HARD GROOVE | 146 | 31 | dorian | amber | 909 | cowbell909 | 0.88 |
| jungle | SHRIMP JUNGLE / KRILL COMMANDO | JUNGLE | 168 | 33 | minor | lime | 808 | rim909 | 0.95 |
| dawn | COLD DAWN / AURORA SHRIMP | PROGRESSIVE TRANCE | 136 | 34 | minor | ice | 909 | rim909 | 0.80 |

Each track needs the full shape used by the bank: kick/clap/hat/openhat/perc
patterns (length 0 or 16), bass, optional acid/stab/pad/lead/hook, `arrange`,
`prog`, `groove`, `swing`, `shaker`/`rollingToms`/`ghostKick`, `fx`.
Suggested character:

- **DUST PUMP** — rolling hard groove: syncopated kick, funky offbeat stab,
  pluck hook, `ghostKick: true`, `swing: 0.1`, `prog: [0,3,4,3]`,
  `groove: {hatGhost:.10, clapGhost:.24, percGhost:.07, ride:.04, space:1.0, human:1.1}`.
- **SHRIMP JUNGLE** — broken 808: chopped kick, snare backbeat, deep sub,
  formant hook, `swing: 0`, `prog: [0,0,5,3]`,
  `groove: {hatGhost:.12, clapGhost:.18, percGhost:.08, ride:0, space:1.05, human:1.25}`.
- **COLD DAWN** — 136 BPM progressive trance: four-floor kick, offbeat bass,
  pad chords, hoover hook, long intro/build, `swing: 0`, `prog: [0,5,3,4]`,
  `groove: {hatGhost:.10, clapGhost:.16, percGhost:.02, ride:.08, space:1.15, human:.85}`,
  `arrange: intro 8, build 8, drop 16, break 8, build 4, drop2 16, outro 8`.

## Files

- `src/audio/tracks.js` — append the three presets after HARDSTYLE TIDE.
- `test/tracks.test.js` — the bank test now asserts 16 tracks; rename it
  `contains 16 tracks with unique, non-empty ids`.
- `index.html` — `13 tracks · all live` and the help `13 tracks` become 16.
- `README.md` — intro/feature counts, three new table rows, source line; keep
  English.

No engine changes. No UI behavior changes beyond the count strings.

## Acceptance

- 16 unique ids; all patterns legal; every new track has `prog` and `groove`
  in the existing ranges.
- `node --test test/tracks.test.js` (18 tests) and `node --test` pass;
  `vite build`.
- Track list shows 16; each new track starts, has a hook in drop2, and does not
  clip or error. Listening is the owner's gate.
- No Cyrillic in the site files; guard stays green.
- No commit to `main`, no push.

## Commit

One content commit on `task/tracks`:

```
feat: add hard groove, jungle and progressive trance tracks
```
