/**
 * Contract tests for the track bank.
 *
 * `src/audio/tracks.js` is deliberately DOM-free, so the whole set can be
 * verified in Node: arrangement math, pattern widths and note grids are the
 * data every other module (engine, UI, scene) silently assumes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  L,
  SCALES,
  TRACKS,
  degreeToMidi,
  sectionForBar,
  totalBars,
} from '../src/audio/tracks.js';

const STEP_COUNT = 16;
const NO_NOTE = -99;
const SECTION_NAMES = new Set(['intro', 'build', 'drop', 'break', 'drop2', 'outro']);
/** Six-field groove contract; ranges mirror the engine defaults and the plan. */
const GROOVE_FIELDS = ['hatGhost', 'clapGhost', 'percGhost', 'ride', 'space', 'human'];
const GROOVE_RANGES = {
  hatGhost: [0, 0.2],
  clapGhost: [0, 0.35],
  percGhost: [0, 0.15],
  ride: [0, 0.15],
  space: [0.85, 1.15],
  human: [0.7, 1.3],
};

/** One-bar drum fields; length 0 is legal and silences the voice. */
const PATTERN_FIELDS = ['kick', 'clap', 'hat', 'openhat', 'snare', 'perc'];
/** Layers built by `L()`: each carries a one-bar `pat` and a 16-slot `notes`. */
const NOTE_LAYERS = ['bass', 'acid', 'lead', 'chop', 'arp'];

/** `bass`/`acid`/`lead`/`chop`/`arp` entries that exist on this track. */
const layerEntries = (track) =>
  NOTE_LAYERS.filter((name) => track[name]).map((name) => [name, track[name]]);

/** The optional hooks (`hook`, `hookB`) are `L()` objects; raw strings are tolerated, not read. */
const hookObjectOf = (track, name = 'hook') =>
  track[name] && typeof track[name] === 'object' ? track[name] : null;

/** Object layers plus a hook/hookB only when each actually carries notes. */
const authoredLayers = (track) => {
  const layers = layerEntries(track);
  for (const name of ['hook', 'hookB']) {
    const hook = hookObjectOf(track, name);
    if (hook && Array.isArray(hook.notes)) layers.push([name, hook]);
  }
  return layers;
};

/** A hook may be a raw 16-char string or an `L()`-style object; both must be 16 wide. */
const hookWidths = (hook) => {
  if (typeof hook === 'string') return [hook.length];
  const widths = [];
  if (typeof hook.pat === 'string') widths.push(hook.pat.length);
  if (Array.isArray(hook.notes)) widths.push(hook.notes.length);
  return widths;
};

/**
 * Width problems in the drum fields and `L()` patterns.
 *
 * The hook is deliberately absent here: it is an optional layer with its own
 * width rule and may be a plain string, which has no `.pat`.
 */
const patternViolations = (track) => {
  const violations = [];
  for (const field of PATTERN_FIELDS) {
    const value = track[field];
    if (typeof value !== 'string') violations.push(`${field} is ${typeof value}`);
    else if (value.length !== 0 && value.length !== STEP_COUNT) {
      violations.push(`${field} has length ${value.length}`);
    }
  }
  for (const [name, layer] of layerEntries(track)) {
    if (layer.pat.length !== 0 && layer.pat.length !== STEP_COUNT) {
      violations.push(`${name}.pat has length ${layer.pat.length}`);
    }
  }
  return violations;
};

/**
 * Degrees actually played by the pitched layers, including every stab chord
 * tone; `-99` slots are rests, not pitches.
 */
const shiftedDegrees = (track, name) => {
  const layer = track[name];
  if (!layer) return [];
  if (name === 'stab') return (layer.chords || []).flat();
  if (!Array.isArray(layer.notes)) return [];
  return layer.notes.filter((degree) => degree !== NO_NOTE);
};

/** Slot-count and value problems in every authored note grid. */
const noteGridViolations = (track) => {
  const violations = [];
  for (const [name, layer] of authoredLayers(track)) {
    if (!Array.isArray(layer.notes)) {
      violations.push(`${name}.notes is not an array`);
      continue;
    }
    if (layer.notes.length !== STEP_COUNT) {
      violations.push(`${name}.notes width ${layer.notes.length}`);
    }
    for (const value of layer.notes) {
      if (value !== NO_NOTE && !Number.isInteger(value)) {
        violations.push(`${name} has non-integer ${value}`);
      }
      if (!Number.isFinite(value)) violations.push(`${name} has non-finite ${value}`);
    }
  }
  return violations;
};

