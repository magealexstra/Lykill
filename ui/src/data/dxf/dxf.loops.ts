/**
 * Chains the pieces end to end into closed loops. A piece that closes on itself is a loop already; the open pieces
 * join where their ends lie within `DXF_CLOSURE_TOLERANCE_MM`. A free end refuses the file as an open chain, and a joint
 * where three or more ends meet refuses it as a branch: which way to go on is never guessed.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DXF_CLOSURE_TOLERANCE_MM } from './dxf.constants';
import type { DxfPiece } from './dxf.entities';
import { DxfRefusalError, type Point2 } from './dxf.types';

const near = (a: Point2, b: Point2): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= DXF_CLOSURE_TOLERANCE_MM;

const at = (p: Point2): string => `(${p[0].toFixed(2)}, ${p[1].toFixed(2)}) mm`;

/** A loop's points with consecutive duplicates and a repeated closing point left out. */
function tidy(points: readonly Point2[]): Point2[] {
  const out: Point2[] = [];
  for (const p of points) if (out.length === 0 || !near(out[out.length - 1], p)) out.push(p);
  while (out.length > 1 && near(out[0], out[out.length - 1])) out.pop();
  return out;
}

/** One end of an open piece: which piece, and whether it is the piece's last point. */
interface PieceEnd {
  piece: number;
  last: boolean;
  point: Point2;
}

/** The pieces as closed loops. */
export function chainLoops(pieces: readonly DxfPiece[]): Point2[][] {
  const loops: Point2[][] = [];
  const open: DxfPiece[] = [];
  for (const piece of pieces) {
    const first = piece.points[0];
    const last = piece.points[piece.points.length - 1];
    if (piece.closed || near(first, last)) loops.push(tidy(piece.points));
    else open.push(piece);
  }

  const ends: PieceEnd[] = open.flatMap((piece, i): PieceEnd[] => [
    { piece: i, last: false, point: piece.points[0] },
    { piece: i, last: true, point: piece.points[piece.points.length - 1] },
  ]);
  const partner = new Map<PieceEnd, PieceEnd>();
  for (const end of ends) {
    const joined = ends.filter((other) => other !== end && near(other.point, end.point));
    if (joined.length === 0) {
      throw new DxfRefusalError(`the drawing has an open chain: a segment ends at ${at(end.point)} with nothing joined to it`);
    }
    if (joined.length > 1) {
      throw new DxfRefusalError(`the drawing branches at ${at(end.point)}: ${joined.length + 1} segment ends meet there`);
    }
    partner.set(end, joined[0]);
  }

  const used = new Set<number>();
  for (let start = 0; start < open.length; start++) {
    if (used.has(start)) continue;
    const points: Point2[] = [];
    let piece = start;
    let reversed = false;
    for (;;) {
      used.add(piece);
      const run = reversed ? [...open[piece].points].reverse() : open[piece].points;
      points.push(...run);
      const exit = ends.find((e) => e.piece === piece && e.last === !reversed);
      const next = exit ? partner.get(exit) : undefined;
      if (!next || next.piece === start) break;
      piece = next.piece;
      reversed = next.last;
    }
    loops.push(tidy(points));
  }
  return loops;
}
