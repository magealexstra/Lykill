/**
 * dxfCheck.main.ts -- `npm run dxf:check -- <file.dxf>`.
 *
 * Reads one DXF drawing with the app's own reader (`readDxfPanel`, `src/data/dxf`); no rule is written here. Prints
 * ONE table: the verdict line, then one row per loop (which is the perimeter, its point count and its extent in
 * millimetres), or, for a refused drawing, the reason. Returns the exit code (0 read, 1 refused, 2 bad use). Reads only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { readDxfPanel } from '../../src/data/dxf';
import type { Point2 } from '../../src/data/dxf/dxf.types';

interface DxfCheckIo {
  readText: (file: string) => string;
  log: (line: string) => void;
}

const range = (points: readonly Point2[], axis: 0 | 1): [number, number] => {
  const values = points.map((p) => p[axis]);
  return [Math.min(...values), Math.max(...values)];
};

function loopRow(role: string, index: number, points: readonly Point2[]): string[] {
  const [x0, x1] = range(points, 0);
  const [y0, y1] = range(points, 1);
  return [String(index), role, String(points.length), `${x0.toFixed(2)} .. ${x1.toFixed(2)}`, `${y0.toFixed(2)} .. ${y1.toFixed(2)}`, `${(x1 - x0).toFixed(2)} x ${(y1 - y0).toFixed(2)}`];
}

function table(rows: string[][]): string[] {
  const widths = rows[0].map((_, c) => Math.max(...rows.map((row) => row[c].length)));
  return rows.map((row) => row.map((cell, c) => cell.padEnd(widths[c])).join('  ').trimEnd());
}

export function runDxfCheck(args: string[], io: DxfCheckIo): number {
  if (args.length !== 1) {
    io.log('usage: npm run dxf:check -- <file.dxf>');
    return 2;
  }
  const file = args[0];
  const name = file.replace(/^.*[/\\]/, '');
  const result = readDxfPanel(io.readText(file), name);
  if ('refusal' in result) {
    io.log(`dxf-check ${name}: REFUSED`);
    io.log(`reason: ${result.refusal}`);
    return 1;
  }
  io.log(`dxf-check ${name}: OK, ${1 + result.holes.length} loops`);
  const rows = [['loop', 'role', 'points', 'x (mm)', 'y (mm)', 'size (mm)']];
  rows.push(loopRow('perimeter', 1, result.perimeter));
  result.holes.forEach((hole, i) => rows.push(loopRow('hole', i + 2, hole)));
  for (const line of table(rows)) io.log(line);
  return 0;
}