describe('track bank', () => {
  it('contains 16 tracks with unique, non-empty ids', () => {
    assert.equal(TRACKS.length, 16);
    const ids = TRACKS.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z0-9]+$/);
  });

  it('has complete metadata and a playable tempo/root/scale', () => {
    for (const track of TRACKS) {
      assert.ok(track.title, `${track.id}: title`);
      assert.ok(track.artist, `${track.id}: artist`);
      assert.ok(track.genre, `${track.id}: genre`);

      assert.ok(Number.isInteger(track.bpm), `${track.id}: bpm is an integer`);
      assert.ok(track.bpm >= 120 && track.bpm <= 180, `${track.id}: bpm ${track.bpm}`);

      assert.ok(Number.isInteger(track.root), `${track.id}: root is an integer`);
      assert.ok(track.root >= 0 && track.root <= 127, `${track.id}: root ${track.root}`);

      assert.ok(SCALES[track.scale], `${track.id}: unknown scale ${track.scale}`);
      assert.equal(typeof track.palette, 'string');
      assert.ok(track.palette.length > 0, `${track.id}: palette`);

      // fx.room is optional; when authored it selects one of the four engine
      // rooms (0 = 1.4 s ... 3 = 4.2 s). Tracks 0-12 carry one, 13-15 keep
      // the default 2.9 s room.
      const room = track.fx?.room;
      if (room !== undefined) {
        assert.ok(Number.isInteger(room), `${track.id}: room ${room} is not an integer`);
        assert.ok(room >= 0 && room <= 3, `${track.id}: room ${room} outside [0, 3]`);
      }

      // Optional kick tail: the body is untouched, the tail is a low sine that
      // starts halfway through it. Ranges mirror the engine clamps.
      const { tail, tailGain } = track.kickStyle || {};
      if (tail !== undefined) {
        assert.ok(Number.isFinite(tail), `${track.id}: tail ${tail} is not finite`);
        assert.ok(tail >= 0 && tail <= 0.4, `${track.id}: tail ${tail} outside [0, 0.4]`);
      }
      if (tailGain !== undefined) {
        assert.ok(Number.isFinite(tailGain), `${track.id}: tailGain ${tailGain} is not finite`);
        assert.ok(tailGain >= 0 && tailGain <= 0.16, `${track.id}: tailGain ${tailGain} outside [0, 0.16]`);
      }
    }
    for (const track of TRACKS.slice(0, 13)) {
      assert.ok(Number.isInteger(track.fx.room), `${track.id}: old track needs fx.room`);
    }
    for (const track of TRACKS.slice(13)) {
      assert.equal(track.fx.room, undefined, `${track.id}: new track keeps the default room`);
    }
  });

  it('groove settings stay in a usable range', () => {
    for (const track of TRACKS) {
      const groove = track.groove;
      assert.ok(groove && typeof groove === 'object', `${track.id}: groove object`);
      assert.deepEqual(
        Object.keys(groove).sort(),
        [...GROOVE_FIELDS].sort(),
        `${track.id}: groove fields`,
      );

      for (const field of GROOVE_FIELDS) {
        const value = groove[field];
        const [min, max] = GROOVE_RANGES[field];
        assert.equal(typeof value, 'number', `${track.id}: ${field} is ${typeof value}`);
        assert.ok(Number.isFinite(value), `${track.id}: ${field} is not finite`);
        assert.ok(
          value >= min && value <= max,
          `${track.id}: ${field} ${value} outside [${min}, ${max}]`,
        );
      }
    }
  });

  it('keeps every one-bar pattern at length 0 or 16', () => {
    for (const track of TRACKS) {
      assert.deepEqual(patternViolations(track), [], `${track.id}: pattern widths`);
    }
  });

  it('keeps optional hooks at exactly 16 steps when present', () => {
    for (const track of TRACKS) {
      for (const name of ['hook', 'hookB']) {
        if (!track[name]) continue;
        const widths = hookWidths(track[name]);
        assert.ok(widths.length > 0, `${track.id}.${name} exposes no width`);
        for (const width of widths) {
          assert.equal(width, STEP_COUNT, `${track.id}.${name} is ${width} steps`);
        }

        // An authored gate is a 32-step (two-bar) mask; '.' and ' ' mute a
        // step, 'x'/'X' open it. The engine also accepts a 16-step mask, but
        // every v4 gate is authored as a two-bar phrase.
        const gate = hookObjectOf(track, name)?.gate;
        if (gate !== undefined) {
          assert.equal(typeof gate, 'string', `${track.id}.${name}.gate is ${typeof gate}`);
          assert.equal(
            gate.length,
            2 * STEP_COUNT,
            `${track.id}.${name}.gate has length ${gate.length}`,
          );
          assert.match(gate, /^[.xX ]+$/, `${track.id}.${name}.gate has foreign characters`);
        }
      }
    }
  });

  it('tolerates a raw 16-char hook string and still checks the object layers', () => {
    const withStringHook = { ...TRACKS[0], hook: 'x'.repeat(STEP_COUNT) };
    assert.deepEqual(hookWidths(withStringHook.hook), [STEP_COUNT]);
    assert.deepEqual(patternViolations(withStringHook), []);
    assert.deepEqual(noteGridViolations(withStringHook), []);

    const withObjectHook = {
      ...TRACKS[0],
      hook: { pat: 'x'.repeat(STEP_COUNT), notes: Array(STEP_COUNT).fill(NO_NOTE) },
    };
    assert.deepEqual(noteGridViolations(withObjectHook), []);

    // A short string must still be caught by the width rule.
    assert.deepEqual(hookWidths('....'), [4]);
  });

  it('keeps note grids at 16 slots with -99 or finite integers', () => {
    for (const track of TRACKS) {
      assert.deepEqual(noteGridViolations(track), [], `${track.id}: note grids`);
    }
  });

  it('arranges named sections with positive bars that sum to totalBars', () => {
    for (const track of TRACKS) {
      assert.ok(Array.isArray(track.arrange) && track.arrange.length > 0, `${track.id}: arrange`);

      let sum = 0;
      for (const entry of track.arrange) {
        assert.ok(Array.isArray(entry) && entry.length === 2, `${track.id}: arrange entry shape`);
        const [name, bars] = entry;
        assert.ok(SECTION_NAMES.has(name), `${track.id}: unknown section ${name}`);
        assert.ok(Number.isInteger(bars) && bars > 0, `${track.id}: ${name} bars ${bars}`);
        sum += bars;
      }

      assert.equal(totalBars(track), sum, `${track.id}: totalBars`);
      assert.ok(totalBars(track) > 0, `${track.id}: empty arrangement`);
    }
  });
});

