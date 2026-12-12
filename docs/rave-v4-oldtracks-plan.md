# Rave v4 — make the 13 old tracks individual

Status: owner request after three read-only audits. Goal: old tracks must differ
by structure, instruments and hooks, not just BPM/key/palette.

## Audit root causes

- **Structure:** one 7-section template; 8 bar-count vectors for 13 tracks; six
  literal clones; hook only in drop2 at 60–69 %; same fills/release/build.
- **Sound:** one synth patch per role; 9/13 share a kick, 11/13 an open hat,
  12/13 a clap; kick decay/drive clamped; one room/delay/duck; `brk.pad/lead`
  are dead data; pad ignores the phrase shift.
- **Hooks:** 10/13 hooks and all 7 leads use the same `{12,15,19}` cell; lead
  and hook share octave; no counterpoint; no hook in the first drop.

Reports: `.agent-scratch/rave-v3/reports/AUDIT-STRUCT.md`,
`AUDIT-SOUND.md`, `AUDIT-HOOK.md`.

## Stages

### E — engine foundation (`src/audio/engine.js`, `test/tracks.test.js`)

Data-only switches, defaults preserve current results except two intentional
fixes (pad follows phrase, real reverse bass):

- `release: [a,b]` per track (default `[4,5]`) for the drums-only drop window.
- `hookIn` / `leadIn` — allow the hook/lead in the first `drop`.
- `hookB` — a second hook used in `drop2`; `hook` otherwise.
- `hook.octave` / `lead.octave` (default 1) for register separation.
- `lift` per track (default `SECOND_DROP_LIFT`).
- Honour `brk.pad` / `brk.lead`.
- Pad chords follow `_barShift` (fixes the static pedal).
- Timbre switches: `bass.wave`, `acid.wave`, `lead.wave`, `stab.wave`,
  `stab.detune`, `pad.voices` (supersaw count), all defaulting to today.
- Real reverse-bass envelope for `style:'reverse'`.
- Per-track `hatSample`, `openhatSample`, `clapSample` (default kit).
- `fx.rev` / `fx.del` send multipliers (default 1).
- Tests: validate `hookB` widths/notes; keep 18 tests.

### G1 — tracks 0–3 (MEAT GRINDER, ACID TRIP, SCHRANZ SLAUGHTER, GABBER SHRIMP)

Use the per-track tables in the audits: unique `arrange`, hook/lead cells,
bass cells, drum patterns, timbres, `hookIn`/`hookB`, octaves, `fx`.

### G2 — tracks 4–7 (TOTENTANZ, TRANCE HYPNOSIS, PSYCHO AQUARIUM, ELECTRO KRILL)

Same, including supersaw/arp for trance, conga/drone for industrial, rolling
gallop for psy, 808 sub/chop for electro.

### G3 — tracks 8–12 (MINIMAL MONOLITH, BREAKBEAT BUNKER, DARK DISCO,
FINAL HELL, HARDSTYLE TIDE)

Same, including subtraction/space for minimal, real break feel, funk/detuned
stab for dark disco, choir pad for hell, reverse bass for hardstyle.

Data tasks are sequential because they all edit `tracks.js`; each gets its own
branch/worktree, review, and commit.

## Acceptance

- 18/18 tests, build.
- 13 old tracks have distinct `arrange` vectors, at least one unique instrument
  or technique, and a unique hook cell/rhythm (audit tables).
- New tracks 13–15 unchanged; A1 kick character preserved (no unclamping).
- Chrome: every old track starts, LED mode valid, no console errors; owner
  listening gate.
- No push, no merge to `main`.

## Commit list

- `docs: plan the old-track individuality pass`
- `feat: add per-track structure, hook and timbre switches` (E)
- `feat: make the first four old tracks individual` (G1)
- `feat: make the middle four old tracks individual` (G2)
- `feat: make the last five old tracks individual` (G3)
- fix rounds and one final fix wave.
