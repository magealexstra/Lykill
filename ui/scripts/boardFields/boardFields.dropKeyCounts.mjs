/**
 * boardFields.dropKeyCounts -- takes `hardware.totalKeys`, `keysPerBody` and `thumbKeysPerBody` out of every board file
 * under `assets/keyboards`, the counts being read off the switches (`keyCountsOf`). The three entries are cut out of
 * the file's text, so nothing else in a file moves; each result is parsed and compared with the old board minus the
 * three fields, and a file that differs in anything else is left alone and named.
 *
 *   node scripts/boardFields/boardFields.dropKeyCounts.mjs          (rewrite)
 *   node scripts/boardFields/boardFields.dropKeyCounts.mjs --check  (list the files that carry a count; write nothing)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'assets', 'keyboards');
const FIELDS = ['totalKeys', 'keysPerBody', 'thumbKeysPerBody'];
const checkOnly = process.argv.includes('--check');

const boardFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return boardFiles(full);
  return entry.name === 'lykill-board.json' ? [full] : [];
});

/** The text of `field`'s entry (`"field": value`) inside the hardware block's text, with the comma that joins it to a neighbour. */
function withoutEntry(block, field) {
  const entry = new RegExp(`(,?)([ \\t]*\\n)?[ \\t]*"${field}":\\s*(\\{[^{}]*\\}|[^,}\\s]+)(\\s*,)?`);
  const found = entry.exec(block);
  if (!found) return block;
  const [whole, leadingComma, , , trailingComma] = found;
  const before = block.slice(0, found.index);
  const after = block.slice(found.index + whole.length);
  // Cut the entry with its trailing comma when it has one, else with the comma before it.
  if (trailingComma) return before + (leadingComma || '') + after.replace(/^/, '');
  return before + after;
}

/** The file's text with the three hardware entries cut out. */
function withoutCounts(text) {
  const start = text.search(/"hardware":\s*\{/);
  const open = text.indexOf('{', start);
  let depth = 0;
  let close = -1;
  for (let i = open; i < text.length && close < 0; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') { depth -= 1; if (depth === 0) close = i; }
  }
  let block = text.slice(open, close + 1);
  for (const field of FIELDS) block = withoutEntry(block, field);
  return text.slice(0, open) + block + text.slice(close + 1);
}

let edited = 0;
for (const file of boardFiles(root)) {
  const text = fs.readFileSync(file, 'utf8');
  const board = JSON.parse(text);
  if (!board.hardware || !FIELDS.some((field) => field in board.hardware)) continue;
  const expected = structuredClone(board);
  for (const field of FIELDS) delete expected.hardware[field];
  const next = withoutCounts(text);
  try {
    assert.deepStrictEqual(JSON.parse(next), expected);
  } catch {
    console.error(`NOT REWRITTEN (the cut changed more than the three fields): ${path.relative(root, file)}`);
    process.exitCode = 1;
    continue;
  }
  edited += 1;
  if (checkOnly) console.log(path.relative(root, file));
  else fs.writeFileSync(file, next);
}
console.log(`${checkOnly ? 'carrying a count' : 'edited'}: ${edited} file(s)`);