describe('sectionForBar', () => {
  it('reports section, index, first/last and progress at every boundary', () => {
    for (const track of TRACKS) {
      let offset = 0;
      for (const [name, bars] of track.arrange) {
        const start = sectionForBar(track, offset);
        assert.equal(start.name, name, `${track.id}@${offset}: section`);
        assert.equal(start.index, 0, `${track.id}@${offset}: first index`);
        assert.equal(start.first, true, `${track.id}@${offset}: first`);
        assert.equal(start.last, bars === 1, `${track.id}@${offset}: last`);
        assert.equal(start.bars, bars, `${track.id}@${offset}: bars`);
        assert.equal(start.progress, 1 / bars, `${track.id}@${offset}: start progress`);

        const end = offset + bars - 1;
        const last = sectionForBar(track, end);
        assert.equal(last.name, name, `${track.id}@${end}: section`);
        assert.equal(last.index, bars - 1, `${track.id}@${end}: last index`);
        assert.equal(last.last, true, `${track.id}@${end}: last`);
        assert.equal(last.first, bars === 1, `${track.id}@${end}: first`);
        assert.equal(last.progress, 1, `${track.id}@${end}: end progress`);

        offset += bars;
      }
    }
  });

  it('clamps past the final bar to the outro', () => {
    const track = TRACKS[0];
    const total = totalBars(track);
    const lastSection = track.arrange[track.arrange.length - 1];

    for (const bar of [total, total + 1, total + 99]) {
      const section = sectionForBar(track, bar);
      assert.equal(section.name, lastSection[0]);
      assert.equal(section.index, lastSection[1] - 1);
      assert.equal(section.first, false);
      assert.equal(section.last, true);
      assert.equal(section.progress, 1);
      assert.equal(section.total, total);
    }
  });

  it('advances the section counter across a boundary', () => {
    const track = TRACKS[0];
    const [firstName, firstBars] = track.arrange[0];
    const [, secondBars] = track.arrange[1];

    const inside = sectionForBar(track, firstBars - 1);
    assert.equal(inside.name, firstName);
    assert.equal(inside.last, true);

    const after = sectionForBar(track, firstBars);
    assert.equal(after.name, track.arrange[1][0]);
    assert.equal(after.index, 0);
    assert.equal(after.first, true);
    assert.equal(after.last, secondBars === 1);
    assert.equal(after.total, firstBars + secondBars);
  });
});

