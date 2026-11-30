/**
 * sculptedPlate.lean.ts -- the leaning socket wall.
 *
 * Where two neighbouring sockets sit at different heights the web the loft or the zipper lays between their facing
 * sides is the band's depth measured vertically, so a steep join is thin measured across. The rule, per PAIR of
 * neighbours (the next socket of a column on y; on x, every socket of the next column whose facing side overlaps the
 * key's own, so a staggered key pairs with the one or two it stands beside, not by its row number; a thumb key's
 * neighbours along its row and across the stretch its zipper joins), judged once in one frame the two share (one
 * measurement per pair, both sockets push the same L):
 *   1. the shared frame: the up is the two sockets' ups averaged; across is the two facing sides' outward normals
 *      (the first's less the second's) square to that up. The GAP is the facing top edges' midpoints apart across,
 *      the STEP the second's over the first's along the up; a pair across columns is read over the stretch where its
 *      two sides overlap (its mid and both ends), never at midpoints that stand side by side with neither; the web's thickness with no lean is
 *      `depth x gap / hypot(gap, step)`;
 *   2. at `SOCKET_WEB_MIN_MM` (1.20) or more the pair does not lean;
 *   3. else the lean L that brings `(L x step + depth x (gap - L)) / hypot(gap - L, step)` to 1.20 (a bisection on L,
 *      where the thickness grows with L) pushes both facing sides' corners out along each side's own normal by that
 *      one L: the HEAD (the two top corners) on the higher socket, the FOOT (the two bottom corners) on the lower;
 *   4. L is capped where the head's lip would enter the switch housing over the lower socket's top: the gap plus the
 *      lower socket's band edge to its switch flange (`flangeWidthXMm` / `flangeLengthYMm`; MX 9.00 - 7.80 = 1.20);
 *      capped where the head's facing top edge would rise over the lower socket's band footprint, read in the lower's
 *      own frame (the cover rule: nothing of the web over a socket's top inside its
 *      footprint; on a Choc band the flange sits 0.025 mm in from the band edge); and capped where that edge would
 *      enter the lower socket's swept cap box, its plan widened to the cap's own skirt (`KEYCAP_FOOTPRINT_MM`, not the
 *      band it prints at) plus the bar's key buffer (`CLEARANCE_SAFETY_BUFFER_MM`, 0.5) beside it, read in the lower's own frame: the cap's
 *      clearance outranks the 1.20 web. The cap is the switch family's default profile's
 *      (`defaultKeycapProfileOf`), the plate's inputs carrying no other;
 *   5. L is capped where the head's top edge, or the top it sweeps, would be carried over another body's top in plan
 *      (`planRoomMm`; touching is allowed): the plate's plan is drawn from above on the tops, and an outline carried
 *      over another body's crosses its outline there. Inside a piece every other body of the piece is read but a lower
 *      blank (its own rule above); a join reads every other body of every piece (`judgeJoins`).
 * A side with no neighbour (the outer columns' outside walls, the perimeter) never leans. The vertex count stays: a
 * side face stays one quad of two triangles, slanted, and a corner of two leaning sides takes both pushes.
 * The template's local position of each vertex (`Soup.vLocal`) is kept, so the loft's and the zipper's corner matching
 * reads the unleaned template; the push itself is kept in `Soup.lean`, for a vertex the zipper's cap inserts on a leaned edge.
 * What reads a socket's box on the joined plate (the notch fill) goes through the leaned box,
 * `PlateLean`: the eight corner pushes blended trilinearly (`leanedLocal`), undone by iteration (`unleanedLocal`).
 * The join lean between the plate's pieces (`sculptedPlate.joinLean/`) caps its heads by these same rules, measures
 * its web on the plan's hulls, and pushes the stretch of each side its web meets (the whole side, or one corner,
 * `SidePush.end`) through `leanSockets`'s `joins`.
 *
 * A blank body (`PlateSocket.blank`: Square the Top's bar) carries no cap: as the lower of a pair, rule 4 is
 * not read over it and the higher's head may lean out over its whole half; the 1.20 web still holds.
 *
 * THE STEP'S STRIP: where two of Square the Top's bars meet at a step (a join whose facing ends meet, `LeanPair.meet`),
 * the zipper lays a strip across the two bars' facing ends and on to their outer columns' far corners. The join's web is
 * also read on that strip itself, the true gap between its top and its bottom with every push in, each quad on both
 * diagonals (whichever the zipper takes); short of 1.20 the join leans on, one L for all its pairs, up to its cap. The two
 * bars are one solid there, as if the one bar went on: the pair of their facing ends leans with the join and names no
 * web, and the strip leans the join but is never read for the bar (`barSkinReadings` leaves it out as built).
 *
 * Every box here is the socket's own: a side's corners, its head and its foot, the cap's band edge and head
 * edge are read off each socket's own template (`PlateSocket.tpl`), so an EC11 at its depth beside an MX at its own
 * lean by their own depths at the same join.
 *
 * Pure: the soup is edited in place, nothing else.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { capSpanMm, switchPitchMm } from '@/data/keyPitch';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import { capStrikeBoxOf } from '../../shell/shellChecks/shellChecks.capStrike';
import { localOf, near } from './sculptedPlate.soup';
import { triGapUnder, type Tri3 as StripTri } from './sculptedPlate.square.measure';
import { leastL } from './sculptedPlate.square.front';
import type { MatrixColumn, P2, PlateSocket, SocketBox, Soup, ThumbPlan } from './sculptedPlate.types';
import { KeyNamedError } from '../../validation/keyNamedError';
import { CLEARANCE_SAFETY_BUFFER_MM, type CautionFigure } from '../../validation/types';
import { webReadsShort } from '../../validation/clearanceReading';

/** Two sockets whose facing sides on `axis` (each in its own frame) the loft or the zipper joins. */
export interface LeanPair {
  a: number;
  b: number;
  axis: 'x' | 'y';
  /** Pairs sharing a join lean as one, as the join lean does (`judgeJoins`): the largest L any of them needs, searched
   * up to the tightest one's cap, pushes every one of them (Square the Top's bars across a group step).
   * Absent: the pair leans on its own. */
  join?: string;
  /** Two bodies (in the order of `a` and `b`) whose step says which of this pair is higher, in place of its own: Square
   * the Top's two sections at a step ride their outer columns' top sockets, whose far corners their skins' ends join.
   * Absent: the pair's own step. */
  stepOf?: [number, number];
  /** The two bodies' facing ends MEET AS ONE (Square the Top's two sections at a step): after every push, each
   * corner of the one's facing end and its counterpart on the other's (matched by the other axis's sign, head with head,
   * foot with foot) take one push across, the larger, so the step's join starts from one rung, never a sliver turned
   * against the skin it ends. Both bodies square to each other (the sections share their frame). The two are one solid:
   * the pair leans with its join and has no record, no web lying between those ends. Absent: none. */
  meet?: boolean;
  /** Read over the stretch where the two facing sides overlap (a key and a key of the next column it stands beside):
   * the pair's sections at that stretch's mid and ends, in place of the sides' own mids and corners. */
  overlap?: boolean;
}

