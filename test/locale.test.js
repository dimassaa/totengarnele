/**
 * Locale guard: the shipped site must not contain Cyrillic text.
 *
 * A stray Cyrillic string in markup, the service worker or a worklet escapes
 * the UI review because those files are not imported by the test suite. This
 * test scans the actual shipped files, not a curated sample.
 *
 * Deliberately excluded: `test/` (fixtures may be non-English), `docs/`,
 * `README.md`, `public/samples/` (third-party assets) and `node_modules`.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Shipped files that the recursive `src` JavaScript sweep does not cover. */
const EXPLICIT_FILES = [
  'index.html',
  'public/manifest.webmanifest',
  'public/sw.js',
  'public/clock-worklet.js',
  'public/icon.svg',
  'src/style.css',
  'src/fonts.css',
];

const CYRILLIC = /[\u0400-\u04FF]/;

/** Every `.js` file under `dir`, recursively, as repo-relative paths. */
const jsFilesUnder = (dir) => {
  const found = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const relative = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...jsFilesUnder(relative));
    else if (entry.isFile() && entry.name.endsWith('.js')) found.push(relative);
  }
  return found;
};

/** Repo-relative paths of every file the guard must cover. */
const filesToScan = () => [...EXPLICIT_FILES, ...jsFilesUnder('src')];

/**
 * First Cyrillic character in `text` with its one-based line and column, or
 * `null`. Line/column matter: the raw index is useless in a minified line.
 */
const firstCyrillic = (text) => {
  const match = CYRILLIC.exec(text);
  if (!match) return null;
  const before = text.slice(0, match.index);
  const line = before.split('\n').length;
  const column = match.index - before.lastIndexOf('\n');
  return { char: match[0], line, column };
};

describe('locale guard', () => {
  it('site files contain no Cyrillic', () => {
    const files = filesToScan();
    // A vacuous scan would pass forever, so pin the coverage to the known set.
    for (const required of ['index.html', 'src/main.js']) {
      assert.ok(files.includes(required), `scan list is missing ${required}`);
    }

    // The document language must match the English-only UI; a stale `lang`
    // makes screen readers mispronounce the whole page.
    const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.match(
      html,
      /<html\b[^>]*\blang="en"/,
      'index.html must declare <html lang="en">',
    );

    const violations = [];
    for (const file of files) {
      const text = readFileSync(path.join(ROOT, file), 'utf8');
      const hit = firstCyrillic(text);
      if (!hit) continue;
      violations.push(
        `${file}:${hit.line}:${hit.column} "${hit.char}" (U+${hit.char
          .codePointAt(0)
          .toString(16)
          .toUpperCase()
          .padStart(4, '0')})`,
      );
    }

    assert.deepEqual(violations, [], `Cyrillic text found in shipped files:\n${violations.join('\n')}`);
  });
});