describe('degreeToMidi', () => {
  it('maps known degrees to the expected MIDI numbers', () => {
    // Synthetic fixture: the mapping is pure data, so pin it to known numbers.
    const track = { root: 33, scale: 'minor' };

    assert.equal(degreeToMidi(track, 0, 0), 33); // root
    assert.equal(degreeToMidi(track, 6, 0), 43); // 33 + scale[6] = 10
    assert.equal(degreeToMidi(track, 7, 0), 45); // one octave up
    assert.equal(degreeToMidi(track, 12, 0), 53); // 33 + 12 + scale[5] = 8
    assert.equal(degreeToMidi(track, 0, 1), 45); // octave parameter
    assert.equal(degreeToMidi(track, 12, 1), 65);
  });

  it('handles negative degrees without escaping the scale', () => {
    const track = TRACKS.find((t) => t.scale === 'minor');
    assert.equal(degreeToMidi(track, -1, 0), track.root - 12 + SCALES.minor[6]);
    assert.equal(degreeToMidi(track, -7, 0), track.root - 12);
    assert.equal(degreeToMidi(track, 0, -1), track.root - 12);
  });

  it('returns finite integers for every scale, degree and octave in play', () => {
    for (const track of TRACKS) {
      for (const scaleName of Object.keys(SCALES)) {
        const probe = { ...track, scale: scaleName };
        for (let degree = -21; degree <= 42; degree += 1) {
          for (let octave = -1; octave <= 3; octave += 1) {
            const midi = degreeToMidi(probe, degree, octave);
            assert.ok(Number.isInteger(midi), `${track.id} ${scaleName} d=${degree} o=${octave}`);
            assert.ok(Number.isFinite(midi), `${track.id} ${scaleName} d=${degree} o=${octave}`);
          }
        }
      }
    }
  });

  it('maps every authored note to a finite MIDI number', () => {
    for (const track of TRACKS) {
      for (const [name, layer] of authoredLayers(track)) {
        for (const degree of layer.notes) {
          if (degree === NO_NOTE) continue;
          for (const octave of [0, 1]) {
            const midi = degreeToMidi(track, degree, octave);
            assert.ok(
              Number.isFinite(midi),
              `${track.id}.${name} degree ${degree} octave ${octave} -> ${midi}`,
            );
          }
        }
      }
    }
  });
});

describe('phrase progressions', () => {
  it('phrase progressions stay in a playable range', () => {
    const SHIFTED_LAYERS = ['bass', 'acid', 'stab', 'lead', 'hook', 'hookB', 'chop', 'arp'];

    for (const track of TRACKS) {
      assert.ok(Array.isArray(track.prog), `${track.id}: prog is not an array`);
      assert.ok(
        track.prog.length >= 1 && track.prog.length <= 4,
        `${track.id}: prog length ${track.prog.length}`,
      );

      for (const entry of track.prog) {
        assert.ok(Number.isInteger(entry), `${track.id}: prog entry ${entry} is not an integer`);
        assert.ok(entry >= -3 && entry <= 5, `${track.id}: prog entry ${entry} outside [-3, 5]`);

        for (const name of SHIFTED_LAYERS) {
          for (const degree of shiftedDegrees(track, name)) {
            const midi = degreeToMidi(track, degree + entry, 1);
            assert.ok(
              Number.isFinite(midi),
              `${track.id}.${name} degree ${degree}+${entry}: non-finite midi`,
            );
            assert.ok(
              midi >= 0 && midi <= 127,
              `${track.id}.${name} degree ${degree}+${entry}: midi ${midi} outside [0, 127]`,
            );
          }
        }
      }
    }
  });
});

describe('L helper', () => {
  it('pads patterns to 16 steps and marks empty steps as -99', () => {
    const { pat, notes } = L([[0, 0], [15, 7]]);
    assert.equal(pat.length, STEP_COUNT);
    assert.equal(notes.length, STEP_COUNT);
    assert.equal(pat[0], 'x');
    assert.equal(pat[15], 'x');
    assert.equal(notes[0], 0);
    assert.equal(notes[15], 7);
    for (let step = 1; step < 15; step += 1) {
      assert.equal(pat[step], '.');
      assert.equal(notes[step], NO_NOTE);
    }
  });
});