/** One judged pair: its sockets and facing sides, the shared frame's gap and step (the second's over the first's), the
 * web with no lean, the one L both pushed, and which is higher. */
export interface LeanPairRecord {
  a: string;
  b: string;
  sideA: string;
  sideB: string;
  gapMm: number;
  stepMm: number;
  /** The web's thickness with no lean, mm. */
  unleanedMm: number;
  leanMm: number;
  /** The socket whose head is pushed (the higher); the other's foot is. */
  higher: string;
  /** The web's thickness at the lean, mm: where it reads under the web minimum (`webReadsShort`) the lean stopped at its
   * cap, or where the thickness stops growing, short of it, and the bar names the pair (`leanShortLines`). */
  webMm: number;
}

/** Whether a judged pair's lean left its web under the web minimum as the bar reads it (`webReadsShort`). */
export const leanPairShort = (r: LeanPairRecord): boolean => webReadsShort(r.webMm);

/**
 * The bar's line for each judged pair whose lean left its web under the web minimum: the pair, the web it stands at and
 * how far its lean went, with the two bodies the line names (`keyIds`: a Square the Top bar is one, no key) and the
 * thickness an acceptance of the line holds it at.
 */
export function leanShortLines(records: readonly LeanPairRecord[]): { message: string; keyIds: string[]; figure: CautionFigure }[] {
  return records.filter(leanPairShort).map((r) => ({
    message: `the plate's web between ${r.a} ${r.sideA} and ${r.b} ${r.sideB} is ${r.webMm.toFixed(2)} mm thick, under the web minimum ${SOCKET_WEB_MIN_MM.toFixed(2)} mm: `
      + `its lean stopped at ${r.leanMm.toFixed(3)} mm, where its caps or its geometry allow no more`,
    keyIds: [r.a, r.b],
    figure: { mm: r.webMm, worseWhen: 'less' as const },
  }));
}

/** The plate's leaned boxes, for what reads a socket's box after the union (the notch fill): each socket's own box (its
 * half widths and depth) and each leaned socket's eight corner pushes in its frame (by key id; `cornerIndex`). */
export interface PlateLean {
  boxes: Map<string, SocketBox>;
  corners: Map<string, Vec3[]>;
}

