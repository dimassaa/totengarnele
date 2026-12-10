/**
 * Mixtape recorder. Taps the live master bus into a MediaStreamDestination and
 * lets MediaRecorder encode it locally — no server, no upload, no storage.
 *
 * Created before `audio.init()`: `ctx`/`master` only exist afterwards, so
 * `supported` is a getter evaluated at call time.
 */

const MAX_MINUTES = 5;
const TIMESLICE_MS = 250;

function formatStamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}`
  );
}

/** Filename-safe version of the track title; keeps Cyrillic, drops punctuation. */
function slug(title) {
  return (
    String(title || 'mix')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'mix'
  );
}

function triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking immediately can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function createRecorder(audio) {
  let rec = null;
  let dest = null;
  let chunks = [];
  let startedAt = 0;
  let capTimer = 0;
  // Outcome of the last finished recording, consumed by the UI. Kept apart
  // from start()'s return value so an async error is never reported as saved.
  let lastResult = null;

  const hasApi = () =>
    typeof globalThis.MediaRecorder === 'function' && !!audio && !!audio.ctx && !!audio.master;

  function pickMime() {
    if (typeof globalThis.MediaRecorder.isTypeSupported !== 'function') return '';
    return ['audio/webm;codecs=opus', 'audio/webm'].find((t) =>
      globalThis.MediaRecorder.isTypeSupported(t),
    ) || '';
  }

  function cleanup() {
    clearTimeout(capTimer);
    capTimer = 0;
    if (dest && audio && audio.master) {
      try { audio.master.disconnect(dest); } catch { /* already gone */ }
      try { dest.disconnect(); } catch { /* already gone */ }
    }
    dest = null;
    rec = null;
    chunks = [];
    startedAt = 0;
  }

  function stop() {
    if (!rec || rec.state === 'inactive') return false;
    try {
      rec.stop();
    } catch {
      cleanup();
      return false;
    }
    return true;
  }

  /**
   * @param {number} min hard cap in minutes (5 by default)
   * @returns {{ok: boolean, reason?: string, name?: string}}
   */
  function start(min = MAX_MINUTES) {
    if (rec) return { ok: false, reason: 'recording' };
    if (!hasApi()) return { ok: false, reason: 'unsupported' };
    lastResult = null; // a new take supersedes any unconsumed outcome

    const mime = pickMime();
    const name = `totengarnele-${slug(audio.track?.title)}-${formatStamp(new Date())}.webm`;
    try {
      dest = audio.ctx.createMediaStreamDestination();
      audio.master.connect(dest);
      rec = new globalThis.MediaRecorder(dest.stream, mime ? { mimeType: mime } : undefined);
    } catch {
      cleanup();
      return { ok: false, reason: 'error' };
    }

    const recordedMime = rec.mimeType || mime || 'audio/webm';
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: recordedMime });
      cleanup();
      if (blob.size) {
        triggerDownload(blob, name);
        lastResult = { ok: true, reason: 'saved', name, size: blob.size };
      } else {
        lastResult = { ok: false, reason: 'empty' };
      }
    };
    rec.onerror = () => {
      lastResult = { ok: false, reason: 'error' };
      // MediaRecorder fires `stop` after `error`; detach it so a partial or
      // empty take is never downloaded and reported as saved.
      if (rec) rec.onstop = null;
      cleanup();
    };

    try {
      rec.start(TIMESLICE_MS);
    } catch {
      cleanup();
      return { ok: false, reason: 'error' };
    }
    startedAt = performance.now();
    const capMs = Math.max(1, Number(min) || MAX_MINUTES) * 60000;
    capTimer = setTimeout(() => stop(), capMs);
    return { ok: true, name };
  }

  function isRecording() {
    return !!rec && rec.state === 'recording';
  }

  function elapsedMs() {
    return rec && startedAt ? performance.now() - startedAt : 0;
  }

  /** Returns the outcome of the last finished recording once, then clears it. */
  function takeResult() {
    const result = lastResult;
    lastResult = null;
    return result;
  }

  return {
    /** MediaRecorder exists and the audio graph is live; checked at call time. */
    get supported() {
      return typeof globalThis.MediaRecorder === 'function';
    },
    start,
    stop,
    isRecording,
    elapsedMs,
    takeResult,
  };
}
