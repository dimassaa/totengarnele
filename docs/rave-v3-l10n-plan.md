# Rave v3 — English localization and visual artifact fixes

Status: owner request in chat ("весь сайт должен быть на английском… никакого
русского текста отныне") plus four concrete visual defects.

## Goal

1. Every user-facing string in the site is English. No Cyrillic remains in
   `index.html`, `src/**`, `public/manifest.webmanifest`, `public/sw.js`, or
   `public/clock-worklet.js`. Internal docs (`README.md`, `docs/`, the ledger)
   stay Russian for now; the owner can ask for them separately.
2. Remove the four black bezier “cables” from the room backdrop.
3. Remove the stray white dot to the right of the shrimp’s head.
4. Remove the black outline that makes the surfer shrimp’s antennae read as
   black stripe-legs.
5. Make the LED text mode fit: shrink the main text and show the full text frame
   in every mini panel for that mode.

## Tasks (parallel, disjoint files)

### V — scene/shrimp fixes + scene text (`src/scene/scene.js`, `src/scene/shrimp.js`)

- Delete the four-cable loop (the black `bezierCurveTo` block, `strokeStyle
  rgba(0,0,0,0.5)`) from the room backdrop. Nothing else in that block.
- Delete the final white dot in `renderBody` (`ctx.arc(78 + lean * 26, 47, 1.6)`
  and its fill); keep all other eye/highlight art.
- `drawAntennae`: drop the dark outline stroke; draw the strands in
  `pal.light` at `lineWidth = w + 0.5`. They must read as light antennae, not
  black stripes.
- LED text mode: main word font `900 26px` -> `900 21px` (21px measures 223.6 px
  in the 240 px LED, so it fits). Keep the other two lines.
- `renderMini`: when `this.ledMode === 'text'`, use a full-frame crop
  (`{ z: 1, x: 0.5, y: 0.5 }`) for every panel so the whole word fits on every
  mini screen; otherwise keep `MINI_CROPS`.
- Translate all Cyrillic scene text: banner sub, EXIT, LED taglines, BAR,
  TOXIC TIDE, LIVE SHRIMP · EVERY NIGHT, SHRIMP · ICE · FEAR, OPEN MENU · B.

### C — content names (`src/audio/tracks.js`, `src/scene/drinks.js`, `src/scene/palettes.js`)

Use the exact glossary in the brief. Translate track titles/artists, the 13
palette labels, and all drink names/subs/descs. Comments that quote a Russian
drink name may use the English name. No logic, levels, ids, patterns, or test
changes.

### U — UI/HTML/PWA (`index.html`, `src/ui.js`, `src/main.js`, `src/recorder.js`, `public/manifest.webmanifest`)

- `lang="en"`, English title/meta, all visible copy, titles/aria-labels,
  toasts, help, warning, loading, footer, entry screen, transport, bar,
  playlist, recording, guest-DJ aliases, error strings.
- `recorder.js`: remove the Cyrillic range from the filename regex; filenames
  are English now.
- Manifest: English name/short_name/description, `lang: "en"`.
- Use the exact names from the content glossary for any hardcoded track/drink
  label (initial title/artist, entry DJ strip).

## Guard (after merge)

Add `test/locale.test.js`: recursively read `index.html`, `src/**/*.js`,
`public/manifest.webmanifest`, `public/sw.js`, `public/clock-worklet.js`; assert
no `/[\u0400-\u04FF]/` remains. This is the acceptance gate for “no Cyrillic”.

## Out of scope

- README/docs/ledger translation.
- New tracks (next milestone).
- Any audio behavior change; groove work is already merged.
- Stage 3 measurement bench.

## Commit list (standing approval)

- `docs: add the English localization plan`
- `fix: remove scene artifacts and fit the LED text` (V)
- `feat: translate track, drink and palette names` (C)
- `feat: localize the site UI to English` (U)
- `test: guard the site against Cyrillic text` (guard)
- Fix-round commits on the unshared branches, one final fix wave.

## Acceptance

- Guard test green; manual `rg` shows no Cyrillic in site files.
- 1600×900 and 1280×720: no black cables, no white head dot, surfer antennae
  light, PSYCHO AQUARIUM text fits in the LED and every mini panel.
- All 17 existing tests plus the guard pass; `vite build`.
- Entry, bar, help, playlist, toasts, recorder labels all English; no console
  errors.
- No commit to `main`, no push.
