/**
 * wallBossGenerator.keepOutRaise.ts -- the keep-out raise of a flat half's baseplate bosses, read in plan and height
 * before any wall is lofted (the side builder's pre-build read).
 *
 * THE ENVELOPE of a baseplate boss, as the builder makes it: its drafted column from its seat, `bossRadiusMm` at the
 * foot widening by `tanDraft` per mm to its top radius; over the column's top its 45-degree cap to a point on its axis;
 * and its web (`baseplateBossWebs`): a band as wide as the column's top on the straight line from the boss to the
 * wall's inner face at the foot (the nearest point of `innerFootRing`), full height to the column's top, and from the
 * column's top edge a 45-degree face rising toward the wall. Past the inner face at the foot is the wall's own.
 *
 * THE KEEP-OUT: pieces, each a plan loop from its `bottomZ` up (a key's tier under the plate, or the PCB's underside
 * under a socket's footprint).
 *
 * THE GATE: the envelope's footprint in plan (its top disc and its web's band) against each piece's plan; a piece the
 * footprint stands `clearanceMm` or more off asks nothing, and nothing more is read for it.
 * THE SUBTRACTION: where the gate holds a piece, the least drop of the floor that keeps every point of the envelope's
 * top `clearanceMm` off the piece: a point `d` off the piece's plan (0 inside it) at height `z` needs the piece's bottom
 * `sqrt(c^2 - d^2)` over it. The envelope's top is read on a grid `SAMPLE_MM` apart, edges included, and the drop is
 * rounded up to 0.01 mm. The largest over the bosses is the floor's drop: the side is built once on it.
 *
 * Pure plan arithmetic: no solid, no gap query.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeepOutPrism } from '../../shell/shellKeepOut';
import { distanceToLoop, insideLoop } from '../../shell/outline2d';
import { WEB_KEEP_OUT_CLEARANCE_MM } from './wallBossGenerator.webs';

/** The grid the envelope's top is read on, mm. */
const SAMPLE_MM = 0.05;

type P = { x: number; y: number };

/** What sizes a baseplate boss's envelope: its seat, its column and the wall's inner face at the foot it webs to. */
interface BossEnvelopeSpec {
  seatZ: number;
  columnHeightMm: number;
  bossRadiusMm: number;
  tanDraft: number;
  innerFootRing: ReadonlyArray<readonly [number, number]>;
}

/** What the read takes of the keep-out raise: the floor's drop, mm (0 when every boss clears), and one line per boss
 * that asks one. */
interface BossKeepOutRaise {
  raiseMm: number;
  lines: string[];
}

/** The distance from `(x, y)` to the region `loop` bounds in plan: 0 inside it. */
function planDistance(loop: readonly P[], x: number, y: number): number {
  return insideLoop(loop, x, y) ? 0 : distanceToLoop(loop, x, y);
}

/** The nearest point of a closed ring to `c`, and its distance. */
function nearestOnRing(ring: ReadonlyArray<readonly [number, number]>, c: P): { x: number; y: number; d: number } {
  let best = { x: c.x, y: c.y, d: Infinity };
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.y - ay) * dy) / len2)) : 0;
    const x = ax + t * dx, y = ay + t * dy;
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < best.d) best = { x, y, d };
  }
  return best;
}

/** One boss's envelope in its own frame: `s` along the line to the wall (unit `ux`, `uy`), `t` across it. */
interface Envelope {
  c: P;
  ux: number;
  uy: number;
  topRadiusMm: number;
  /** From the axis to the wall's inner face at the foot, along the line. */
  toWallMm: number;
  columnTopZ: number;
}

/** The envelope's top at `(s, t)`, or `null` where the envelope has no material in plan. */
function envelopeTopZ(e: Envelope, s: number, t: number): number | null {
  const rt = e.topRadiusMm;
  const rho = Math.hypot(s, t);
  let z: number | null = rho <= rt + 1e-9 ? e.columnTopZ + Math.max(0, rt - rho) : null;
  if (s >= -1e-9 && s <= e.toWallMm + 1e-9 && Math.abs(t) <= rt + 1e-9) {
    const web = e.columnTopZ + Math.max(0, s - rt);
    z = z === null ? web : Math.max(z, web);
  }
  return z;
}

