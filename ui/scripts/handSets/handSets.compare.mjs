/**
 * handSets.compare.mjs -- THE PROMOTE'S CHECK, its verdict: two dumps of a board's posed thumb keys
 * (`handSets.probe.ts`), before and after the promote, read against each other key by key. A place is read to 0.1 mm
 * and a turn to 0.1 degree before it is compared (the printer cannot show less); a key whose place moves by more
 * than 0.1 mm on any axis, or whose turn by more than 0.1 degree about any axis, or a key in one dump and not the
 * other, fails the board, named with the figure. Exit 0 when every key lands unchanged, 1 when any does not.
 *
 *   node scripts/handSets/handSets.compare.mjs <before.json> <after.json>
 *
 * Strictly zero emojis.
 */

/* global console, process */

import fs from 'node:fs';

const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) {
  console.log('usage: node scripts/handSets/handSets.compare.mjs <before.json> <after.json>');
  process.exit(2);
}
const before = JSON.parse(fs.readFileSync(beforePath, 'utf8'));
const after = JSON.parse(fs.readFileSync(afterPath, 'utf8'));
const read = (v, step) => Math.round(v / step) * step;
/** The difference of two turns, degrees, about one axis, the short way round. */
const turnApart = (a, b) => Math.abs(((read(a, 0.1) - read(b, 0.1) + 540) % 360) - 180);

const lines = [];
for (const id of new Set([...Object.keys(before.keys), ...Object.keys(after.keys)])) {
  const a = before.keys[id];
  const b = after.keys[id];
  if (!a || !b) { lines.push(`${id}: in ${a ? 'the before' : 'the after'} dump alone`); continue; }
  const mm = Math.max(...a.position.map((v, i) => Math.abs(read(v, 0.1) - read(b.position[i], 0.1))));
  const deg = Math.max(...a.rotationDeg.map((v, i) => turnApart(v, b.rotationDeg[i])));
  if (mm > 0.1 + 1e-9 || deg > 0.1 + 1e-9) lines.push(`${id}: moved ${mm.toFixed(1)} mm, turned ${deg.toFixed(1)} degrees`);
}
if (lines.length > 0) {
  console.log(`FAIL ${before.board}: the posed cluster does not land unchanged`);
  lines.forEach((l) => console.log(`  ${l}`));
  process.exit(1);
}
console.log(`PASS ${before.board}: every thumb key lands unchanged to 0.1 mm and 0.1 degree (${Object.keys(before.keys).length} keys)`);
