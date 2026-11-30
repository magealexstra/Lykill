/**
 * flatEdits.bossFit.ts -- a flat wall boss read against the wall over its whole height.
 *
 * The screw holes follow the edited wall at their inset measured on one loop: the faceplate holes on the
 * plate outline, the baseplate holes on the walls' bottom loop. A boss is a column, and the wall between
 * those loops is lofted and may lean: pushed out at the bottom it leans over a baseplate boss, whose top
 * then breaks out through the outer face; or, where the inner face turns, touching it a second time at the
 * column's rim, and the sliver between the two contacts runs up the column as a channel. The rule:
 *   - fused: at its opening face (the root: the seat of a baseplate boss, on its baseplate column; the wall
 *     top for a faceplate boss) the boss overlaps the wall's inner face by `BOSS_WALL_MIN_OVERLAP_MM`. A
 *     baseplate boss stands through the plain ridge (no pad round it): its circle meets the ridge's
 *     face, which stands the ridge's reach at the root (`rootRidgeMm`) in from the wall's inner face, so the
 *     overlap is its circle plus that reach against the wall's face, which bounds how far inward the boss may slide;
 *   - one contact: at every height the boss meets the inner face in one place at most, counted with the
 *     boss grown by that same margin, so a second contact that only grazes counts too. Away from its root
 *     a boss may leave a wall leaning away from it, cleanly (a faceplate boss read at its root alone lets a
 *     loop through);
 *   - inside: at every height its side stays `BOSS_OUTER_FACE_MARGIN_MM` inside the outer face;
 *   - from the cavity to the outer face: a baseplate boss the catalog's `exteriorClearanceMm` at every height of
 *     its column (the rule's minimum; on a leaning wall its top governs), a faceplate boss
 *     `CAVITY_SIDE_CLEARANCE_MM` over the cavity's depth.
 * `readBossOnWall` reads one boss, `readHiddenRunOnWall` a hidden screw's run. The search that moves a baseplate
 * boss to a place that passes is `flatEdits.baseplateFit.ts`; the half skips what has none
 * (`flatEdits.bossCheck.ts`). The faceplate boss's underside rests on the wall where `faceplateBossContact`
 * finds it, and so does a baseplate boss's 45-degree back, its cap clipped the boss's box under the plate.
 *
 * The wall is read on the faces the solid is built from: its rings are `wallFaceRings` (`flatEdits.wallFaces.ts`), the
 * ones the builder lofts (`useEnclosureGeometries.sidewallLoft.ts`), so the faces cannot differ. At height z its outer
 * face is the two outer rings lerped vertex for vertex, and its inner face the two inset rings lerped the same way,
 * from the ridge chamfer's top up where there is a ridge (`BossWallModel.bottomZ`, the loft's own start).
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { LoopPoint } from '../../shell/shellEdits';
import { wallFaceRings } from './flatEdits.wallFaces';
import { BOSS_OUTER_FACE_MARGIN_MM, CAVITY_END_CLEARANCE_MM, CAVITY_SIDE_CLEARANCE_MM } from '../../shell/shellCavity';
import { BOSS_WALL_MIN_OVERLAP_MM } from './flatEdits.fasteners';
import { distanceToSegment } from '../../shell/outline2d';
import type { HiddenScrewRun } from './flatEdits.hiddenScrews';

/** The heights a column is read at are this far apart at most, mm (both ends are always read). */
const FIT_HEIGHT_STEP_MM = 0.5;
/** How far round a hole the wall is read, mm: past the farthest a fit walks and moves in. */
const FIT_WINDOW_MM = 30;
/** Readings within this of their limit pass: float noise only. */
export const FIT_TOLERANCE_MM = 1e-6;
/** The contact of a faceplate boss's underside settles in a few steps (the face leans at a few degrees). */
const CONTACT_ITERATIONS = 40;

