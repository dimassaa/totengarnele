/**
 * Drum one-shot bank.
 *
 * `rave-kit.wav` is a single 44.1 kHz mono file containing trimmed, normalised
 * hits rendered from two MIT-licensed SoundFonts plus CC0 VCSL percussion.
 * Keeping it in one buffer means one fetch + one decode and instant offset
 * playback for every hit.
 */

export class SampleBank {
  constructor() {
    this.buffer = null;
    this.meta = null;
    this.ready = false;
  }

  async load(ctx, base = `${import.meta.env.BASE_URL}samples/rave-kit`) {
    try {
      const [metaRes, wavRes] = await Promise.all([
        fetch(`${base}.json`),
        fetch(`${base}.wav`),
      ]);
      if (!metaRes.ok || !wavRes.ok) throw new Error(`HTTP ${metaRes.status}/${wavRes.status}`);
      const meta = await metaRes.json();
      const raw = await wavRes.arrayBuffer();
      const buffer = await ctx.decodeAudioData(raw);
      this.meta = meta;
      this.buffer = buffer;
      this.ready = true;
      return true;
    } catch (err) {
      console.warn('[rave] drum samples unavailable, using synthesis only:', err.message);
      this.ready = false;
      return false;
    }
  }

  /**
   * Look up a hit's slice metadata. Kicks also carry `baseHz`, the fundamental
   * measured from the WAV, so callers can tune the sample to the track instead
   * of inventing a playbackRate.
   * @param {string} key
   * @returns {{start:number, dur:number, baseHz?:number}|null}
   */
  hit(key) {
    return this.meta ? this.meta.hits[key] : null;
  }
}
