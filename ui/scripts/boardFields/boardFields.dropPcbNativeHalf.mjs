/**
 * boardFields.dropPcbNativeHalf -- takes `topology.pcbNativeHalf` (the half a PCB draws, a PCB fact) out of every
 * layout board file under `assets/keyboards/layouts`, which the loader refuses it on. The entry is cut out of the file's
 * text, so nothing else in a file moves; each result is parsed and compared with the old board minus the field, and a
 * file that differs in anything else is left alone and named.
 *
 *   node scripts/boardFields/boardFields.dropPcbNativeHalf.mjs          (rewrite)
 *   node scripts/boardFields/boardFields.dropPcbNativeHalf.mjs --check  (list the layout files that carry it; write nothing)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'assets', 'keyboards', 'layouts');
const checkOnly = process.argv.includes('--check');

const boardFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return boardFiles(full);
  return entry.name === 'lykill-board.json' ? [full] : [];
});

/** The file's text with the topology block's `pcbNativeHalf` entry cut out, with the comma that joined it. */
function withoutNativeHalf(text) {
  const start = text.search(/"topology":\s*\{/);
  const open = text.indexOf('{', start);
  const close = text.indexOf('}', open);
  const block = text.slice(open, close + 1);
  // The entry with the comma before it (it is the block's last entry in every file that carries it), else with its own.
  const cut = block.replace(/,(\s*)"pcbNativeHalf":\s*"[a-z]+"(\s*)\}$/, '$2}').replace(/"pcbNativeHalf":\s*"[a-z]+",\s*/, '');
  return text.slice(0, open) + cut + text.slice(close + 1);
}

let edited = 0;
for (const file of boardFiles(root)) {
  const text = fs.readFileSync(file, 'utf8');
  const board = JSON.parse(text);
  if (!board.topology || !('pcbNativeHalf' in board.topology)) continue;
  const expected = structuredClone(board);
  delete expected.topology.pcbNativeHalf;
  const next = withoutNativeHalf(text);
  try {
    assert.deepStrictEqual(JSON.parse(next), expected);
    assert.equal(next.includes('pcbNativeHalf'), false);
  } catch {
    console.error(`NOT REWRITTEN (the cut changed more than the field, or left it): ${path.relative(root, file)}`);
    process.exitCode = 1;
    continue;
  }
  edited += 1;
  if (checkOnly) console.log(path.relative(root, file));
  else fs.writeFileSync(file, next);
}
console.log(`${checkOnly ? 'carrying pcbNativeHalf' : 'edited'}: ${edited} file(s)`);
