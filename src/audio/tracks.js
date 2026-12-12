/**
 * Track bank for the TOTENGARNELE set.
 *
 * Everything is synthesised from these numbers: no samples, no network.
 * A track is a 16-step grid (one bar) plus an arrangement of named sections.
 * `steps` pairs are [stepIndex, scaleDegree]; -99 in the generated note grid
 * means "no note on this step".
 */

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

/** Turn [step, degree] pairs into a 16-char hit pattern + 16-slot note grid. */
export const L = (pairs) => {
  const pat = Array(16).fill('.');
  const notes = Array(16).fill(-99);
  for (const [step, degree] of pairs) {
    pat[step] = 'x';
    notes[step] = degree;
  }
  return { pat: pat.join(''), notes };
};

/** Every 16th offbeat: the classic rolling techno bass. */
const ROLL = L([[2, 0], [3, 0], [6, 0], [7, 0], [10, 0], [11, 0], [14, 0], [15, 4]]);
const OFFBEAT = L([[2, 0], [6, 0], [10, 0], [14, 7]]);

const defaultArrange = [['intro', 4], ['build', 4], ['drop', 16], ['break', 8], ['build', 4], ['drop2', 16], ['outro', 8]];

const base = {
  bpm: 142,
  root: 33,
  scale: 'minor',
  prog: [0],
  palette: 'blood',
  swing: 0,
  kick: 'X...x...X...x...',
  kickStyle: {},
  clap: '....x.......x...',
  snare: '',
  hat: 'x.x.x.x.x.x.x.x.',
  openhat: '..x...x...x...x.',
  perc: '',
  percType: 'metal',
  kit: '909',
  shaker: false,
  percSample: null,
  groove: {
    hatGhost: 0.06, clapGhost: 0.22, percGhost: 0, ride: 0, space: 1, human: 1,
  },
  bass: { ...ROLL, cut: 520, res: 5, drive: 1.8, gain: 0.24, style: 'roll' },
  acid: null,
  stab: null,
  pad: null,
  lead: null,
  brk: { pad: true, lead: true, kick: true },
  arrange: defaultArrange,
  fx: { riser: true, impact: true, crash: true },
};

const mk = (o) => ({
  ...base,
  ...o,
  kickStyle: { ...base.kickStyle, ...(o.kickStyle || {}) },
  bass: { ...base.bass, ...(o.bass || {}) },
  brk: { ...base.brk, ...(o.brk || {}) },
  fx: { ...base.fx, ...(o.fx || {}) },
  arrange: o.arrange || defaultArrange,
});