/** The wall a half's bosses stand in: its outer rings, paired vertex for vertex, and their heights. */
export interface BossWallModel {
  top: readonly LoopPoint[];
  bottom: readonly LoopPoint[];
  topZ: number;
  bottomZ: number;
  wallThicknessMm: number;
  /** How far the ridge stands in from the inner face where a baseplate boss's root meets it (over the column's
   * keyed relief, `flatRidgeReachMm`); the root's overlap is the boss's circle against the ridge's face, that
   * far in from the wall's; 0 with no ridge. */
  rootRidgeMm: number;
}

/**
 * What a flat baseplate boss carries beyond its drafted column, for the
 * silhouette the PCB's clearance is measured from (`flatEdits.pcbClearance.ts` `bossPartsAt`): its 45-degree cap is
 * clipped flat at `capCeilingZ` (the boss's box, `BOSS_BOX_MM.side`, under the wall top).
 */
interface BossFlare {
  capCeilingZ: number;
}

/** One kind of boss column: where it opens and which way it runs, and its sizes. */
export interface BossColumnSpec {
  /** The opening face's z, and the direction the column runs from it: +1 up (a baseplate boss), -1
   * down (a faceplate boss, whose support cone below the column is not read). */
  openZ: number;
  dir: 1 | -1;
  heightMm: number;
  /** The column's radius at the opening face; it widens by `tanDraft` per mm away from it. */
  radiusMm: number;
  tanDraft: number;
  /** The cavity's widest radius and its depth from the opening face. */
  cavityRadiusMm: number;
  cavityDepthMm: number;
  /** The catalog's clearance from the insert's cutout to the outer face (`exteriorClearanceMm`): a baseplate
   * boss (`dir` +1) holds it over its whole column. */
  exteriorClearanceMm: number;
  /** A baseplate boss's cap and web (see `BossFlare`); none on a faceplate boss, whose support runs to the
   * wall and never toward the PCB. */
  flare?: BossFlare;
}

/** A boss read against the wall, mm, and whether all pass: its overlap with the inner face at its root,
 * the most places it meets the inner face at any height, and the least of the outer margin and the
 * cavity's side clearance over the column. */
export interface BossWallReading {
  overlapMm: number;
  contacts: number;
  outerMarginMm: number;
  sideClearanceMm: number;
  ok: boolean;
}

/** Two paired rings, bottom and top. */
interface RingPair {
  bottom: readonly LoopPoint[];
  top: readonly LoopPoint[];
}

/** A wall ready to read: its outer and inner ring pairs. `null` rings: not paired, not readable. */
export interface PreparedWall {
  model: BossWallModel;
  outer: RingPair;
  inner: RingPair | null;
}

const prepared = new WeakMap<BossWallModel, PreparedWall>();

/** The wall's inner rings, made once per model (`flatEdits.baseplateFit.ts` reads one wall many times). */
export function prepareWall(model: BossWallModel): PreparedWall {
  let p = prepared.get(model);
  if (p) return p;
  const n = model.bottom.length;
  let inner: RingPair | null = null;
  if (model.top.length === n && n >= 3) {
    // The inner face's rings are the wall solid's own (`wallFaceRings`).
    const faces = wallFaceRings(model.top, model.bottom, model.wallThicknessMm);
    const plan = (ring: readonly THREE.Vector2[]): LoopPoint[] => ring.map((v) => ({ x: v.x, y: v.y }));
    if (faces.innerBottom.length === n && faces.innerTop.length === n) inner = { bottom: plan(faces.innerBottom), top: plan(faces.innerTop) };
  }
  p = { model, outer: { bottom: model.bottom, top: model.top }, inner };
  prepared.set(model, p);
  return p;
}

/** The ring edges (by index, in order) within `FIT_WINDOW_MM` of `c` on either ring. */
function windowOf(pair: RingPair, c: LoopPoint): number[] {
  const n = pair.bottom.length;
  const edges: number[] = [];
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    if (distanceToSegment(c, pair.bottom[k], pair.bottom[m]) <= FIT_WINDOW_MM || distanceToSegment(c, pair.top[k], pair.top[m]) <= FIT_WINDOW_MM) {
      edges.push(k);
    }
  }
  return edges;
}

