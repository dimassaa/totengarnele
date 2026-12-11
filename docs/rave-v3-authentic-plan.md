# Rave v3 — make DUST PUMP and COLD DAWN authentic

Status: owner feedback: only SHRIMP JUNGLE stands out; the other two sound like
copies and reuse old LED modes. Also the black sprite stripes are still visible.

## Goal

1. DUST PUMP sounds like hard groove: funk bass, chopped vocal, swung percussion,
   filter movement — using new instruments and techniques, not just data.
2. COLD DAWN sounds like progressive trance: supersaw pad in the drop, 16th-note
   arpeggio, long breakdown, moving chords.
3. The three new tracks get their own LED modes, so their mini screens are not
   reused from earlier tracks.
4. Remove the black outline stripes from the shrimp sprites and the black surfer
   hand lines.

SHRIMP JUNGLE's music stays as it is; it only gets its own LED mode.

## New engine surface (Task A)

- `chop(t, midi, o)` — short vowel/formant vocal hit; saw through two band-pass
  formants; new `chop` layer in drop/drop2.
- `arp(t, midi, o)` — 16th-note saw arpeggio with a fast filter envelope and
  delay send; new `arp` layer in drop/drop2.
- `pad.inDrop` — allow the existing `pad()` (with its `supersaw` flag) to play
  in drop/drop2, not only break/outro.
- `bass.style === 'funk'` — shorter envelope and a faster filter bite for the
  hard-groove bass.
- Only tracks with the new data use these; all old tracks are unchanged.

## Track data (Task A)

### DUST PUMP

- `swing: 0.12`; `groove` hatGhost .12 / clapGhost .26 / percGhost .09 /
  ride .04 / space 1.0 / human 1.15.
- Bass: `L([[2,0],[3,7],[6,0],[7,4],[10,0],[11,7],[14,0],[15,4]])`,
  `cut: 620`, `res: 7`, `drive: 2.4`, `gain: 0.24`, `style: 'funk'`.
- Stab: `steps: [2,5,10,13]`, chords `[[0,3,7],[0,3,8],[0,5,8],[0,1,7]]`,
  `cut: 1800`, `gain: 0.15`.
- Chop: `L([[0,0],[3,7],[6,4],[10,0],[13,7]])`, `formant: 900`,
  `tone: 2000`, `gain: 0.09`, `dur: 0.16`.
- Keep the pluck hook, ghost kick, cowbell perc, `prog: [0,3,4,3]`.

### COLD DAWN

- `pad`: chords `[[0,3,7],[0,5,8],[0,3,10],[0,4,7]]`, `cut: 1500`,
  `gain: 0.14`, `supersaw: true`, `inDrop: true`.
- `arp`: `L([[0,0],[1,4],[2,7],[3,4],[4,0],[5,4],[6,7],[7,4],[8,0],[9,4],[10,7],[11,4],[12,0],[13,4],[14,7],[15,4]])`,
  `cut: 2600`, `res: 9`, `gain: 0.055`, `dur: 0.08`.
- Arrange break 16: intro 8, build 8, drop 16, break 16, build 4, drop2 16,
  outro 8.
- Keep the offbeat bass, lead, hoover hook, `prog: [0,5,3,4]`, ice palette.

## New LED modes (Task B)

- Map by track id in `setTrack`: `dustpump -> dust`, `jungle -> jungle`,
  `dawn -> dawn`; old tracks keep `index % LED_MODES.length`.
- Add three canvas modes in `drawLED`:
  * `dust` — swirling amber mote vortex with a kick burst.
  * `jungle` — organic green fronds/leaves and a scan beam.
  * `dawn` — cold horizon, rising sun disk, rays and water reflection.
- The mini screens mirror them, so all three new tracks get unique screens.

## Sprite fix (Task B)

- In `src/scene/shrimp.js`, replace the near-black outline strokes on body
  segments, legs, tail, arms, eye stalks and claws with `pal.dark`; keep the
  black pupils and the white glint. Segment bands remain readable as darker
  body colour, not black stripes.
- In `src/scene/scene.js`, draw the surfer hand lines in the surfer's
  `SHRIMP_COLORS[color].dark` at 0.6 alpha instead of black.

## Files and parallelism

- A: `src/audio/engine.js`, `src/audio/tracks.js`, `test/tracks.test.js`.
- B: `src/scene/scene.js`, `src/scene/shrimp.js`.
- Disjoint; parallel. No dev servers in implementers; controller owns 5175.

## Acceptance

- `node --test` 18/18; `vite build`.
- Old tracks unchanged; DUST PUMP/COLD DAWN use the new layers; no clipping.
- Chrome: pick the two tracks, hear/see the new parts, LED modes `dust`/`dawn`
  (and `jungle` on SHRIMP JUNGLE) are unique; mini screens show them.
- No black body/hand stripes at 1600×900 and 1280×720.
- Listening is the owner's gate.

## Commits

- `docs: plan the authentic hard-groove and trance rework`
- `feat: add chop and arp voices for the new tracks` (A)
- `feat: give the new tracks unique LED modes` (B)
- fix rounds and one final fix wave as needed.
