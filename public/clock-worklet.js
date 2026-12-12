/**
 * Scheduler clock for the rave engine.
 *
 * One tick every 1024 rendered frames (about 21 ms at 48 kHz), which is the
 * lookahead granularity the engine needs. It runs on the audio thread, so a
 * backgrounded tab keeps time even when `setInterval` is throttled to 1 Hz.
 * The processor emits silence; the engine only listens to its port.
 */
class RaveClockProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._frames = 0;
  }

  process(inputs, outputs) {
    // The node is created with one silent output so the graph pulls it. If a
    // host gives no output buffer, fall back to the standard render quantum.
    const output = outputs[0];
    const frames = output && output[0] ? output[0].length : 128;
    this._frames += frames;
    if (this._frames >= 1024) {
      this._frames -= 1024;
      this.port.postMessage({ frames: 1024 });
    }
    return true;
  }
}

registerProcessor('rave-clock', RaveClockProcessor);