/** The ring pair's loop at blend `u` (0 bottom, 1 top), vertex `k` (wrapped). */
function ringPoint(pair: RingPair, u: number, k: number): LoopPoint {
  const n = pair.bottom.length;
  const b = pair.bottom[((k % n) + n) % n];
  const t = pair.top[((k % n) + n) % n];
  return { x: b.x + (t.x - b.x) * u, y: b.y + (t.y - b.y) * u };
}

/**
 * How many separate places the loop at blend `u` enters the disc of `radiusMm` round `c`, read on the
 * window's edges: a straight edge meets a disc in one piece, and two edges' pieces join only through
 * their shared vertex, so each edge that meets the disc and starts outside it begins a new place.
 */
function contactsAt(pair: RingPair, edges: readonly number[], u: number, c: LoopPoint, radiusMm: number): number {
  let count = 0;
  for (const k of edges) {
    const a = ringPoint(pair, u, k);
    if (distanceToSegment(c, a, ringPoint(pair, u, k + 1)) >= radiusMm) continue;
    if (Math.hypot(a.x - c.x, a.y - c.y) >= radiusMm) count++;
  }
  return count;
}

/**
 * Signed depth of `p` inside the CCW loop a ring pair makes at blend `u` (0 bottom, 1 top), read on the
 * window's edges: the distance to the nearest edge, positive on its inner (left) side; at an edge's end,
 * the side of the two edges' summed normals.
 */
function depthAt(pair: RingPair, edges: readonly number[], u: number, p: LoopPoint): number {
  const n = pair.bottom.length;
  const at = (k: number): LoopPoint => ringPoint(pair, u, k);
  let best = Infinity;
  let sign = 1;
  for (const k of edges) {
    const a = at(k);
    const b = at(k + 1);
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    const w = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
    const d = Math.hypot(a.x + ex * w - p.x, a.y + ey * w - p.y);
    if (d >= best) continue;
    best = d;
    if (w > 1e-9 && w < 1 - 1e-9) {
      sign = ex * (p.y - a.y) - ey * (p.x - a.x) >= 0 ? 1 : -1;
    } else {
      // At a vertex: the outward normals of the two edges meeting there, summed (CCW: (ey, -ex)).
      const v = w <= 1e-9 ? k : k + 1;
      const prev = at(v - 1 + n);
      const cur = at(v);
      const next = at(v + 1);
      const nx = (cur.y - prev.y) + (next.y - cur.y);
      const ny = -(cur.x - prev.x) - (next.x - cur.x);
      sign = nx * (p.x - cur.x) + ny * (p.y - cur.y) <= 0 ? 1 : -1;
    }
  }
  return sign * best;
}

/** Where height `z` stands between a ring pair's two heights as the blend `u` (0 at `fromZ`, 1 at `topZ`). */
const blendAt = (topZ: number, fromZ: number, z: number): number => {
  const span = topZ - fromZ;
  return span > 1e-9 ? Math.min(1, Math.max(0, (z - fromZ) / span)) : 0;
};

/** The heights a column is read at, as distances from its opening face. */
function columnHeights(column: BossColumnSpec): number[] {
  const n = Math.max(1, Math.ceil(column.heightMm / FIT_HEIGHT_STEP_MM));
  return Array.from({ length: n + 1 }, (_, i) => (column.heightMm * i) / n);
}

/** The windows a reading uses, taken round a point the boss stays near. */
export interface ReadWindows {
  outer: number[];
  inner: number[];
}

/** The ring edges within `FIT_WINDOW_MM` of `c`, on each pair of a prepared wall. */
export const readWindowsAt = (wall: PreparedWall, c: LoopPoint): ReadWindows => ({
  outer: windowOf(wall.outer, c),
  inner: wall.inner ? windowOf(wall.inner, c) : [],
});

