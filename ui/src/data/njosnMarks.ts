/**
 * The pads and holes of a PCB board's njosn as the user makes marks of them, and the shape of a mark the user made
 * (`LykillUserMarkRecord`): its members' places on a body, their hull, the way their pattern lies, whether the pattern
 * is the same turned half a turn, and the fit of a part's pins to the members.
 *
 * A PAD'S ID is its footprint's id and its place in the footprint's list of pads, from 1 (`TRRS1.p3`), as a hole's is
 * (`TRRS1.h3`): the njosn names no pad. A pad has no size in the njosn, so it is a disc of `PAD_RADIUS_MM`; a hole is a
 * disc of its own size (a slot of its length). The njosn holds the half the KiCad file draws; every other body is its
 * mirror (x negated).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillUserMarkRecord } from '../types/lykillBoard';
import type { LykillNjosn } from '../types/lykillNjosn';
import { wrappedDeg } from './wrappedDeg';

/** The radius a pad is drawn and hulled with, mm. */
const PAD_RADIUS_MM = 0.5;
/** A part's pin reaches a member within this, mm; two pairs of points match when their lengths differ by no more. */
const FIT_TOL_MM = 0.5;
/** A member's twin through the pattern's middle stands within this of a member where the pattern is symmetric, mm. */
const SYMMETRY_TOL_MM = 0.25;
/** The points of the ring each member's disc is hulled by. */
const RING_POINTS = 12;

type P2 = [number, number];

/** A pad or a hole of the njosn, in the drawn half's frame. */
export interface NjosnItem {
  id: string;
  kind: 'pad' | 'hole';
  footprint: string;
  x: number;
  y: number;
  radiusMm: number;
  /** A pad's own name ("1", "GND"); a hole's id. */
  name: string;
  /** A pad's net, where it is on one. */
  net?: string;
}

/** The id of the pad at `index` (from 0) of footprint `footprint`'s list. */
const padIdOf = (footprint: string, index: number): string => `${footprint}.p${index + 1}`;

const ITEMS = new WeakMap<LykillNjosn, ReadonlyMap<string, NjosnItem>>();

/** Every pad and hole of `njosn`, by id: the pads in the order of their footprints' lists, then the holes. */
export function njosnItemsOf(njosn: LykillNjosn): ReadonlyMap<string, NjosnItem> {
  const held = ITEMS.get(njosn);
  if (held) return held;
  const items = new Map<string, NjosnItem>();
  for (const [footprint, pads] of Object.entries(njosn.pads)) {
    pads.forEach((pad, index) => {
      const id = padIdOf(footprint, index);
      items.set(id, { id, kind: 'pad', footprint, x: pad.x, y: pad.y, radiusMm: PAD_RADIUS_MM, name: pad.name, ...(pad.net ? { net: pad.net } : {}) });
    });
  }
  for (const hole of njosn.holes) {
    const radiusMm = Math.max(hole.diameterMm, hole.slot?.lengthMm ?? 0) / 2;
    items.set(hole.id, { id: hole.id, kind: 'hole', footprint: hole.footprint, x: hole.x, y: hole.y, radiusMm, name: hole.id });
  }
  ITEMS.set(njosn, items);
  return items;
}

/** The shape of a mark the user made, on one body (see the header). */
export interface UserMarkShape {
  /** The members found in the njosn, their places on the body, in the record's order. */
  points: P2[];
  /** The members the njosn does not hold. */
  missing: string[];
  /** The hull of the members' discs, counter-clockwise. */
  hull: P2[];
  /** The box of the members' places: min x, min y, max x, max y. */
  box: [number, number, number, number];
  /** The middle of the members' places. */
  middle: P2;
  /** The turn of the pattern's long axis, degrees in [0, 180); 0 where it has none. */
  axisDeg: number;
  /** Whether the pattern is the same turned half a turn about its middle (two members or more). */
  symmetric: boolean;
  /** The face of the first member's footprint, as the njosn draws it. */
  face: 'front' | 'back';
  /** The place of the one member that is a pad named "1"; `null` with none or more than one. */
  pin1: P2 | null;
}

