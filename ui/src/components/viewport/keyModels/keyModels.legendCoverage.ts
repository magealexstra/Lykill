/**
 * keyModels.legendCoverage -- which characters the legend font can draw. A legend can carry any character (a loaded
 * board file's keymap is not ours), and the text renderer answers a character its font lacks by fetching another font
 * from a public CDN. So a legend is read against the font's own table first: a character the font lacks is drawn as
 * `?` and named once in the log, and the renderer is only ever handed characters its font holds.
 *
 * The font is fetched once (the same file the renderer draws from, `LEGEND_FONT_URL`) and read with opentype.js; until
 * it is read a legend draws nothing. A font that cannot be read is said in the log, and the legends stay undrawn.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';
import { parse, type Font } from 'opentype.js';
import { appendLog } from '@/stores/logStore';
import { LEGEND_FONT_URL } from './keyModels.legendFont';

/** The character a legend shows where the font lacks one. */
const LACKING = '?';

let font: Font | null = null;
let started = false;
const listeners = new Set<() => void>();
/** The characters already named in the log, so each is named once. */
const named = new Set<string>();

function start(): void {
  if (started) return;
  started = true;
  void fetch(LEGEND_FONT_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`${LEGEND_FONT_URL} answered ${response.status}`);
      return response.arrayBuffer();
    })
    .then((bytes) => {
      font = parse(bytes);
      for (const listener of listeners) listener();
    })
    .catch((err: unknown) => {
      appendLog({ level: 'error', source: 'engine', message: `The legend font could not be read, so no keycap legend is drawn: ${String(err)}` });
    });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  start();
  return () => { listeners.delete(listener); };
}

/** `text` as the legend font can draw it: `?` stands for every character the font lacks, each named once in the log. */
function drawable(read: Font, text: string): string {
  let out = '';
  for (const char of text) {
    if (/\s/.test(char) || read.charToGlyphIndex(char) !== 0) {
      out += char;
      continue;
    }
    out += LACKING;
    if (named.has(char)) continue;
    named.add(char);
    const code = (char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');
    appendLog({ level: 'warn', source: 'engine', message: `The legend font has no character "${char}" (U+${code}); the legend "${text}" draws it as ${LACKING}.` });
  }
  return out;
}

/** The reader a key's legends go through: the text as the font can draw it, or '' while the font is not read yet. */
export function useDrawableLegend(): (text: string) => string {
  const read = useSyncExternalStore(subscribe, () => font, () => font);
  return (text) => (read === null ? '' : drawable(read, text));
}