/** `readBossOnWall` on a wall already prepared and a window already taken (the fit reads many places round one hole). */
export function readBossOnPreparedWall(c: LoopPoint, wall: PreparedWall, column: BossColumnSpec, win: ReadWindows): BossWallReading {
  const { model } = wall;
  if (!wall.inner) return { overlapMm: -Infinity, contacts: Infinity, outerMarginMm: -Infinity, sideClearanceMm: -Infinity, ok: false };
  let overlapMm = Infinity;
  let contacts = 0;
  let outerMarginMm = Infinity;
  let sideClearanceMm = Infinity;
  for (const h of columnHeights(column)) {
    const z = column.openZ + column.dir * h;
    const uInner = blendAt(model.topZ, model.bottomZ, z);
    const dOuter = depthAt(wall.outer, win.outer, blendAt(model.topZ, model.bottomZ, z), c);
    const r = column.radiusMm + h * column.tanDraft;
    // A baseplate boss's circle meets the ridge's face, `rootRidgeMm` in from the inner face at the root.
    if (h === 0) overlapMm = r - depthAt(wall.inner, win.inner, uInner, c) + (column.dir === 1 ? model.rootRidgeMm : 0);
    contacts = Math.max(contacts, contactsAt(wall.inner, win.inner, uInner, c, r + BOSS_WALL_MIN_OVERLAP_MM));
    outerMarginMm = Math.min(outerMarginMm, dOuter - r);
    if (column.dir === 1 || h <= column.cavityDepthMm + 1e-9) sideClearanceMm = Math.min(sideClearanceMm, dOuter - column.cavityRadiusMm);
  }
  const sideNeedMm = column.dir === 1 ? column.exteriorClearanceMm : CAVITY_SIDE_CLEARANCE_MM;
  const ok = overlapMm >= BOSS_WALL_MIN_OVERLAP_MM - FIT_TOLERANCE_MM
    && contacts <= 1
    && outerMarginMm >= BOSS_OUTER_FACE_MARGIN_MM - FIT_TOLERANCE_MM
    && sideClearanceMm >= sideNeedMm - FIT_TOLERANCE_MM;
  return { overlapMm, contacts, outerMarginMm, sideClearanceMm, ok };
}

/** The point of the ring pair's loop at blend `u` nearest `p`, read on the window's edges. */
function nearestAt(pair: RingPair, edges: readonly number[], u: number, p: LoopPoint): LoopPoint {
  let best = { x: p.x, y: p.y, d: Infinity };
  for (const k of edges) {
    const a = ringPoint(pair, u, k);
    const b = ringPoint(pair, u, k + 1);
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    const w = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
    const x = a.x + ex * w;
    const y = a.y + ey * w;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < best.d) best = { x, y, d };
  }
  return { x: best.x, y: best.y };
}

/** Where a faceplate boss's underside rests on the wall: a point of the inner face, and its depth
 * under the boss's opening face (mm). */
export interface FaceplateBossContact {
  x: number;
  y: number;
  depthMm: number;
}

/**
 * Where a faceplate boss's 45-degree underside comes to a point (the underside ends at the wall or at the
 * floor plane, whichever comes first). The
 * underside is a cone rising at 45 degrees in every direction from that point
 * (`enclosure/wallBossGenerator/`); it passes `CAVITY_END_CLEARANCE_MM` under the cavity's closed end at
 * the cavity's rim farthest from the point, so the point's depth is the cavity's depth, the end clearance,
 * the cavity's radius and the point's distance from the boss's axis. The point is the inner face's nearest
 * to the axis at that depth: the face leans with the draft (and with a wall-bottom edit), so the two are
 * solved together. Where that point lies deeper than `maxDepthMm` (the floor plane: the wall is too short
 * for the ramp, or a wall-bottom push leans it away faster than the ramp can follow), the ramp meets the
 * floor plane first and the generator clips it flat there; the point is then taken inside the column,
 * toward where the wall meets the boss's root, so the flat stays within the column and no web reaches out
 * to a wall face it would close a loop with. `null` on a wall that cannot be read.
 */