/** A box corner's index in `PlateLean.corners`: by its x sign, its y sign, and whether it is a top corner. */
export const cornerIndex =(sx: number, sy: number, top: boolean): number => (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (top ? 4 : 0);

/** Beyond this outside the box a point is not leaned or unleaned (the trilinear push is read inside it), mm. */
const LEAN_REACH_MM = 3;

/** The push at a point of the template box: the corners' pushes blended trilinearly, so each box face goes to its
 * leaned face. */
function pushAt(box: SocketBox, c: Vec3[], l: Vec3): Vec3 {
  const u = (l[0] / box.halfX + 1) / 2, v = (l[1] / box.halfY + 1) / 2, w = (l[2] + box.depth) / box.depth;
  const out: Vec3 = [0, 0, 0];
  for (let k = 0; k < 8; k++) {
    const wt = (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v) * (k & 4 ? w : 1 - w);
    for (let a = 0; a < 3; a++) out[a] += wt * c[k][a];
  }
  return out;
}

const outsideReach = (box: SocketBox, l: Vec3): boolean =>
  Math.abs(l[0]) > box.halfX + LEAN_REACH_MM || Math.abs(l[1]) > box.halfY + LEAN_REACH_MM || l[2] > LEAN_REACH_MM || l[2] < -box.depth - LEAN_REACH_MM;

/** A point of a template box (`box`) where the box leaned by its eight corner pushes (`c`, by `cornerIndex`) has it. */
export function leanedAt(box: SocketBox, c: Vec3[], l: Vec3): Vec3 {
  if (outsideReach(box, l)) return l;
  const p = pushAt(box, c, l);
  return [l[0] + p[0], l[1] + p[1], l[2] + p[2]];
}

/** A point of `keyId`'s template box where its leaned box has it (the point itself where the socket does not lean). */
export function leanedLocal(lean: PlateLean | null, keyId: string, l: Vec3): Vec3 {
  const c = lean?.corners.get(keyId), box = lean?.boxes.get(keyId);
  return c && box ? leanedAt(box, c, l) : l;
}

/** The template box point a point of `keyId`'s leaned box came from (`leanedLocal` undone, by iteration). */
export function unleanedLocal(lean: PlateLean | null, keyId: string, q: Vec3): Vec3 {
  const c = lean?.corners.get(keyId), box = lean?.boxes.get(keyId);
  if (!c || !box || outsideReach(box, q)) return q;
  let l: Vec3 = q;
  for (let it = 0; it < 60; it++) {
    const p = pushAt(box, c, l);
    const next: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const moved = Math.hypot(next[0] - l[0], next[1] - l[1], next[2] - l[2]);
    l = next;
    if (moved < 1e-9) break;
  }
  return l;
}

/** How far two sockets' facing sides on axis `i` overlap along the other axis, mm, read in the first's frame (the
 * second's facing top edge projected on it); 0 or less where they share no stretch. */
function facingOverlapMm(a: SocketCriticalPoints3D & { tpl: { halfX: number; halfY: number } }, b: SocketCriticalPoints3D & { tpl: { halfX: number; halfY: number } }, i: number): number {
  const o = 1 - i;
  const inv = new THREE.Matrix4().copy(a.worldMatrix).invert();
  const sb = Math.sign(localOf(b, a.worldPosition).getComponent(i)) || 1;
  const hb = [b.tpl.halfX, b.tpl.halfY], ha = [a.tpl.halfX, a.tpl.halfY];
  const ends = [-1, 1].map((e) => {
    const l = new THREE.Vector3();
    l.setComponent(i, sb * hb[i]);
    l.setComponent(o, e * hb[o]);
    return l.applyMatrix4(b.worldMatrix).applyMatrix4(inv).getComponent(o);
  });
  return Math.min(ha[o], Math.max(...ends)) - Math.max(-ha[o], Math.min(...ends));
}

/** The pairs of a matrix: consecutive rows of a column on y, and on x each key with every key of the next column its
 * facing side overlaps (a staggered key stands beside one or two of them, not by its row number). Square the Top's bars pair with their groups' front faces (`frontPushes`) and with each other on x
 * (`barLeanPairs`). */
export function matrixLeanPairs(cols: MatrixColumn[], sockets: PlateSocket[]): LeanPair[] {
  const pairs: LeanPair[] = [];
  for (const c of cols) for (let k = 0; k + 1 < c.sockets.length; k++) pairs.push({ a: c.sockets[k], b: c.sockets[k + 1], axis: 'y' });
  for (let ci = 0; ci + 1 < cols.length; ci++) {
    for (const a of cols[ci].sockets) {
      for (const b of cols[ci + 1].sockets) if (facingOverlapMm(sockets[a], sockets[b], 0) > 0) pairs.push({ a, b, axis: 'x', overlap: true });
    }
  }
  return pairs;
}

/** The pairs of the thumb block (`socks` indices): consecutive keys of a row on the row axis, and across each zipper
 * every key of the stretch it joins (`ThumbPlan.joinRuns`) with its nearest key of the other row's stretch on the join
 * axis. A key of a longer row past its stretch faces nothing across the join: its side there is the block's outer side,
 * which only the join lean leans. */
export function thumbLeanPairs(tm: ThumbPlan, li: Map<number, number>, socks: SocketCriticalPoints3D[]): LeanPair[] {
  const pairs: LeanPair[] = [];
  const seen = new Set<string>();
  const add = (a: number, b: number, axis: 'x' | 'y') => {
    const k = `${Math.min(a, b)}|${Math.max(a, b)}`;
    if (seen.has(k)) return;
    seen.add(k);
    pairs.push({ a, b, axis });
  };
  for (const ch of tm.chains) for (let k = 0; k + 1 < ch.length; k++) add(li.get(ch[k])!, li.get(ch[k + 1])!, tm.chainAxis);
  const nearest = (i: number, row: number[]) => row.reduce((best, j) =>
    socks[i].worldPosition.distanceTo(socks[j].worldPosition) < socks[i].worldPosition.distanceTo(socks[best].worldPosition) ? j : best, row[0]);
  for (const [runA, runB] of tm.joinRuns) {
    const A = runA.map((i) => li.get(i)!), B = runB.map((i) => li.get(i)!);
    for (const a of A) add(a, nearest(a, B), tm.joinAxis);
    for (const b of B) add(nearest(b, A), b, tm.joinAxis);
  }
  return pairs;
}

/** Samples of L the lean's search reads between 0 and the cap before it bisects. */
const LEAN_SEARCH_SAMPLES = 48;

/** The least L in [0, `cap`] at which `web(L)` reaches `target`; where it never does, the L of the thickest web the
 * samples found (the caller reads the web it leaves, `webReadsShort`). `web` grows with L until the web stands square
 * to the push, then falls. This steers the geometry: it aims at the target exactly. */
export function leanFor(web: (L: number) => number, cap: number, target: number): number {
  if (!(cap > 0)) return 0;
  let best = 0, bestWeb = web(0), prev = 0;
  for (let k = 1; k <= LEAN_SEARCH_SAMPLES; k++) {
    const L = (cap * k) / LEAN_SEARCH_SAMPLES;
    const w = web(L);
    if (w >= target) {
      let lo = prev, up = L;
      for (let it = 0; it < 50; it++) {
        const mid = (lo + up) / 2;
        if (web(mid) < target) lo = mid; else up = mid;
      }
      return up;
    }
    if (w > bestWeb) { best = L; bestWeb = w; }
    prev = L;
  }
  return best;
}

/** A socket's local axis `k` (0 x, 1 y, 2 z) in world, unit. */
export const axisOf = (s: SocketCriticalPoints3D, k: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixColumn(s.worldMatrix, k).normalize();

/**
 * The head's room (rule 4): the most the higher socket's head (its side `sh` on axis `ih`, the template's top edge there)
 * may be pushed out along that side's normal before the edge enters `box` (half widths on the lower's x and y, a floor
 * on its z), read in the lower socket's frame against its facing side (`sl` on axis `il`). Only the part of the edge
 * within the box's span on the other axis and over its floor counts; 0 when the edge is in the box already, Infinity
 * when the push never brings it nearer.
 */
function headRoomMm(
  lower: SocketCriticalPoints3D, il: number, sl: number, higher: SocketCriticalPoints3D, ih: number, sh: number, half: { x: number; y: number },
  box: { hw: [number, number]; floorZ: number },
): number {
  const { hw } = box;
  const inv = new THREE.Matrix4().copy(lower.worldMatrix).invert();
  const n = axisOf(higher, ih).multiplyScalar(sh).transformDirection(inv);
  const toward = -sl * n.getComponent(il);
  if (!(toward > 1e-6)) return Infinity;
  const ends = [-1, 1].map((e) => {
    const l = new THREE.Vector3();
    l.setComponent(ih, sh * (ih === 0 ? half.x : half.y));
    l.setComponent(1 - ih, e * (ih === 0 ? half.y : half.x));
    return l.applyMatrix4(higher.worldMatrix).applyMatrix4(inv);
  });
  // the edge clipped to the box's span on the other axis
  const o = 1 - il, d = ends[1].clone().sub(ends[0]);
  let t0 = 0, t1 = 1;
  if (Math.abs(d.getComponent(o)) < 1e-9) {
    if (Math.abs(ends[0].getComponent(o)) >= hw[o]) return Infinity;
  } else {
    const ta = (-hw[o] - ends[0].getComponent(o)) / d.getComponent(o), tb = (hw[o] - ends[0].getComponent(o)) / d.getComponent(o);
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 >= t1) return Infinity;
  }
  let room = Infinity;
  for (const t of [t0, t1]) {
    const q = ends[0].clone().addScaledVector(d, t);
    if (q.z <= box.floorZ) continue;
    room = Math.min(room, Math.max(0, (sl * q.getComponent(il) - hw[il]) / toward));
  }
  return room;
}

/** The head's room before its edge enters the lower socket's swept cap box: the key's own switch and cap (a part's
 * socket, which carries no cap of its own, its standard's cap). */
export function capRoomMm(
  lower: SocketCriticalPoints3D, il: number, sl: number, higher: SocketCriticalPoints3D, ih: number, sh: number, half: { x: number; y: number },
): number {
  const profile = lower.keycapProfile ?? defaultKeycapProfileOf(lower.switchType);
  const box = capStrikeBoxOf(lower, lower.switchType, profile);
  // the cap's own skirt in plan (not clamped to the band it prints at), and the clearance kept beside it
  const foot = KEYCAP_FOOTPRINT_MM[profile], pitch = switchPitchMm(lower.switchType);
  const hw: [number, number] = [
    capSpanMm(foot.x, pitch.x, lower.unitWidth ?? 1) / 2 + CLEARANCE_SAFETY_BUFFER_MM,
    capSpanMm(foot.y, pitch.y, lower.unitHeight ?? 1) / 2 + CLEARANCE_SAFETY_BUFFER_MM,
  ];
  return headRoomMm(lower, il, sl, higher, ih, sh, half, { hw, floorZ: box.floorZ });
}

/** The head's room before its edge rises over the lower socket's band footprint, its own box above its top (the
 * cover rule). */
export function bandRoomMm(
  lower: PlateSocket, il: number, sl: number, higher: SocketCriticalPoints3D, ih: number, sh: number, half: { x: number; y: number },
): number {
  return headRoomMm(lower, il, sl, higher, ih, sh, half, { hw: [lower.tpl.halfX, lower.tpl.halfY], floorZ: 0 });
}

/** A body's top face in plan: its box's four top corners, in order. */
export function footprintOf(s: PlateSocket): P2[] {
  return TOP_CORNERS.map(([x, y]): P2 => {
    const w = new THREE.Vector3(x * s.tpl.halfX, y * s.tpl.halfY, 0).applyMatrix4(s.worldMatrix);
    return [w.x, w.y];
  });
}

/**
 * The head's room in plan: the most a head edge (its two top corners `a` and `b` as the soup holds them) may be pushed
 * along `n` (the side's outward normal in world, one mm a mm of push) before the edge, or the top it sweeps, enters
 * another body's top face (`others`, each convex, in plan). Touching is allowed. A face the edge meets already is not
 * one the push carries it over and does not bind. Infinity when nothing binds.
 */
export function planRoomMm(a: P2, b: P2, n: THREE.Vector3, others: P2[][]): number {
  const d: P2 = [n.x, n.y];
  if (Math.hypot(d[0], d[1]) < 1e-9) return Infinity;
  const back: P2 = [-d[0], -d[1]];
  const cr = (u: P2, v: P2) => u[0] * v[1] - u[1] * v[0];
  // the push t at which point p, moving along e, meets the segment c-f: p + t e = c + s (f - c), s in [0, 1], t >= 0
  const hit = (p: P2, e: P2, c: P2, f: P2): number => {
    const g: P2 = [f[0] - c[0], f[1] - c[1]], den = cr(e, g);
    if (Math.abs(den) < 1e-12) return Infinity;
    const w: P2 = [c[0] - p[0], c[1] - p[1]];
    const t = cr(w, g) / den, s = cr(w, e) / den;
    return t >= 0 && s >= 0 && s <= 1 ? t : Infinity;
  };
  let room = Infinity;
  for (const q of others) {
    if (segmentMeetsQuad(a, b, q)) continue;
    // the swept edge and the face are convex: they first meet where an end of the edge reaches an edge of the face,
    // or a corner of the face reaches the edge
    q.forEach((c, k) => {
      const f = q[(k + 1) % q.length];
      room = Math.min(room, hit(a, d, c, f), hit(b, d, c, f), hit(c, back, a, b));
    });
  }
  return room;
}

/** The perpendicular thickness of a web section in the shared frame (`across`, `up`): the top line through the two
 * top points, the bottom line through the two bottom points, read as the least distance of either line's points from
 * the other line (the two agree when the lines are parallel, as one L for both makes them). */
function sectionWebMm(aTop: THREE.Vector3, aBot: THREE.Vector3, bTop: THREE.Vector3, bBot: THREE.Vector3, across: THREE.Vector3, up: THREE.Vector3): number {
  const p = (q: THREE.Vector3): [number, number] => [q.dot(across), q.dot(up)];
  const lineDist = (q: [number, number], o: [number, number], e: [number, number]): number => {
    const dx = e[0] - o[0], dy = e[1] - o[1];
    return Math.abs(dx * (q[1] - o[1]) - dy * (q[0] - o[0])) / (Math.hypot(dx, dy) || 1);
  };
  const [at, ab, bt, bb] = [p(aTop), p(aBot), p(bTop), p(bBot)];
  return Math.min(lineDist(ab, at, bt), lineDist(bb, at, bt), lineDist(at, ab, bb), lineDist(bt, ab, bb));
}

/** A socket's box half widths on x and y (its box's outer corners). */
export const halfOf = (s: PlateSocket): { x: number; y: number } => ({ x: s.tpl.halfX, y: s.tpl.halfY });

/** The soup vertices of body `me`'s side `s` on axis `i` (0 x, 1 y), at its head (`head`: z 0) or its foot (its own
 * depth), ordered by the other axis's sign (-, +). The soup is as `placeBodies` laid it: body `me`'s template vertex `li`
 * is `S.base[me] + li`. */
export function sideCornerVerts(S: Soup, sockets: PlateSocket[], me: number, i: number, s: number, head: boolean): number[] {
  const tpl = sockets[me].tpl;
  const n = tpl.localV.length;
  const half = halfOf(sockets[me]);
  const z = head ? 0 : -tpl.depth;
  const out: number[] = [];
  for (let li = 0; li < n; li++) {
    const l = tpl.localV[li];
    if (!near(l[i], s * (i === 0 ? half.x : half.y)) || !near(Math.abs(l[1 - i]), i === 0 ? half.y : half.x) || !near(l[2], z)) continue;
    const v = S.base[me] + li;
    if (S.vBody[v] !== me) throw new Error(`lean: soup vertex ${v} is not body ${me}'s (the soup is not as placeBodies laid it)`);
    out.push(v);
  }
  if (out.length !== 2) throw new KeyNamedError(`lean: ${sockets[me].keyId}'s side ${s > 0 ? '+' : '-'}${'xy'[i]} has ${out.length} corners at z ${z}, expected 2`, [sockets[me].keyId]);
  return out.sort((u, w) => S.vLocal[u][1 - i] - S.vLocal[w][1 - i]);
}

/** One side of a body pushed by a join's lean (`judgeJoins`): its head (top corners) or its foot (bottom corners) out
 * by `L` along the side's own normal; with `end`, only the corner on that sign of the other axis (a join's web that
 * meets the side at that corner alone; Square the Top's front pairs, `leanTheFront`, push one far corner). */
export interface SidePush {
  body: number;
  axis: 0 | 1;
  sign: number;
  head: boolean;
  L: number;
  end?: number;
}

/**
 * Leans the facing sides of every pair of the soup's bodies (`sockets[b]` is body `b`, placed by `placeBodies` and not
 * yet lofted) that the rule asks, each pair judged once in its shared frame and both its sockets pushed by the same L.
 * The joins' side pushes (`joins`, from `judgeJoins`) go in with the pairs'. Returns each judged pair with a web (a
 * pair whose facing ends meet as one, `LeanPair.meet`, is one solid: it leans with its join and has no record), each leaned
 * socket's corner pushes (`PlateLean.corners`), the sides the pairs face each other by (`paired`: `body|axis|sign`,
 * the sides inside the piece, which the join lean never reads as its outline) and the log.
 */
export function leanSockets(
  S: Soup, sockets: PlateSocket[], pairs: LeanPair[], joins: SidePush[] = [],
): { pairs: LeanPairRecord[]; corners: Map<string, Vec3[]>; paired: Set<string>; log: string[] } {
  const ax = (a: 'x' | 'y') => (a === 'x' ? 0 : 1);
  const push = new Map<number, Vec3>();
  const paired = new Set<string>();
  const records: LeanPairRecord[] = [];
  const notFacing: string[] = [];
  const joined: {
    join: string; web: (L: number) => number; cap: number; unleaned: number; record: LeanPairRecord | null;
    lower: { body: number; s: number }; higher: { body: number; s: number }; i: number;
  }[] = [];
  /** Each join's one L, as its pairs leaned it. */
  const joinL = new Map<string, number>();
  const sideCorners = (me: number, i: number, s: number, head: boolean): number[] => sideCornerVerts(S, sockets, me, i, s, head);
  const footprints = sockets.map(footprintOf);
  const stripLog: string[] = [];
  /** A side's corners pushed out by L along its own normal, in the pushes `into`; a corner two pairs push on the same
   * axis takes the larger. */
  const pushInto = (into: Map<number, Vec3>, me: number, i: number, s: number, head: boolean, L: number, end?: number) => {
    for (const v of sideCorners(me, i, s, head)) {
      if (end !== undefined && Math.sign(S.vLocal[v][1 - i]) !== Math.sign(end)) continue;
      const p = into.get(v) ?? [0, 0, 0];
      p[i] = s * Math.max(Math.abs(p[i]), L);
      into.set(v, p);
    }
  };
  const pushSide = (me: number, i: number, s: number, head: boolean, L: number, end?: number) => pushInto(push, me, i, s, head, L, end);
  const at = (v: number): THREE.Vector3 => new THREE.Vector3(S.V[3 * v], S.V[3 * v + 1], S.V[3 * v + 2]);
  const mid = (vs: number[]): THREE.Vector3 => at(vs[0]).add(at(vs[1])).multiplyScalar(0.5);
  /** A pair's three sections (its facing sides' mid and both ends; the corners matched by the other axis's sign), each
   * as the first's top and bottom and the second's top and bottom, as the soup holds them now. */
  const sectionsOf = (a: number, b: number, i: number, sa: number, sb: number): THREE.Vector3[][] => {
    const [aT, aB, bT, bB] = [sideCorners(a, i, sa, true), sideCorners(a, i, sa, false), sideCorners(b, i, sb, true), sideCorners(b, i, sb, false)];
    return [[mid(aT), mid(aB), mid(bT), mid(bB)], ...[0, 1].map((e) => [at(aT[e]), at(aB[e]), at(bT[e]), at(bB[e])])];
  };
  /** A pair's three sections over the stretch where its facing sides FACE each other (their overlap along the other
   * axis, read in the first's frame): the stretch's mid and both ends, each the first's top and bottom and the second's
   * top and bottom at that place, as the soup holds them now. Two sides side by side take their whole length (the mid
   * and both corners); a staggered pair takes only the stretch the two share. Null where the sides share none. */
  const facingSectionsOf = (a: number, b: number, i: number, sa: number, sb: number): THREE.Vector3[][] | null => {
    const o = 1 - i;
    const [aT, aB, bT, bB] = [sideCorners(a, i, sa, true), sideCorners(a, i, sa, false), sideCorners(b, i, sb, true), sideCorners(b, i, sb, false)].map((vs) => vs.map(at));
    const inv = new THREE.Matrix4().copy(sockets[a].worldMatrix).invert();
    const along = (p: THREE.Vector3): number => p.clone().applyMatrix4(inv).getComponent(o);
    const [a0, a1, b0, b1] = [along(aT[0]), along(aT[1]), along(bT[0]), along(bT[1])];
    const lo = Math.max(Math.min(a0, a1), Math.min(b0, b1)), hi = Math.min(Math.max(a0, a1), Math.max(b0, b1));
    if (!(hi > lo)) return null;
    const lerp = (P: THREE.Vector3[], u: number): THREE.Vector3 => P[0].clone().lerp(P[1], u);
    return [(lo + hi) / 2, lo, hi].map((t) => {
      const ua = (t - a0) / (a1 - a0), ub = (t - b0) / (b1 - b0);
      return [lerp(aT, ua), lerp(aB, ua), lerp(bT, ub), lerp(bB, ub)];
    });
  };
  for (const pair of pairs) {
    const { a, b, axis } = pair;
    const i = ax(axis);
    const sa = Math.sign(localOf(sockets[a], sockets[b].worldPosition).getComponent(i)) || 1;
    const sb = Math.sign(localOf(sockets[b], sockets[a].worldPosition).getComponent(i)) || 1;
    paired.add(`${a}|${i}|${sa}`).add(`${b}|${i}|${sb}`);
    // the shared frame: the ups averaged; across, the outward normals (a's less b's) square to that up
    const na = axisOf(sockets[a], i).multiplyScalar(sa), nb = axisOf(sockets[b], i).multiplyScalar(sb);
    const up = axisOf(sockets[a], 2).add(axisOf(sockets[b], 2)).normalize();
    const across = na.clone().sub(nb);
    across.addScaledVector(up, -across.dot(up)).normalize();
    const sections = pair.overlap ? facingSectionsOf(a, b, i, sa, sb) : sectionsOf(a, b, i, sa, sb);
    if (!sections) { notFacing.push(`${sockets[a].keyId}/${sockets[b].keyId}`); continue; }
    const d = sections[0][2].clone().sub(sections[0][0]);
    const gap = d.dot(across), step = d.dot(up);
    const sideA = `side${sa > 0 ? '+' : '-'}${axis}`, sideB = `side${sb > 0 ? '+' : '-'}${axis}`;
    // b's facing edge is not in front of a's (a thumb row's nearest key beside it): no web to lean for
    if (!(gap > 0)) { notFacing.push(`${sockets[a].keyId}/${sockets[b].keyId}`); continue; }
    // which is higher: this pair's own step, or, for a pair that rides another (`LeanPair.stepOf`), that pair's step read
    // the same way (its mid sections in its own shared frame)
    const orient = (() => {
      if (!pair.stepOf) return step;
      const [p, q] = pair.stepOf;
      const sp = Math.sign(localOf(sockets[p], sockets[q].worldPosition).getComponent(i)) || 1;
      const sq = Math.sign(localOf(sockets[q], sockets[p].worldPosition).getComponent(i)) || 1;
      const upPQ = axisOf(sockets[p], 2).add(axisOf(sockets[q], 2)).normalize();
      const [pT, , qT] = sectionsOf(p, q, i, sp, sq)[0];
      return qT.clone().sub(pT).dot(upPQ);
    })();
    const lower = orient > 0 ? a : b, higher = orient > 0 ? b : a;
    // the web at a lean L, both sockets pushed by it (the lower's foot, the higher's head), read off the sections
    const web = (L: number): number => Math.min(...sections.map(([aT, aB, bT, bB]) => sectionWebMm(
      higher === a ? aT.clone().addScaledVector(na, L) : aT, lower === a ? aB.clone().addScaledVector(na, L) : aB,
      higher === b ? bT.clone().addScaledVector(nb, L) : bT, lower === b ? bB.clone().addScaledVector(nb, L) : bB, across, up)));
    const unleaned = web(0);
    const spec = switchGeometrySpecOf(sockets[lower].switchType);
    const sLower = lower === a ? sa : sb, sHigher = higher === a ? sa : sb;
    // the head's room in plan over every other body's top; a lower blank is not read (its rule, below)
    const head = sideCorners(higher, i, sHigher, true).map((v): P2 => [S.V[3 * v], S.V[3 * v + 1]]);
    const planRoom = planRoomMm(head[0], head[1], axisOf(sockets[higher], i).multiplyScalar(sHigher),
      footprints.filter((_, k) => k !== higher && !(k === lower && sockets[lower].blank)));
    // the lower socket's own band edge, the higher socket's own head edge (every socket by its own box); a lower
    // Square the Top blank carries no cap: the head may lean out over its whole half
    const cap = Math.min(planRoom, sockets[lower].blank ? gap + halfOf(sockets[lower])[axis] : Math.min(
      gap + Math.max(0, halfOf(sockets[lower])[axis] - (i === 0 ? spec.flangeWidthXMm : spec.flangeLengthYMm) / 2),
      bandRoomMm(sockets[lower], i, sLower, sockets[higher], i, sHigher, halfOf(sockets[higher])),
      capRoomMm(sockets[lower], i, sLower, sockets[higher], i, sHigher, halfOf(sockets[higher])),
    ));
    // a pair of a join leans with its join, below. Two bodies whose facing ends meet as one (`LeanPair.meet`) are one
    // solid, as if the one went on into the other: the web read between those ends is no web, so the pair's need still
    // leans its join (the step's join is as built) and the pair has no record, and so no line
    if (pair.join !== undefined) {
      const record: LeanPairRecord | null = pair.meet ? null : {
        a: sockets[a].keyId, b: sockets[b].keyId, sideA, sideB, gapMm: gap, stepMm: step, unleanedMm: unleaned, leanMm: 0,
        higher: sockets[higher].keyId, webMm: unleaned,
      };
      joined.push({ join: pair.join, web, cap, unleaned, record, lower: { body: lower, s: lower === a ? sa : sb }, higher: { body: higher, s: higher === a ? sa : sb }, i });
      if (record) records.push(record);
      continue;
    }
    const L = unleaned >= SOCKET_WEB_MIN_MM ? 0 : leanFor(web, cap, SOCKET_WEB_MIN_MM);
    if (L > 0) {
      pushSide(lower, i, lower === a ? sa : sb, false, L);
      pushSide(higher, i, higher === a ? sa : sb, true, L);
    }
    records.push({
      a: sockets[a].keyId, b: sockets[b].keyId, sideA, sideB, gapMm: gap, stepMm: step, unleanedMm: unleaned, leanMm: L,
      higher: sockets[higher].keyId, webMm: L > 0 ? web(L) : unleaned,
    });
  }
  // the pairs of a join: one L, the largest any of them needs up to the tightest cap, pushes them all
  for (const key of new Set(joined.map((j) => j.join))) {
    const js = joined.filter((j) => j.join === key);
    const cap = Math.min(...js.map((j) => j.cap));
    let L = 0;
    for (const j of js) {
      if (j.unleaned >= SOCKET_WEB_MIN_MM) continue;
      L = Math.max(L, leanFor(j.web, cap, SOCKET_WEB_MIN_MM));
    }
    joinL.set(key, L);
    for (const j of js) {
      if (j.record) {
        j.record.leanMm = L;
        j.record.webMm = L > 0 ? j.web(L) : j.unleaned;
      }
      if (L > 0) {
        pushSide(j.lower.body, j.i, j.lower.s, false, L);
        pushSide(j.higher.body, j.i, j.higher.s, true, L);
      }
    }
  }
  // the joins' sides (`judgeJoins`) and the front pairs' corners: pushed as a pair's are, a corner a pair and a join push
  // on one axis taking the larger
  for (const j of joins) if (j.L > 0) pushSide(j.body, j.axis, j.sign, j.head, j.L, j.end);
  // the facing ends that meet as one (`LeanPair.meet`): each corner pair takes the larger push across
  const facing = (pair: LeanPair): { i: number; sa: number; sb: number } => {
    const i = ax(pair.axis);
    return {
      i, sa: Math.sign(localOf(sockets[pair.a], sockets[pair.b].worldPosition).getComponent(i)) || 1,
      sb: Math.sign(localOf(sockets[pair.b], sockets[pair.a].worldPosition).getComponent(i)) || 1,
    };
  };
  const meetInto = (into: Map<number, Vec3>, pair: LeanPair): void => {
    const { i, sa, sb } = facing(pair), o = 1 - i;
    for (const head of [true, false]) {
      const ca = sideCorners(pair.a, i, sa, head), cb = sideCorners(pair.b, i, sb, head);
      for (let e = 0; e < 2; e++) {
        const pa = into.get(ca[e]) ?? [0, 0, 0], pb = into.get(cb[e]) ?? [0, 0, 0];
        const m = Math.abs(pa[o]) >= Math.abs(pb[o]) ? pa[o] : pb[o];
        if (m === 0) continue;
        pa[o] = m;
        pb[o] = m;
        into.set(ca[e], pa);
        into.set(cb[e], pb);
      }
    }
  };
  for (const pair of pairs) if (pair.meet) meetInto(push, pair);
  // THE STEP'S STRIP (a join whose facing ends meet, Square the Top's two bars at a step, `stepOf` their outer columns'
  // top sockets): the zipper lays a strip across the two bars' facing ends and on to those sockets' far corners. Its web
  // is read on the strip itself, the true gap between its top and its bottom (each quad read on both its diagonals,
  // whichever the zipper takes), with every push and the meet in; short of the web minimum the join leans on, one L
  // for all its pairs as before, up to its cap
  const placed = (P: Map<number, Vec3>, v: number): Vec3 => {
    const l = S.vLocal[v], p = P.get(v) ?? [0, 0, 0];
    const w = new THREE.Vector3(l[0] + p[0], l[1] + p[1], l[2] + p[2]).applyMatrix4(sockets[S.vBody[v]].worldMatrix);
    return [w.x, w.y, w.z];
  };
  for (const pair of pairs) {
    if (!pair.meet || pair.join === undefined || !pair.stepOf) continue;
    const js = joined.filter((j) => j.join === pair.join);
    const { i, sa, sb } = facing(pair);
    const [tA, tB] = pair.stepOf;
    const sA = Math.sign(localOf(sockets[tA], sockets[tB].worldPosition).getComponent(i)) || 1;
    const sB = Math.sign(localOf(sockets[tB], sockets[tA].worldPosition).getComponent(i)) || 1;
    // each side's chain along the strip, far end of the bar, its near end, the column's far corner (by the other axis's
    // sign: a side's corners run -, +)
    const chain = (bar: number, s: number, top: number, st: number, head: boolean): number[] => {
      const b = sideCorners(bar, i, s, head), t = sideCorners(top, i, st, head);
      return [b[1], b[0], t[1]];
    };
    const ends = [true, false].map((head) => [chain(pair.a, sa, tA, sA, head), chain(pair.b, sb, tB, sB, head)]);
    const strip = (P: Map<number, Vec3>): number => {
      const tris = (head: boolean): StripTri[] => {
        const [a, b] = ends[head ? 0 : 1].map((c) => c.map((v) => placed(P, v)));
        return [0, 1].flatMap((k): StripTri[] => [[a[k], a[k + 1], b[k + 1]], [a[k], b[k + 1], b[k]], [a[k], a[k + 1], b[k]], [a[k + 1], b[k + 1], b[k]]]);
      };
      const top = tris(true), bot = tris(false);
      let mm = Infinity;
      for (const t of top) for (const u of bot) { const g = triGapUnder(t, u, mm); if (g && g.mm < mm) mm = g.mm; }
      return mm;
    };
    if (strip(push) >= SOCKET_WEB_MIN_MM) continue;
    const L0 = joinL.get(pair.join) ?? 0;
    const cap = Math.min(...js.map((j) => j.cap));
    const withL = (L: number): Map<number, Vec3> => {
      const P = new Map([...push].map(([v, p]): [number, Vec3] => [v, [...p] as Vec3]));
      for (const j of js) {
        pushInto(P, j.lower.body, j.i, j.lower.s, false, L);
        pushInto(P, j.higher.body, j.i, j.higher.s, true, L);
      }
      for (const q of pairs) if (q.meet) meetInto(P, q);
      return P;
    };
    // the strip's web is read on its triangles, so the pairs' own search (`leastL`: doubling steps, then the secant)
    const need = leastL((L) => strip(withL(L)), L0, cap);
    const L = Math.max(need.L, L0);
    for (const [v, p] of withL(L)) push.set(v, p);
    const stripMm = strip(push);
    // each pair's line reads its own web at the join's L; the strip lies across the two bars' meeting, one solid, so it
    // is logged here and names nothing for the bar (`barSkinReadings` leaves it out as built)
    joinL.set(pair.join, L);
    for (const j of js) {
      if (!j.record) continue;
      j.record.leanMm = L;
      j.record.webMm = j.web(L);
    }
    stripLog.push(`lean ${pair.join}: the step's strip read ${strip(withL(L0)).toFixed(3)} mm at L ${L0.toFixed(3)}, leaned to L ${L.toFixed(3)} (${stripMm.toFixed(3)} mm)${webReadsShort(stripMm) ? `, CAPPED short of ${SOCKET_WEB_MIN_MM.toFixed(2)}` : ''}`);
  }
  const corners = new Map<string, Vec3[]>();
  for (const [v, p] of push) {
    const l = S.vLocal[v];
    const s = sockets[S.vBody[v]];
    const w = new THREE.Vector3(l[0] + p[0], l[1] + p[1], l[2] + p[2]).applyMatrix4(s.worldMatrix);
    S.V[3 * v] = w.x;
    S.V[3 * v + 1] = w.y;
    S.V[3 * v + 2] = w.z;
    if (!corners.has(s.keyId)) corners.set(s.keyId, Array.from({ length: 8 }, (): Vec3 => [0, 0, 0]));
    corners.get(s.keyId)![cornerIndex(l[0], l[1], near(l[2], 0))] = p;
  }
  S.lean = push;
  const leaned = records.filter((r) => r.leanMm > 0);
  const log = [
    `lean: ${leaned.length} of ${pairs.length} pairs leaned, largest ${Math.max(0, ...leaned.map((r) => r.leanMm)).toFixed(3)} mm, ${records.filter(leanPairShort).length} capped${notFacing.length ? `; not facing (gap 0 or less): ${notFacing.join(', ')}` : ''}`,
    ...records.filter((r) => r.leanMm > 0 || leanPairShort(r)).map((r) => `lean ${r.a} ${r.sideA} / ${r.b} ${r.sideB}: gap ${r.gapMm.toFixed(2)}, step ${r.stepMm.toFixed(2)}, web ${r.unleanedMm.toFixed(2)} unleaned, L ${r.leanMm.toFixed(3)} (head ${r.higher})${leanPairShort(r) ? `, CAPPED short of ${SOCKET_WEB_MIN_MM.toFixed(2)}` : ''}`),
    ...stripLog,
  ];
  return { pairs: records, corners, paired, log };
}

// =============================================================================
// Bodies' tops in plan
// =============================================================================

/** A body's four top corners by their x and y signs, in order round the box. */
export const TOP_CORNERS: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** The plan segment `a`-`b` enters the convex quad `q` (its corners in order): an end inside it, or the segment
 * crossing one of its edges. */
function segmentMeetsQuad(a: P2, b: P2, q: P2[]): boolean {
  const side = (o: P2, p: P2, r: P2) => (p[0] - o[0]) * (r[1] - o[1]) - (p[1] - o[1]) * (r[0] - o[0]);
  const inside = (p: P2) => {
    const s = q.map((c, k) => side(c, q[(k + 1) % q.length], p));
    return s.every((x) => x > 0) || s.every((x) => x < 0);
  };
  if (inside(a) || inside(b)) return true;
  return q.some((c, k) => {
    const d = q[(k + 1) % q.length];
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  });
}