/** The hull of `points`, counter-clockwise (monotone chain). */
function hullOf(points: readonly P2[]): P2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const cross = (o: P2, a: P2, b: P2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: P2[] = [];
  for (const p of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Whether `points` are the same turned half a turn about `middle`. */
function isSymmetric(points: readonly P2[], middle: P2): boolean {
  if (points.length < 2) return false;
  return points.every(([x, y]) => {
    const [tx, ty] = [2 * middle[0] - x, 2 * middle[1] - y];
    return points.some(([qx, qy]) => Math.hypot(qx - tx, qy - ty) <= SYMMETRY_TOL_MM);
  });
}

const middleOf = (points: readonly P2[]): P2 => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
];

/** The turn of the long axis of `points` about `middle` (their second moments), degrees in [0, 180); 0 with none. */
function axisDegOf(points: readonly P2[], middle: P2): number {
  let [sxx, syy, sxy] = [0, 0, 0];
  for (const [x, y] of points) {
    const [dx, dy] = [x - middle[0], y - middle[1]];
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (Math.abs(sxx - syy) < 1e-9 && Math.abs(sxy) < 1e-9) return 0;
  const deg = (Math.atan2(2 * sxy, sxx - syy) * 90) / Math.PI;
  return Math.round((((deg % 180) + 180) % 180) * 1e6) / 1e6;
}

/** The shape of `mark` (a mark the user made, or any group of pads and holes) on a body (`mirrored`: the njosn's
 * mirror); `null` where the njosn holds none of its members. */
export function userMarkShapeOf(njosn: LykillNjosn, mark: Pick<LykillUserMarkRecord, 'members'>, mirrored: boolean): UserMarkShape | null {
  const items = njosnItemsOf(njosn);
  const found = mark.members.flatMap((id) => items.get(id) ?? []);
  if (found.length === 0) return null;
  const mx = (x: number): number => (mirrored ? -x || 0 : x);
  const points = found.map((item): P2 => [mx(item.x), item.y]);
  const ring = found.flatMap((item, i) => Array.from({ length: RING_POINTS }, (_, k): P2 => {
    const a = (2 * Math.PI * k) / RING_POINTS;
    return [points[i][0] + item.radiusMm * Math.cos(a), points[i][1] + item.radiusMm * Math.sin(a)];
  }));
  const middle = middleOf(points);
  const ones = found.filter((item) => item.kind === 'pad' && item.name === '1');
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const face = njosn.footprints.find((fp) => fp.id === found[0].footprint)?.face ?? 'front';
  return {
    points,
    missing: mark.members.filter((id) => !items.has(id)),
    hull: hullOf(ring),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    middle,
    axisDeg: axisDegOf(points, middle),
    symmetric: isSymmetric(points, middle),
    face,
    pin1: ones.length === 1 ? [mx(ones[0].x), ones[0].y] : null,
  };
}

/** A rigid motion in plan of a part's pins onto a mark's members: a point `p` goes to `R(yawDeg) p + (x, y)`. */
export interface PinFit {
  yawDeg: number;
  x: number;
  y: number;
  /** For each pin, in order, whether it stands within reach of a member. */
  reached: boolean[];
}

interface Motion {
  yaw: number;
  x: number;
  y: number;
}

const moved = (m: Motion, [px, py]: P2): P2 => [
  Math.cos(m.yaw) * px - Math.sin(m.yaw) * py + m.x,
  Math.sin(m.yaw) * px + Math.cos(m.yaw) * py + m.y,
];

/** For each pin under `m`, the nearest member's index and distance. */
function nearestOf(m: Motion, pins: readonly P2[], members: readonly P2[]): { index: number; distance: number }[] {
  return pins.map((pin) => {
    const [x, y] = moved(m, pin);
    let index = 0;
    let distance = Infinity;
    members.forEach(([mx, my], i) => {
      const d = Math.hypot(mx - x, my - y);
      if (d < distance) [index, distance] = [i, d];
    });
    return { index, distance };
  });
}

/** How well `m` sets the pins: how many reach a member, and the sum of their squared distances. */
function scoreOf(m: Motion, pins: readonly P2[], members: readonly P2[]): { count: number; error: number } {
  let [count, error] = [0, 0];
  for (const { distance } of nearestOf(m, pins, members)) {
    if (distance <= FIT_TOL_MM) {
      count += 1;
      error += distance * distance;
    }
  }
  return { count, error };
}

/** The motion that best sets the pins that `m` brings within reach on the members they reach (least squares). */
function refined(m: Motion, pins: readonly P2[], members: readonly P2[]): Motion {
  const pairs = nearestOf(m, pins, members).flatMap(({ index, distance }, i) => (distance <= FIT_TOL_MM ? [[pins[i], members[index]] as const] : []));
  if (pairs.length < 2) return m;
  const pm = middleOf(pairs.map(([p]) => p));
  const mm = middleOf(pairs.map(([, q]) => q));
  let [dot, cross] = [0, 0];
  for (const [[px, py], [qx, qy]] of pairs) {
    const [ax, ay, bx, by] = [px - pm[0], py - pm[1], qx - mm[0], qy - mm[1]];
    dot += ax * bx + ay * by;
    cross += ax * by - ay * bx;
  }
  const yaw = Math.atan2(cross, dot);
  return { yaw, x: mm[0] - (Math.cos(yaw) * pm[0] - Math.sin(yaw) * pm[1]), y: mm[1] - (Math.sin(yaw) * pm[0] + Math.cos(yaw) * pm[1]) };
}

const FITS = new Map<string, PinFit | null>();
const FITS_HELD = 256;

/**
 * THE FIT of a part's `pins` (its pins and pegs in plan, as the part stands) to a mark's `members` (their places on
 * the body): the rigid motion in plan that brings the most pins within reach of a member, the least squared distance
 * among equals, from every pair of pins set on every pair of members as long, then refined on the pins it reaches. A
 * pattern of members that is the same turned half a turn about its middle fits two ways: the one turned less than a
 * quarter turn, and with `flip` the other. `null` with fewer than two pins or two members, or where no pair matches.
 */
export function pinFitOf(pins: readonly P2[], members: readonly P2[], flip: boolean): PinFit | null {
  const key = JSON.stringify([pins, members, flip]);
  if (FITS.has(key)) return FITS.get(key) ?? null;
  const fit = pinFitMade(pins, members, flip);
  if (FITS.size >= FITS_HELD) FITS.clear();
  FITS.set(key, fit);
  return fit;
}

function pinFitMade(pins: readonly P2[], members: readonly P2[], flip: boolean): PinFit | null {
  if (pins.length < 2 || members.length < 2) return null;
  let best: { m: Motion; count: number; error: number } | null = null;
  for (let i = 0; i < pins.length; i++) {
    for (let j = i + 1; j < pins.length; j++) {
      const [qi, qj] = [pins[i], pins[j]];
      const lengthQ = Math.hypot(qj[0] - qi[0], qj[1] - qi[1]);
      if (lengthQ < FIT_TOL_MM) continue;
      const turnQ = Math.atan2(qj[1] - qi[1], qj[0] - qi[0]);
      for (let k = 0; k < members.length; k++) {
        for (let l = 0; l < members.length; l++) {
          if (k === l) continue;
          const [mk, ml] = [members[k], members[l]];
          if (Math.abs(Math.hypot(ml[0] - mk[0], ml[1] - mk[1]) - lengthQ) > FIT_TOL_MM) continue;
          const yaw = Math.atan2(ml[1] - mk[1], ml[0] - mk[0]) - turnQ;
          const m = { yaw, x: mk[0] - (Math.cos(yaw) * qi[0] - Math.sin(yaw) * qi[1]), y: mk[1] - (Math.sin(yaw) * qi[0] + Math.cos(yaw) * qi[1]) };
          const { count, error } = scoreOf(m, pins, members);
          if (!best || count > best.count || (count === best.count && error < best.error - 1e-9)) best = { m, count, error };
        }
      }
    }
  }
  if (!best) return null;
  let m = refined(best.m, pins, members);
  const middle = middleOf(members);
  if (isSymmetric(members, middle)) {
    // The two ways a symmetric pattern takes the part: the one turned less than a quarter turn first.
    const other = { yaw: m.yaw + Math.PI, x: 2 * middle[0] - m.x, y: 2 * middle[1] - m.y };
    const turnDeg = wrappedDeg((m.yaw * 180) / Math.PI);
    const firstIsM = turnDeg > -90 && turnDeg <= 90;
    m = firstIsM === flip ? other : m;
  }
  const round = (n: number): number => Math.round(n * 1e6) / 1e6;
  return {
    yawDeg: round(wrappedDeg((m.yaw * 180) / Math.PI)),
    x: round(m.x),
    y: round(m.y),
    reached: nearestOf(m, pins, members).map(({ distance }) => distance <= FIT_TOL_MM),
  };
}