export const TRACKS = [
  {
    id: 'mjasorubka',
    title: 'MEAT GRINDER',
    artist: 'DJ SHRIMP',
    genre: 'HARD TECHNO',
    bpm: 152,
    root: 33,
    scale: 'phrygian',
    prog: [0, 0, 5, 0],
    palette: 'blood',
    kit: '909',
    percSample: 'rim909',
    energy: 0.95,
    // The only drop2 is the opening hook statement, so the default +2 lift
    // would transpose the authored cell; keep it as written.
    lift: 0,
    groove: { hatGhost: 0.08, clapGhost: 0.22, percGhost: 0.05, ride: 0.04, space: 1, human: 0.9 },
    kickStyle: { drive: 3, decay: 0.3, pitch: 46 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x...x...x...x.',
    percType: 'metal',
    // Not the shared ROLL: the grind is a broken 8th figure ending on the
    // fifth, so the bass states a riff instead of a root pedal.
    bass: { ...L([[0, 0], [3, 0], [6, 0], [10, 0], [13, 4]]), cut: 560, res: 6, drive: 2.4, gain: 0.24 },
    acid: {
      ...L([[0, 0], [3, 12], [6, 0], [10, 3], [13, 7], [15, 10]]),
      acc: '..X.....x..X....',
      cut: 1900,
      res: 15,
      gain: 0.15,
      slide: [3, 13],
    },
    stab: {
      steps: [2, 6, 10, 14],
      chords: [[0, 3, 7], [0, 3, 8], [0, 5, 8], [0, 1, 7]],
      cut: 2100,
      gain: 0.17,
      dur: 0.12,
    },
    lead: {
      ...L([[0, 12], [2, 15], [4, 19], [6, 15], [8, 12], [10, 8], [12, 7], [14, 5]]),
      tone: 3200,
      gain: 0.09,
    },
    // Hooks are a separate voice layer (see the engine's `hook`): 16 slots,
    // played in drop2, deliberately different in rhythm and contour from lead.
    // Hook-first form: the only drop2 is the opening one, and its cell is the
    // phrygian flat-second grind. Late `drop` stays raw (no lead, no hook).
    hook: {
      ...L([[0, 7], [2, 8], [6, 7], [8, 11], [10, 8], [14, 7]]),
      voice: 'hoover',
      tone: 1650,
      formant: 800,
      detune: 20,
      gain: 0.08,
      dur: 0.22,
      octave: 1,
    },
    // The authored lead is the first drop2's counter-line only; `brk.lead:false`
    // keeps it out of the break, and there is no second drop2.
    brk: { pad: true, lead: false, kick: true },
    // The 20-bar raw drop gets its drums-only hole mid-drop (bars 10-11)
    // instead of the default first quarter.
    release: [10, 11],
    arrange: [['intro', 4], ['build', 4], ['drop2', 12], ['break', 4], ['build', 2], ['drop', 20], ['outro', 4]],
    fx: { rev: 1, del: 0.9, room: 2, riser: true, impact: true, crash: true },
  },
  {
    id: 'acidtrip',
    title: 'ACID TRIP',
    artist: 'MOLLUSK-303',
    genre: 'ACID TECHNO',
    bpm: 142,
    root: 31,
    scale: 'minor',
    prog: [0, 3, 5, 3],
    palette: 'acid',
    kit: '909',
    swing: 0.12,
    shaker: true,
    ghostKick: true,
    rollingToms: true,
    percSample: 'claves',
    energy: 0.85,
    groove: { hatGhost: 0.12, clapGhost: 0.26, percGhost: 0.06, ride: 0.08, space: 1.05, human: 0.85 },
    kickStyle: { drive: 2.4, decay: 0.42, pitch: 48 },
    hat: 'x.xxx.x.x.xxx.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x...x...x...x.',
    bass: { ...L([[2, 0], [6, 0], [10, 3], [14, 7]]), cut: 400, res: 4, drive: 1.6, gain: 0.2, style: 'sub' },
    acid: {
      ...L([[0, 0], [1, 12], [3, 0], [5, 3], [6, 0], [7, 10], [8, 12], [10, 0], [11, 5], [12, 7], [14, 3], [15, 0]]),
      acc: 'x..X....x..X..x.',
      cut: 2600,
      res: 20,
      gain: 0.15,
      slide: [1, 6, 11, 14],
    },
    stab: { steps: [6, 14], chords: [[0, 3, 7]], cut: 1200, gain: 0.1 },
    pad: { chords: [[0, 3, 7, 10], [0, 5, 7, 10]], cut: 700, gain: 0.09 },
    // The 303 is the lead; the hook is a two-note answer on the offbeats and
    // never doubles the acid. drop2 answers the drop with a raised tail.
    hook: {
      ...L([[3, 7], [7, 6], [11, 7], [15, 9]]),
      voice: 'pluck',
      tone: 2800,
      gain: 0.08,
      dur: 0.3,
      octave: 1,
    },
    hookB: {
      ...L([[3, 7], [7, 6], [11, 9], [15, 10]]),
      voice: 'pluck',
      tone: 2800,
      gain: 0.08,
      dur: 0.3,
      octave: 1,
    },
    hookIn: true,
    // The break is the pad plus the dry 303 hole: no lead, and the acid layer
    // is absent from `break` by design (engine LAYERS).
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 6], ['build', 4], ['drop', 16], ['break', 12], ['drop2', 16], ['outro', 6]],
    fx: { rev: 1.2, del: 1.2, room: 2, riser: true, impact: true, crash: true },
  },
  {
    id: 'schranz',
    title: 'SCHRANZ SLAUGHTER',
    artist: 'CARAPACE',
    genre: 'SCHRANZ',
    bpm: 158,
    root: 34,
    scale: 'phrygian',
    prog: [0, 0, -2, 0],
    palette: 'rust',
    kit: '909',
    percSample: 'cowbell909',
    energy: 0.98,
    groove: { hatGhost: 0.05, clapGhost: 0.18, percGhost: 0.1, ride: 0, space: 0.92, human: 1.15 },
    kick: 'X..x..x.X..x..x.',
    kickStyle: { drive: 5.5, decay: 0.34, pitch: 44 },
    hat: 'x.xxx.xxx.xxx.xx',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    snare: '..x..x..x..x..x.',
    perc: '.x..x..x.x..x..x',
    percType: 'metal',
    bass: { ...L([[0, 0], [3, 0], [6, 1], [10, 0], [14, 0]]), cut: 900, res: 9, drive: 3.2, gain: 0.24 },
    acid: {
      ...L([[2, 0], [5, 1], [9, 0], [13, 6], [14, 1]]),
      acc: '..x..x...x..x...',
      cut: 1500,
      res: 12,
      gain: 0.1,
    },
    // A square woodblock instead of the shared saw stab: short, dry, pitched
    // to the flat second so it reads as percussion.
    stab: { steps: [2, 6, 10, 14], chords: [[0, 1, 7]], wave: 'square', detune: 6, cut: 1300, gain: 0.12, dur: 0.09 },
    hook: {
      ...L([[0, 7], [2, 8], [3, 7], [6, 6], [10, 7], [14, 8]]),
      voice: 'formant',
      formant: 700,
      tone: 1150,
      gain: 0.075,
      dur: 0.1,
      octave: 1,
    },
    hookB: {
      ...L([[0, 7], [2, 8], [3, 7], [6, 6], [10, 7], [14, 1]]),
      voice: 'formant',
      formant: 700,
      tone: 1150,
      gain: 0.075,
      dur: 0.1,
      octave: 1,
    },
    hookIn: true,
    brk: { pad: false, lead: false, kick: true },
    arrange: [['intro', 2], ['build', 2], ['drop', 16], ['break', 2], ['build', 2], ['drop2', 16], ['outro', 2]],
    fx: { rev: 0.85, del: 0.8, room: 0, riser: true, impact: true, crash: true },
  },
  {
    id: 'gabber',
    title: 'GABBER SHRIMP',
    artist: 'KRILL BRIGADE',
    genre: 'GABBER',
    bpm: 178,
    root: 38,
    scale: 'minor',
    prog: [0, 0, 3, 4],
    palette: 'magenta',
    kit: '808',
    percSample: 'claves',
    energy: 1,
    groove: { hatGhost: 0.04, clapGhost: 0.15, percGhost: 0.04, ride: 0, space: 0.88, human: 1 },
    kick: 'X...x...X...x...',
    kickStyle: { drive: 8, decay: 0.5, pitch: 40, tail: 0.18, tailGain: 0.1 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x..x....x..x',
    perc: '..x..x..x..x..x.',
    // Gabber offbeat with a 16th pickup: distinct from every other old bass
    // cell (the bare OFFBEAT belongs to the new dawn track).
    bass: { ...L([[2, 0], [6, 0], [10, 0], [14, 7], [15, 0]]), cut: 720, res: 6, drive: 3.4, gain: 0.25 },
    acid: {
      ...L([[0, 0], [2, 12], [6, 0], [8, 10], [10, 0], [12, 7], [14, 3]]),
      acc: '..X...X...X...X.',
      cut: 2400,
      res: 14,
      gain: 0.12,
    },
    stab: { steps: [2, 6, 10, 14], chords: [[0, 3, 7], [0, 5, 8]], cut: 2400, gain: 0.16 },
    lead: {
      ...L([[0, 12], [2, 15], [3, 12], [5, 10], [7, 7], [8, 12], [10, 19], [12, 15], [14, 12]]),
      tone: 3800,
      detune: 14,
      gain: 0.1,
      octave: 1,
      screech: true,
    },
    leadIn: true,
    pad: { chords: [[0, 3, 7, 10], [0, 3, 7, 12]], cut: 1200, gain: 0.13 },
    // Shouted repeated-note riff: octave 2 keeps it above the screech, and the
    // drop2 mutation turns the last note into the flat seventh an octave up.
    hook: {
      ...L([[0, 7], [1, 7], [4, 10], [8, 7], [9, 7], [12, 6]]),
      voice: 'formant',
      tone: 1900,
      formant: 950,
      gain: 0.09,
      dur: 0.12,
      octave: 2,
    },
    hookB: {
      ...L([[0, 7], [1, 7], [4, 10], [8, 7], [9, 7], [12, 13]]),
      voice: 'formant',
      tone: 1900,
      formant: 950,
      gain: 0.09,
      dur: 0.12,
      octave: 2,
    },
    hookIn: true,
    brk: { pad: false, lead: false, kick: true },
    arrange: [['intro', 4], ['build', 2], ['drop', 8], ['break', 2], ['drop2', 16], ['outro', 2]],
    fx: { rev: 0.8, del: 0.75, room: 1, riser: true, impact: true, crash: true },
  },
  {
    id: 'totentanz',
    title: 'TOTENTANZ',
    artist: 'HYDRA',
    genre: 'INDUSTRIAL',
    bpm: 146,
    root: 28,
    scale: 'phrygian',
    prog: [0, 1, 0, 5],
    palette: 'toxic',
    kit: '909',
    swing: 0.06,
    rollingToms: true,
    percSample: 'conga',
    energy: 0.9,
    groove: { hatGhost: 0.1, clapGhost: 0.28, percGhost: 0.08, ride: 0.06, space: 1.1, human: 1.2 },
    kickStyle: { drive: 4, decay: 0.44, pitch: 45 },
    hat: 'x..x..x.x..x..x.',
    clap: '....x.......x...',
    snare: '........x.......',
    // One extra conga off-16th on the second beat turns two single hits into a
    // short 5-6 roll; the rest of the pattern stays untouched.
    perc: '.x.x.xx..x.x..x.',
    percType: 'metal',
    // Industrial bass riff instead of a root pedal: root, fifth, root,
    // flat seventh, flat second. The 300 Hz cut keeps it under the cluster.
    bass: { ...L([[0, 0], [4, 4], [6, 0], [10, 6], [14, 1]]), cut: 300, res: 8, drive: 3.2, gain: 0.24 },
    acid: {
      ...L([[4, 12], [7, 0], [12, 1], [15, 0]]),
      acc: '...x...x....x...',
      cut: 1100,
      res: 16,
      gain: 0.1,
    },
    // Four saws make the flat-second cluster a wall, not a two-voice pad.
    // `inDrop` puts the drone under both drops; the 12-bar break holds it.
    pad: {
      chords: [[0, 1, 7, 8], [0, 1, 6, 7]], voices: 4, cut: 500, gain: 0.14, inDrop: true,
    },
    // Square wave at 700 Hz reads as a struck metal plate rather than a chord.
    stab: {
      steps: [2, 10], chords: [[0, 1, 7]], wave: 'square', cut: 700, dur: 0.35, gain: 0.12,
    },
    // Ritual bell: one low pluck per beat with a long ring, so it answers the
    // pad cluster instead of doubling it.
    hook: {
      ...L([[1, 0], [5, 1], [9, 3], [13, 1]]),
      voice: 'pluck',
      tone: 1600,
      gain: 0.07,
      dur: 0.45,
      octave: 1,
    },
    // drop2 adds the returning root on the last step and stretches the bell
    // release so step 9 rings through the bar line.
    hookB: {
      ...L([[1, 0], [5, 1], [9, 3], [13, 1], [15, 0]]),
      voice: 'pluck',
      tone: 1600,
      gain: 0.07,
      dur: 0.7,
      octave: 1,
    },
    hookIn: true,
    // No second build: the break's own riser slams straight into drop2. The
    // 12-bar break keeps pad and kick but deliberately has no lead.
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 12], ['build', 4], ['drop', 12], ['break', 12], ['drop2', 16], ['outro', 4]],
    fx: { rev: 1.25, del: 1.1, room: 0, riser: true, impact: true, crash: true },
  },
  {
    id: 'trance',
    title: 'TRANCE HYPNOSIS',
    artist: 'DJ AQUARIUM',
    genre: 'HARD TRANCE',
    bpm: 150,
    root: 36,
    scale: 'minor',
    prog: [0, 5, 3, 4],
    palette: 'violet',
    kit: '909',
    shaker: true,
    percSample: 'rim909',
    energy: 0.88,
    groove: { hatGhost: 0.12, clapGhost: 0.2, percGhost: 0.03, ride: 0.1, space: 1.15, human: 0.9 },
    kickStyle: { drive: 3, decay: 0.4, pitch: 48 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x...x...x...x.',
    // Rolling offbeat with a 16th pickup, not the shared ROLL: the pickup
    // pushes into the next bar while the offbeat stays clear for the kick.
    bass: { ...L([[2, 0], [6, 0], [10, 3], [14, 7], [15, 0]]), cut: 700, res: 5, drive: 1.6, gain: 0.22 },
    // Two hits a bar instead of four: the pad and arp carry the harmony.
    stab: {
      steps: [2, 10], chords: [[0, 3, 7], [0, 5, 8], [0, 3, 10], [0, 5, 7]], cut: 2600, gain: 0.1,
    },
    // Supersaw wall: six detuned saws per chord tone, in the drops and the
    // 12-bar breakdown, which is where hard trance earns its lift.
    pad: {
      chords: [[0, 3, 7, 10], [0, 5, 8, 12], [0, 3, 7, 10], [0, 3, 8, 10]],
      voices: 6,
      supersaw: true,
      inDrop: true,
      cut: 1600,
      gain: 0.13,
    },
    // The old 16th lead is now the arp layer, one octave down so it shimmers
    // under the hook instead of doubling it. Same contour, no lead layer.
    arp: {
      ...L([[0, 0], [1, 3], [2, 7], [3, 10], [4, 12], [5, 10], [6, 7], [7, 3],
        [8, 0], [9, 3], [10, 7], [11, 12], [12, 7], [13, 3], [14, 0], [15, -5]]),
      cut: 2600, res: 9, gain: 0.055, dur: 0.08,
    },
    // Singable phrase with rests at 5-7 and 10-11: the pad asks over two bars,
    // the hook answers. No `hookIn` — it only enters in drop2.
    hook: {
      ...L([[0, 11], [3, 14], [4, 12], [8, 9], [12, 7], [14, 9]]),
      voice: 'formant',
      tone: 2200,
      formant: 1000,
      gain: 0.075,
      dur: 0.22,
      octave: 2,
    },
    // drop2 keeps the head and rewrites the tail a third up.
    hookB: {
      ...L([[0, 11], [3, 14], [4, 12], [8, 11], [12, 9], [14, 11]]),
      voice: 'formant',
      tone: 2200,
      formant: 1000,
      gain: 0.075,
      dur: 0.22,
      octave: 2,
      gate: 'xxxxxxxxxxxxxxxxx.......x.......',
    },
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 16], ['build', 8], ['drop', 16], ['break', 12], ['build', 8], ['drop2', 20], ['outro', 4]],
    fx: { rev: 1.35, del: 1.2, room: 3, riser: true, impact: true, crash: true },
  },
  {
    id: 'psy',
    title: 'PSYCHO AQUARIUM',
    artist: 'SHRIMP SHAMAN',
    genre: 'PSYTRANCE',
    bpm: 146,
    root: 33,
    scale: 'phrygian',
    prog: [0, 0, 1, 0],
    palette: 'teal',
    kit: '909',
    shaker: true,
    percSample: 'conga',
    energy: 0.92,
    groove: { hatGhost: 0.14, clapGhost: 0.22, percGhost: 0.05, ride: 0.08, space: 1.1, human: 0.85 },
    kickStyle: { drive: 3.6, decay: 0.36, pitch: 47 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x..x..x..x..x.',
    // The 12-note gallop is the rhythm section and the identity: keep every
    // step, tighten the filter and drive so it reads as one rolling figure.
    bass: {
      ...L([[1, 0], [2, 0], [3, 0], [5, 0], [6, 0], [7, 0], [9, 0], [10, 0], [11, 0], [13, 0], [14, 0], [15, 7]]),
      cut: 420, res: 9, drive: 2.4, gain: 0.24,
    },
    acid: {
      ...L([[0, 0], [2, 12], [4, 3], [6, 19], [8, 0], [10, 7], [12, 12], [14, 15]]),
      acc: 'x..x..x..x..x..x',
      cut: 1500,
      res: 15,
      gain: 0.14,
    },
    stab: { steps: [4, 12], chords: [[0, 3, 7]], cut: 1600, gain: 0.08 },
    // A quiet two-voice bed, no supersaw: psy is continuous, not a wall.
    pad: { chords: [[0, 3, 7, 10], [0, 5, 7, 10]], cut: 900, gain: 0.1 },
    // Shaman call on the offbeats only, with the register lifted an octave so
    // it sits above the gallop. No lead layer: gallop plus call is the whole
    // melodic identity.
    hook: {
      ...L([[2, 8], [6, 7], [10, 8], [14, 13]]),
      voice: 'formant',
      tone: 1500,
      formant: 1100,
      gain: 0.07,
      dur: 0.18,
      octave: 2,
    },
    // drop2 doubles the first call a step higher; the rest of the cell repeats.
    hookB: {
      ...L([[2, 9], [6, 7], [10, 8], [14, 13]]),
      voice: 'formant',
      tone: 1500,
      formant: 1100,
      gain: 0.07,
      dur: 0.18,
      octave: 2,
    },
    hookIn: true,
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 8], ['build', 4], ['drop', 24], ['break', 4], ['build', 4], ['drop2', 24], ['outro', 4]],
    fx: { rev: 1.15, del: 1.25, room: 3, riser: true, impact: true, crash: true },
  },
  {
    id: 'electro',
    title: 'ELECTRO KRILL',
    artist: 'ROBO CRAB',
    genre: 'ELECTRO',
    bpm: 132,
    root: 37,
    scale: 'minor',
    prog: [0, 3, 5, 3],
    palette: 'cyan',
    kit: '808',
    swing: 0.05,
    shaker: true,
    energy: 0.7,
    groove: { hatGhost: 0.08, clapGhost: 0.2, percGhost: 0.09, ride: 0, space: 1, human: 1.1 },
    kick: 'X.....x...x..x..',
    kickStyle: { drive: 2.6, decay: 0.34, pitch: 50 },
    clap: '....x.......x...',
    snare: '..x....x..x...x.',
    hat: 'x.xxx.x.x.xxx.x.',
    openhat: '..x...x...x...x.',
    // Conga accent instead of claves: one woody hit per beat cluster against
    // the syncopated 808 kick and the authored snare.
    perc: '.x..x..x..x..x..',
    percType: 'wood',
    percSample: 'conga',
    // 808 sub with a five-note phrase: root, root, fourth, root, minor sixth.
    // The short round gate leaves the low end to the kick in the drops.
    bass: { ...L([[0, 0], [3, 0], [6, 3], [10, 0], [13, 5]]), cut: 240, res: 8, drive: 2.2, gain: 0.24, style: 'sub' },
    stab: { steps: [2, 7, 10, 14], chords: [[0, 3, 7], [0, 3, 8], [0, 5, 7]], cut: 2000, gain: 0.13 },
    // Low filtered bed under the 808, no supersaw.
    pad: { chords: [[0, 3, 7, 10]], cut: 700, gain: 0.1 },
    lead: {
      ...L([[0, 12], [3, 12], [6, 15], [9, 12], [12, 10], [15, 7]]),
      tone: 2400,
      gain: 0.07,
      pluck: true,
    },
    // The chop is the hook: a formant vowel on the robot motif. It is in
    // LAYERS.drop and LAYERS.drop2, so it needs no `hook` and no `hookIn`;
    // the old pluck hook is removed rather than doubled.
    chop: {
      ...L([[0, 7], [2, 7], [3, 10], [6, 7], [8, 11], [10, 10], [14, 7]]),
      formant: 800, tone: 2400, gain: 0.1, dur: 0.16,
    },
    brk: { pad: true, lead: false, kick: true },
    // Long 12-bar mix-out: electro is a DJ tool, not a closer.
    arrange: [['intro', 8], ['build', 4], ['drop', 16], ['break', 8], ['build', 4], ['drop2', 12], ['outro', 12]],
    fx: { rev: 1, del: 1.35, room: 1, riser: true, impact: true, crash: true },
  },
  {
    id: 'minimal',
    title: 'MINIMAL MONOLITH',
    artist: 'SILENT CRAB',
    genre: 'MINIMAL',
    bpm: 128,
    root: 29,
    scale: 'minor',
    prog: [0, 0, 4, 0],
    palette: 'amber',
    kit: '909',
    swing: 0.15,
    shaker: true,
    ghostKick: true,
    rollingToms: true,
    // Maracas instead of claves: the sparse perc hits are the only treble
    // detail, and `groove.ride` adds an occasional ride ghost (roughly one
    // every eight bars), not a hit on every drop bar.
    percSample: 'maracas909',
    energy: 0.55,
    groove: { hatGhost: 0.03, clapGhost: 0.1, percGhost: 0.02, ride: 0.03, space: 0.9, human: 1 },
    kickStyle: { drive: 2, decay: 0.48, pitch: 46 },
    hat: 'x..x..x.x..x..x.',
    openhat: '',
    clap: '........x.......',
    perc: '....x......x....',
    percType: 'wood',
    // Subtraction: one sub pulse under the sparse kit. The 260 Hz cut keeps
    // the sine fundamental as the only low information.
    bass: { ...L([[2, 0], [6, 3], [10, 0], [14, 7]]), cut: 260, res: 3, drive: 1.4, gain: 0.22, style: 'sub' },
    pad: { chords: [[0, 3, 7, 10]], cut: 600, gain: 0.1 },
    // One-note quarter pulse with an octave answer: the gap is the motif.
    // No lead and no stab. The primary pulse enters with the first drop;
    // drop2 answers it with the flat seventh instead of repeating it.
    hook: {
      ...L([[3, 7], [7, 7], [11, 7], [15, 14]]),
      voice: 'formant',
      formant: 600,
      tone: 700,
      gain: 0.07,
      dur: 0.2,
      octave: 1,
      gate: 'xxxxxxxxxxxxxxxx...x...........x',
    },
    // drop2 answers the octave with the flat seventh instead of repeating it.
    hookB: {
      ...L([[3, 7], [7, 7], [11, 7], [15, 6]]),
      voice: 'formant',
      formant: 600,
      tone: 700,
      gain: 0.07,
      dur: 0.2,
      octave: 1,
    },
    hookIn: true,
    brk: { pad: true, lead: false, kick: true },
    // The 24-bar drop needs its drums-only hole later than the default bars
    // 5-6, so the release lands mid-drop instead of the first quarter.
    release: [10, 11],
    arrange: [['intro', 24], ['build', 8], ['drop', 24], ['break', 8], ['build', 8], ['drop2', 16], ['outro', 12]],
    fx: { rev: 1.1, del: 1, room: 0, riser: true, impact: true, crash: true },
  },
  {
    id: 'breakbeat',
    title: 'BREAKBEAT BUNKER',
    artist: 'BROKEN TAIL',
    genre: 'BREAKBEAT',
    bpm: 140,
    root: 31,
    scale: 'minor',
    prog: [0, 5, 3, 5],
    palette: 'lime',
    kit: '909',
    swing: 0.03,
    shaker: true,
    // Conga turns the authored metal perc line into a tom/conga accent against
    // the broken kick and snare.
    percSample: 'conga',
    energy: 0.82,
    groove: { hatGhost: 0.1, clapGhost: 0.25, percGhost: 0.07, ride: 0.03, space: 1.05, human: 1.2 },
    kick: 'X.....x...x....x',
    kickStyle: { drive: 3, decay: 0.32, pitch: 50 },
    clap: '....x.......x...',
    snare: '..x...x.x.x...x.',
    hat: 'x.xxx.xxx.xxx.x.',
    openhat: '......x.......x.',
    perc: 'x..x..x...x..x..',
    percType: 'wood',
    // 909 sub with a syncopated five-note answer: root, root, fifth, root,
    // flat third. It no longer shares a step set with electro's sub line.
    bass: { ...L([[0, 0], [3, 0], [7, 5], [10, 0], [14, 3]]), cut: 320, res: 8, drive: 2.6, gain: 0.23, style: 'sub' },
    stab: { steps: [2, 7, 11, 14], chords: [[0, 3, 7], [0, 5, 8]], cut: 2200, gain: 0.13 },
    // The pad is a break/outro colour only: it is deliberately absent from
    // the drops, where the broken kit and the sub carry the track.
    pad: { chords: [[0, 3, 7, 10]], cut: 700, gain: 0.12 },
    // Broken five-note answer to the snare fill, lifted an octave above the
    // sub so it reads as a separate voice.
    hook: {
      ...L([[0, 9], [3, 7], [7, 11], [10, 9], [13, 7]]),
      voice: 'pluck',
      tone: 2200,
      gain: 0.08,
      dur: 0.16,
      octave: 2,
    },
    // drop2 shifts the last note down to the flat seventh.
    hookB: {
      ...L([[0, 9], [3, 7], [7, 11], [10, 9], [13, 6]]),
      voice: 'pluck',
      tone: 2200,
      gain: 0.08,
      dur: 0.16,
      octave: 2,
      gate: 'xxxxxxxxxxxxxxxxx......x.....x..',
    },
    hookIn: true,
    // No opening build: the intro slams into the drop, and the break keeps
    // pad and kick but no lead.
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 8], ['drop', 12], ['break', 8], ['build', 4], ['drop2', 16], ['outro', 8]],
    fx: { rev: 0.95, del: 1.15, room: 1, riser: true, impact: true, crash: true },
  },
  {
    id: 'darkdisco',
    title: 'DARK DISCO',
    artist: 'COUNT SQUID',
    genre: 'DARK DISCO',
    bpm: 124,
    root: 35,
    scale: 'dorian',
    prog: [0, 3, 4, 3],
    palette: 'ice',
    kit: '808',
    swing: 0.13,
    shaker: true,
    rollingToms: true,
    percSample: 'conga',
    energy: 0.6,
    groove: { hatGhost: 0.08, clapGhost: 0.22, percGhost: 0.06, ride: 0, space: 1.1, human: 1 },
    kickStyle: { drive: 2.2, decay: 0.46, pitch: 46 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '.....x.....x....',
    percType: 'wood',
    // Live disco bass: a short funk note with octave jumps on 7/3/5, so the
    // line moves instead of pedalling the root.
    bass: { ...L([[0, 0], [3, 7], [6, 3], [10, 0], [13, 5]]), cut: 700, res: 7, drive: 2.4, gain: 0.23, style: 'funk' },
    // Wide detuned saw stab, longer than the shared hit, so the chord reads as
    // a disco section hit rather than a percussive tick.
    stab: {
      steps: [2, 6, 10, 14],
      chords: [[0, 3, 7], [0, 5, 8], [0, 3, 10]],
      wave: 'sawtooth',
      detune: 16,
      cut: 1400,
      gain: 0.13,
      dur: 0.22,
    },
    // Four chords in the phrase; the engine transposes the pad with the same
    // `prog` shift as the bass and hook, so the dorian mode is audible.
    pad: {
      chords: [[0, 3, 7, 10], [0, 5, 8, 10], [0, 3, 7, 12], [0, 5, 7, 10]],
      cut: 1000, gain: 0.12, inDrop: true,
    },
    // Descending dorian line, one note per three steps, with rests between.
    hook: {
      ...L([[0, 14], [3, 12], [6, 11], [9, 9], [12, 7], [15, 5]]),
      voice: 'formant',
      formant: 700,
      tone: 1400,
      gain: 0.08,
      dur: 0.24,
      octave: 1,
    },
    // drop2 resolves the descent to the flat third instead of repeating it.
    hookB: {
      ...L([[0, 14], [3, 12], [6, 11], [9, 9], [12, 7], [15, 4]]),
      voice: 'formant',
      formant: 700,
      tone: 1400,
      gain: 0.08,
      dur: 0.24,
      octave: 1,
      gate: 'xxxxxxxxxxxxxxxxx..x..x..x..x...',
    },
    hookIn: true,
    brk: { pad: true, lead: false, kick: true },
    // A 20-bar drop needs the drums-only hole at its own midpoint, not at the
    // default bars 5-6.
    release: [8, 9],
    arrange: [['intro', 16], ['build', 4], ['drop', 20], ['break', 4], ['build', 4], ['drop2', 20], ['outro', 12]],
    fx: { rev: 1.2, del: 1, room: 2, riser: true, impact: true, crash: true },
  },
  {
    id: 'hell',
    title: 'FINAL HELL',
    artist: 'SHRIMP CHOIR',
    genre: 'HARDCORE',
    bpm: 170,
    root: 30,
    scale: 'phrygian',
    prog: [0, 0, 1, 4],
    palette: 'inferno',
    kit: '808',
    percSample: 'cowbell',
    energy: 1,
    groove: { hatGhost: 0.05, clapGhost: 0.18, percGhost: 0.05, ride: 0, space: 0.9, human: 1 },
    kick: 'X...x...X...x...',
    kickStyle: { drive: 9, decay: 0.52, pitch: 38, tail: 0.16, tailGain: 0.1 },
    hat: 'x.xxx.x.x.xxx.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    snare: '........x...x...',
    perc: '..x..x..x..x..x.',
    // Same ROLL rhythm and authored drive; only the gain is raised so the pedal
    // holds under the dense 808 wall. No engine clamp change.
    bass: { ...L([[2, 0], [3, 0], [6, 0], [7, 0], [10, 0], [11, 0], [14, 0], [15, -1]]), cut: 800, res: 7, drive: 4, gain: 0.25 },
    acid: {
      ...L([[0, 0], [4, 12], [8, 3], [12, 7], [15, 13]]),
      acc: 'x...x...x...x..X',
      cut: 2200,
      res: 17,
      gain: 0.13,
    },
    stab: { steps: [2, 6, 10, 14], chords: [[0, 1, 7], [0, 3, 7]], cut: 1800, gain: 0.18 },
    // Screech in octave 1 against a hook in octave 2: the two lines never
    // pile into the same register, and the lead enters with the first drop.
    lead: {
      ...L([[0, 12], [2, 13], [4, 12], [6, 7], [8, 12], [10, 15], [12, 19], [14, 12]]),
      tone: 3600,
      detune: 16,
      gain: 0.09,
      screech: true,
      octave: 1,
    },
    leadIn: true,
    // Five-voice choir wall: the flat-second cluster is the colour, and the
    // pad is in the drops as well as the break.
    pad: {
      chords: [[0, 1, 7, 8], [0, 3, 7, 10], [0, 1, 7, 12], [0, 5, 7, 8]],
      voices: 5,
      supersaw: true,
      cut: 600,
      gain: 0.16,
      inDrop: true,
    },
    // Tritone/♭2 stab above the wall, short hits with holes at 2-3, 5-7, 9-11.
    hook: {
      ...L([[0, 14], [1, 8], [4, 14], [8, 13], [12, 7]]),
      voice: 'formant',
      formant: 1200,
      tone: 1500,
      gain: 0.09,
      dur: 0.12,
      octave: 2,
    },
    // drop2 adds the flat second on 14 without changing the head.
    hookB: {
      ...L([[0, 14], [1, 8], [4, 14], [8, 13], [12, 7], [14, 8]]),
      voice: 'formant',
      formant: 1200,
      tone: 1500,
      gain: 0.09,
      dur: 0.12,
      octave: 2,
    },
    hookIn: true,
    // A 2-bar break is a hole, not a breakdown; the kick keeps the pulse.
    brk: { pad: true, lead: false, kick: true },
    arrange: [['intro', 4], ['build', 4], ['drop', 16], ['break', 2], ['drop2', 20], ['outro', 4]],
    fx: { rev: 0.95, del: 0.7, room: 1, riser: true, impact: true, crash: true },
  },
  {
    id: 'hardstyle',
    title: 'HARDSTYLE TIDE',
    artist: 'TIDE BRIGADE',
    genre: 'HARDSTYLE',
    bpm: 155,
    root: 32,
    scale: 'harmonic',
    prog: [0, 5, 3, 4],
    palette: 'pink',
    kit: '808',
    percSample: 'cowbell909',
    energy: 0.93,
    groove: { hatGhost: 0.06, clapGhost: 0.2, percGhost: 0.04, ride: 0, space: 1, human: 1 },
    kickStyle: { drive: 5, decay: 0.5, pitch: 42, tail: 0.2, tailGain: 0.09 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x...x...x...x.',
    // Real reverse: the engine swells into the peak and opens the filter, so
    // the offbeat answer has the hardstyle rise instead of a saw attack.
    bass: { ...L([[2, 0], [6, 0], [10, 0], [14, 0]]), cut: 900, res: 8, drive: 2.2, gain: 0.24, style: 'reverse' },
    stab: { steps: [2, 6, 10, 14], chords: [[0, 3, 7], [0, 5, 7]], cut: 2200, gain: 0.14 },
    // Four-voice euphoric wall, present in the drops; the 16-bar break is the
    // track's identity, so the pad carries it with the lead.
    pad: {
      chords: [[0, 3, 7, 10], [0, 3, 7, 11], [0, 5, 7, 10], [0, 3, 8, 10]],
      voices: 4,
      cut: 1200,
      gain: 0.16,
      inDrop: true,
    },
    // Screech in octave 1, hook in octave 2: the lead answers the reverse bass
    // while the hook holds the harmonic leading-tone line above it.
    lead: {
      ...L([[0, 12], [2, 15], [4, 19], [6, 15], [8, 12], [10, 7], [12, 10], [14, 12]]),
      tone: 3200,
      detune: 14,
      gain: 0.1,
      screech: true,
      octave: 1,
    },
    leadIn: true,
    // Harmonic leading-tone line: 14, 13, 11, 9, 11, 13.
    hook: {
      ...L([[0, 14], [2, 13], [4, 11], [8, 9], [10, 11], [12, 13]]),
      voice: 'pluck',
      tone: 3000,
      gain: 0.09,
      dur: 0.14,
      octave: 2,
    },
    // drop2 ends on the fifth (11) instead of the leading tone, so the final
    // statement closes rather than repeats.
    hookB: {
      ...L([[0, 14], [2, 13], [4, 11], [8, 9], [10, 11], [12, 11]]),
      voice: 'pluck',
      tone: 3000,
      gain: 0.09,
      dur: 0.14,
      octave: 2,
    },
    hookIn: true,
    // Euphoric 16-bar breakdown with pad and lead; the break keeps all three.
    brk: { pad: true, lead: true, kick: true },
    arrange: [['intro', 8], ['build', 4], ['drop', 12], ['break', 16], ['build', 8], ['drop2', 16], ['outro', 4]],
    fx: { rev: 1.25, del: 0.9, room: 2, riser: true, impact: true, crash: true },
  },
  {
    id: 'dustpump',
    title: 'DUST PUMP',
    artist: 'GROOVE SHRIMP',
    genre: 'HARD GROOVE',
    bpm: 146,
    root: 31,
    scale: 'dorian',
    prog: [0, 3, 4, 3],
    palette: 'amber',
    kit: '909',
    swing: 0.12,
    shaker: true,
    rollingToms: true,
    ghostKick: true,
    percSample: 'cowbell909',
    energy: 0.88,
    groove: { hatGhost: 0.12, clapGhost: 0.26, percGhost: 0.09, ride: 0.04, space: 1, human: 1.15 },
    kick: 'X...x...X...x...',
    kickStyle: { drive: 3.2, decay: 0.4, pitch: 48 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '....x..x....x...',
    percType: 'metal',
    bass: {
      ...L([[2, 0], [3, 7], [6, 0], [7, 4], [10, 0], [11, 7], [14, 0], [15, 4]]),
      cut: 620, res: 7, drive: 2.4, gain: 0.24, style: 'funk',
    },
    stab: {
      steps: [2, 5, 10, 13],
      chords: [[0, 3, 7], [0, 3, 8], [0, 5, 8], [0, 1, 7]],
      cut: 1800, gain: 0.15,
    },
    chop: {
      ...L([[0, 0], [3, 7], [6, 4], [10, 0], [13, 7]]),
      formant: 900, tone: 2600, gain: 0.1, dur: 0.16,
    },
    hook: {
      ...L([[0, 12], [3, 15], [6, 12], [10, 19], [14, 15]]),
      voice: 'pluck',
      tone: 2800,
      gain: 0.08,
      dur: 0.13,
    },
    arrange: [['intro', 4], ['build', 2], ['drop', 16], ['break', 4], ['build', 2], ['drop2', 12], ['outro', 4]],
  },
  {
    id: 'jungle',
    title: 'SHRIMP JUNGLE',
    artist: 'KRILL COMMANDO',
    genre: 'JUNGLE',
    bpm: 168,
    root: 33,
    scale: 'minor',
    prog: [0, 0, 5, 3],
    palette: 'lime',
    kit: '808',
    shaker: true,
    percSample: 'rim909',
    energy: 0.95,
    groove: { hatGhost: 0.12, clapGhost: 0.18, percGhost: 0.08, ride: 0, space: 1.05, human: 1.25 },
    kick: 'X..x..X...x..X..',
    kickStyle: { drive: 3.8, decay: 0.38, pitch: 46 },
    hat: 'x.xxx.x.x.xxx.x.',
    openhat: '..x...x...x...x.',
    clap: '............x...',
    snare: '....x..x..x.x...',
    perc: '..x...x..x...x..',
    percType: 'metal',
    bass: { ...ROLL, cut: 420, res: 4, drive: 3, gain: 0.26 },
    stab: { steps: [6, 14], chords: [[0, 3, 7], [0, 5, 8]], cut: 1500, gain: 0.1 },
    hook: {
      ...L([[0, 12], [2, 15], [6, 19], [10, 15], [12, 12], [14, 10]]),
      voice: 'formant',
      formant: 1100,
      tone: 1600,
      gain: 0.075,
      dur: 0.14,
    },
    arrange: [['intro', 4], ['build', 4], ['drop', 16], ['break', 8], ['build', 4], ['drop2', 16], ['outro', 8]],
  },
  {
    id: 'dawn',
    title: 'COLD DAWN',
    artist: 'AURORA SHRIMP',
    genre: 'PROGRESSIVE TRANCE',
    bpm: 136,
    root: 34,
    scale: 'minor',
    prog: [0, 5, 3, 4],
    palette: 'ice',
    kit: '909',
    shaker: true,
    percSample: 'rim909',
    energy: 0.8,
    groove: { hatGhost: 0.1, clapGhost: 0.16, percGhost: 0.02, ride: 0.08, space: 1.15, human: 0.85 },
    kick: 'X...x...X...x...',
    kickStyle: { drive: 2.4, decay: 0.44, pitch: 49 },
    hat: 'x.x.x.x.x.x.x.x.',
    openhat: '..x...x...x...x.',
    clap: '....x.......x...',
    perc: '..x...x...x...x.',
    bass: { ...OFFBEAT, cut: 520, res: 4, drive: 1.8, gain: 0.22 },
    stab: { steps: [2, 6, 10, 14], chords: [[0, 3, 7], [0, 5, 8]], cut: 2200, gain: 0.12 },
    pad: {
      chords: [[0, 3, 7], [0, 5, 8], [0, 3, 10], [0, 4, 7]],
      cut: 1500, gain: 0.14, supersaw: true, inDrop: true,
    },
    arp: {
      ...L([[0, 0], [1, 4], [2, 7], [3, 4], [4, 0], [5, 4], [6, 7], [7, 4],
        [8, 0], [9, 4], [10, 7], [11, 4], [12, 0], [13, 4], [14, 7], [15, 4]]),
      cut: 2600, res: 9, gain: 0.055, dur: 0.08,
    },
    lead: {
      ...L([[0, 12], [4, 15], [8, 19], [12, 15]]),
      tone: 3000,
      gain: 0.08,
    },
    hook: {
      ...L([[0, 12], [2, 19], [6, 15], [10, 19], [14, 12]]),
      voice: 'hoover',
      tone: 2200,
      formant: 900,
      detune: 12,
      gain: 0.075,
      dur: 0.2,
    },
    arrange: [['intro', 8], ['build', 8], ['drop', 16], ['break', 16], ['build', 4], ['drop2', 16], ['outro', 8]],
  },
].map(mk);

export function sectionForBar(track, bar) {
  let acc = 0;
  for (const [name, bars] of track.arrange) {
    if (bar < acc + bars) {
      const inSection = bar - acc;
      return {
        name,
        bars,
        index: inSection,
        total: acc + bars,
        first: inSection === 0,
        last: inSection === bars - 1,
        progress: (inSection + 1) / bars,
      };
    }
    acc += bars;
  }
  const [name, bars] = track.arrange[track.arrange.length - 1];
  return { name, bars, index: bars - 1, total: acc, first: false, last: true, progress: 1 };
}

export function totalBars(track) {
  return track.arrange.reduce((n, [, b]) => n + b, 0);
}

export function degreeToMidi(track, degree, octave = 0) {
  const scale = SCALES[track.scale] || SCALES.minor;
  const oct = Math.floor(degree / 7);
  const idx = ((degree % 7) + 7) % 7;
  return track.root + octave * 12 + oct * 12 + scale[idx];
}