/** The plan bounds of the envelope's footprint, for the gate's first test. */
function footprintBounds(e: Envelope): { minX: number; maxX: number; minY: number; maxY: number } {
  const rt = e.topRadiusMm;
  const nx = -e.uy, ny = e.ux;
  const xs = [e.c.x - rt, e.c.x + rt];
  const ys = [e.c.y - rt, e.c.y + rt];
  for (const t of [-rt, rt]) {
    xs.push(e.c.x + e.ux * e.toWallMm + nx * t);
    ys.push(e.c.y + e.uy * e.toWallMm + ny * t);
  }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** The grid along one span, its two ends included. */
function grid(lo: number, hi: number): number[] {
  const n = Math.max(1, Math.ceil((hi - lo) / SAMPLE_MM));
  return Array.from({ length: n + 1 }, (_, k) => lo + ((hi - lo) * k) / n);
}

/** The drop one piece asks of one envelope, mm (0: the gate holds it clear). */
function pieceRaiseMm(e: Envelope, piece: KeepOutPrism, clearanceMm: number): number {
  if (piece.loop.length < 3) return 0;
  const box = footprintBounds(e);
  const xs = piece.loop.map((q) => q.x);
  const ys = piece.loop.map((q) => q.y);
  if (Math.min(...xs) > box.maxX + clearanceMm || Math.max(...xs) < box.minX - clearanceMm
    || Math.min(...ys) > box.maxY + clearanceMm || Math.max(...ys) < box.minY - clearanceMm) return 0;
  const nx = -e.uy, ny = e.ux;
  let raise = 0;
  for (const s of grid(-e.topRadiusMm, Math.max(e.topRadiusMm, e.toWallMm))) {
    for (const t of grid(-e.topRadiusMm, e.topRadiusMm)) {
      const z = envelopeTopZ(e, s, t);
      if (z === null) continue;
      const d = planDistance(piece.loop, e.c.x + e.ux * s + nx * t, e.c.y + e.uy * s + ny * t);
      if (d >= clearanceMm) continue;
      raise = Math.max(raise, z - piece.bottomZ + Math.sqrt(clearanceMm * clearanceMm - d * d));
    }
  }
  return raise > 0 ? Math.ceil(raise * 100 - 1e-9) / 100 : 0;
}

/**
 * THE KEEP-OUT RAISE of the baseplate bosses at `bosses` (see the header): the floor's drop that keeps every boss,
 * its cap and its web `clearanceMm` off every piece of `keepOut`, mm, and a line per boss that asks one.
 */
export function baseplateBossKeepOutRaise(
  bosses: readonly P[], spec: BossEnvelopeSpec, keepOut: readonly KeepOutPrism[], clearanceMm: number = WEB_KEEP_OUT_CLEARANCE_MM,
): BossKeepOutRaise {
  const out: BossKeepOutRaise = { raiseMm: 0, lines: [] };
  if (bosses.length === 0 || keepOut.length === 0 || spec.innerFootRing.length < 3) return out;
  const topRadiusMm = spec.bossRadiusMm + spec.columnHeightMm * spec.tanDraft;
  const columnTopZ = spec.seatZ + spec.columnHeightMm;
  bosses.forEach((c, i) => {
    const wall = nearestOnRing(spec.innerFootRing, c);
    const ux = wall.d > 1e-9 ? (wall.x - c.x) / wall.d : 1;
    const uy = wall.d > 1e-9 ? (wall.y - c.y) / wall.d : 0;
    const e: Envelope = { c, ux, uy, topRadiusMm, toWallMm: wall.d, columnTopZ };
    const raise = Math.max(0, ...keepOut.map((piece) => pieceRaiseMm(e, piece, clearanceMm)));
    if (raise <= 0) return;
    out.raiseMm = Math.max(out.raiseMm, raise);
    out.lines.push(`baseplate screw ${i} at (${c.x.toFixed(2)}, ${c.y.toFixed(2)}): the boss or its web comes within ${clearanceMm} mm of a switch's keep-out box; the wall rises ${raise.toFixed(2)} mm for it`);
  });
  return out;
}