export function faceplateBossContact(
  c: LoopPoint,
  wall: BossWallModel,
  column: BossColumnSpec,
  maxDepthMm: number,
): FaceplateBossContact | null {
  const w = prepareWall(wall);
  if (!w.inner) return null;
  const edges = windowOf(w.inner, c);
  if (edges.length === 0) return null;
  const blendAtDepth = (depth: number): number => blendAt(wall.topZ, wall.bottomZ, column.openZ + column.dir * depth);
  const base = column.cavityDepthMm + CAVITY_END_CLEARANCE_MM + column.cavityRadiusMm;
  let depth = base;
  let q: LoopPoint = c;
  for (let i = 0; i < CONTACT_ITERATIONS; i++) {
    q = nearestAt(w.inner, edges, blendAtDepth(depth), c);
    const next = base + Math.hypot(q.x - c.x, q.y - c.y);
    const settled = Math.abs(next - depth) < 1e-6;
    depth = next;
    if (settled) break;
  }
  if (depth <= maxDepthMm) return { x: q.x, y: q.y, depthMm: depth };
  const root = nearestAt(w.inner, edges, blendAtDepth(0), c);
  const d = Math.hypot(root.x - c.x, root.y - c.y);
  const reach = Math.min(d, column.radiusMm);
  const k = d > 1e-9 ? reach / d : 0;
  return { x: c.x + (root.x - c.x) * k, y: c.y + (root.y - c.y) * k, depthMm: base + reach };
}

/** One boss at `c` read against the wall (the file header's three measures). A wall whose rings are not
 * paired cannot be read and fails. */
export function readBossOnWall(c: LoopPoint, wall: BossWallModel, column: BossColumnSpec): BossWallReading {
  const w = prepareWall(wall);
  return readBossOnPreparedWall(c, w, column, readWindowsAt(w, c));
}

/** A hidden screw's run read against the wall: the least gap from the run's side to the wall's
 * inner face from the run's top down to the loft's foot, and at the foot to the ridge's face (`ridgeOutMm` in); `ok`
 * when no gap is negative. A wall whose rings are not paired cannot be read and fails. */
export interface HiddenRunReading {
  clearanceMm: number;
  ok: boolean;
}

/** One hidden screw's run at `c` (`flatEdits.hiddenScrews.ts`): a cylinder of `run.radiusMm` from `run.topZ`
 * straight down to the case's open bottom, read against the wall's inner face as it leans (draft and wall-bottom
 * edits), and the ridge at the foot. */
export function readHiddenRunOnWall(c: LoopPoint, wall: BossWallModel, run: HiddenScrewRun): HiddenRunReading {
  const w = prepareWall(wall);
  if (!w.inner) return { clearanceMm: -Infinity, ok: false };
  const edges = windowOf(w.inner, c);
  const from = wall.bottomZ;
  const top = Math.min(run.topZ, wall.topZ);
  const n = Math.max(1, Math.ceil((top - from) / FIT_HEIGHT_STEP_MM));
  let clearanceMm = Infinity;
  for (let i = 0; i <= n; i++) {
    const z = from + ((top - from) * i) / n;
    clearanceMm = Math.min(clearanceMm, depthAt(w.inner, edges, blendAt(wall.topZ, from, z), c) - run.radiusMm);
  }
  if (run.ridgeOutMm > 0) clearanceMm = Math.min(clearanceMm, depthAt(w.inner, edges, 0, c) - run.ridgeOutMm - run.radiusMm);
  return { clearanceMm, ok: clearanceMm >= -FIT_TOLERANCE_MM };
}
