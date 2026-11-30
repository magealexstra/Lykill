/**
 * mountToWall.wallSeat.ring -- THE WELLED ENGINE'S WALLS (`KeyWallRegion`, see `index.ts`): the region's corners read
 * from the keys (`wallRegionOf`), the outline as a ring (`ringOf`), a wall's run on it (`ringFrameOf`), its face over
 * the part's width (`faceAt`), a seat's place on it (`ringPlaceOf`), a pose read back (`ringReadOf`), and whether a
 * point stands on a wall's run (`onRunOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyWallRegion, MountHand, WallCorners } from '../mountToWall.types';
import type { AnchorMatrix } from '../mountToWall.anchor';
import { insideLoop, signedArea } from '../../shell/outline2d';
import { CORNER_BAND_SHARE, MAX_SLANT_DEG, WALLS, WIDTH_SAMPLES, asLeft, leftOf, turned, type FrameCorners, type P2, type PlaceRead, type PlaceReadBack, type WallName, type WallSpec } from './mountToWall.wallSeat.frame';

/** A pose's read back (`readWallSeat`) moves its place until its face's normal through the ring point passes within this
 * of the end's point, mm, in at most `READ_STEPS` steps (one on a straight stretch). */
const READ_TOL_MM = 1e-6;

const READ_STEPS = 12;

/** Two lengths along the ring this close are one point, mm. */
const RING_TOL_MM = 1e-6;

/** Where the line through `from` along `d` leaves the region inside `outline`: the first place past `from` where `from`
 * is inside it, else the last place before `from`; `null` where the line meets the outline on neither side. */
function diagonalExit(outline: readonly P2[], from: P2, d: P2): P2 | null {
  const within = insideLoop(outline, from[0], from[1]);
  let best: number | null = null;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - from[0], wy = a[1] - from[1];
    // The meeting point: `t` along the line, `u` along the edge.
    const t = (wx * ey - wy * ex) / den;
    const u = (wx * d[1] - wy * d[0]) / den;
    if (u < 0 || u > 1) continue;
    if (within ? t > 0 && (best === null || t < best) : t < 0 && (best === null || t > best)) best = t;
  }
  return best === null ? null : [from[0] + best * d[0], from[1] + best * d[1]];
}

/** The keys of `keys` (left-read plan) in `wall`'s band: its frame's back third of the keys' depth (see the header). */
function inBandOf(keys: readonly P2[], wall: WallName): P2[] {
  const spec = WALLS.find((w) => w.wall === wall);
  if (!spec) return [];
  const ys = keys.map((p) => turned(p, spec.quarterTurns)[1]);
  const maxY = Math.max(...ys), minY = Math.min(...ys);
  const bandY = maxY - (maxY - minY) * CORNER_BAND_SHARE;
  return keys.filter((_, i) => ys[i] >= bandY);
}

/** The ring's corner where `a` and `b` meet, toward the left-read plan diagonal `d` (its x and y each 1 or -1): where
 * the diagonal from the corner key, the key of either wall's band farthest along it, leaves the region inside `left`
 * (see the header). Both walls read this one point. */
function ringCornerOf(left: readonly P2[], keys: readonly P2[], a: WallName, b: WallName, d: P2): P2 | null {
  let key: P2 | null = null;
  for (const p of [...inBandOf(keys, a), ...inBandOf(keys, b)]) {
    if (key === null || p[0] * d[0] + p[1] * d[1] > key[0] * d[0] + key[1] * d[1]) key = p;
  }
  return key && diagonalExit(left, key, [d[0] * Math.SQRT1_2, d[1] * Math.SQRT1_2]);
}

/**
 * THE WELLED ENGINE'S REGION A WALL SEAT IS READ ON (`KeyWallRegion`): `outline`, the region inside the walls, each
 * wall's corners read from `keys`, the key sockets' plan (every socket's collar corners), and the half's `anchor` a
 * place along a wall is measured from, all in the half's own frame of `hand`'s half (see the header). Made once where
 * the region is read, so every reader of a build takes the same corners. The four corners of the ring, each one point
 * its two walls share (`JOINS`): the inner back, the outer back, the inner front and the outer front: the ends of the
 * walls' runs, never the measure of a place on them.
 */
export function wallRegionOf(
  outline: readonly [number, number][], keys: readonly [number, number][], hand: MountHand, anchor: AnchorMatrix,
): KeyWallRegion {
  const left = asLeft(outline, hand);
  const leftKeys = asLeft(keys, hand);
  const found = left.length >= 3 && leftKeys.length > 0;
  const corner = (a: WallName, b: WallName, d: P2): P2 | null => {
    const at = found ? ringCornerOf(left, leftKeys, a, b, d) : null;
    return at && leftOf(at, hand);
  };
  const innerBack = corner('back', 'innerSide', [1, 1]), outerBack = corner('back', 'outerSide', [-1, 1]);
  const innerFront = corner('front', 'innerSide', [1, -1]), outerFront = corner('front', 'outerSide', [-1, -1]);
  const wall = (start: P2 | null, far: P2 | null): WallCorners | null => (start && far ? { start, far } : null);
  return {
    cornersFrom: 'keys',
    outline: outline.map((p): [number, number] => [p[0], p[1]]),
    corners: {
      back: wall(innerBack, outerBack), innerSide: wall(innerBack, innerFront),
      outerSide: wall(outerBack, outerFront), front: wall(innerFront, outerFront),
    },
    anchor,
  };
}

/** `a` brought into `[0, m)`. */
const wrapTo = (a: number, m: number): number => ((a % m) + m) % m;

/** A closed outline measured by its length along it (see the header): its points and the length to each from the
 * first (`arc`, one more than the points, its last the whole length `total`). */
interface Ring {
  points: P2[];
  arc: number[];
  total: number;
}

/** `points` as a ring, counter-clockwise (a clockwise outline is reversed). */
function ringOf(points: readonly P2[]): Ring {
  const ccw = (signedArea(points) < 0 ? [...points].reverse() : [...points]).map((p): P2 => [p[0], p[1]]);
  const n = ccw.length;
  const arc = [0];
  for (let i = 1; i <= n; i++) arc.push(arc[i - 1] + Math.hypot(ccw[i % n][0] - ccw[i - 1][0], ccw[i % n][1] - ccw[i - 1][1]));
  return { points: ccw, arc, total: arc[n] };
}

/** The point `s` along `ring`, taken round it. */
function ringPointAt(ring: Ring, s: number): P2 {
  const { points, arc, total } = ring;
  const t = wrapTo(s, total);
  let lo = 0, hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arc[mid] <= t) lo = mid; else hi = mid - 1;
  }
  const f = (t - arc[lo]) / Math.max(arc[lo + 1] - arc[lo], 1e-12);
  const p = points[lo], q = points[(lo + 1) % points.length];
  return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
}

/** How far along `ring` its nearest point to `p` stands. */
function ringArcOf(ring: Ring, p: P2): number {
  const { points, arc } = ring;
  let best = 0, least = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const len2 = ex * ex + ey * ey;
    const f = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / len2)) : 0;
    const d = Math.hypot(a[0] + f * ex - p[0], a[1] + f * ey - p[1]);
    if (d < least) { least = d; best = arc[i] + f * (arc[i + 1] - arc[i]); }
  }
  return best;
}

/** A welled wall as read on its ring: the outline in the wall's frame as a ring, the wall's corners there (`cornerX`
 * the start corner's x), and its RUN on the ring: the arc between them that faces +y (counter-clockwise from `runFrom`,
 * `runLength` long; counter-clockwise the top of a ring runs from its +x end to its -x end). */
interface WallFrame {
  ring: Ring;
  cornerX: number;
  far: P2;
  runFrom: number;
  runLength: number;
}

/** The welled wall `spec` names, its outline `turnedOutline` and its corners `corners` in its frame. */
export function ringFrameOf(turnedOutline: readonly P2[], spec: WallSpec, corners: FrameCorners): WallFrame {
  const ring = ringOf(turnedOutline);
  const atCorner = ringArcOf(ring, corners.corner), atFar = ringArcOf(ring, corners.far);
  const runFrom = spec.startSign === 1 ? atCorner : atFar;
  const runLength = wrapTo((spec.startSign === 1 ? atFar : atCorner) - runFrom, ring.total);
  return { ring, cornerX: corners.corner[0], far: corners.far, runFrom, runLength };
}

/** A point this near the ring stands on it, mm (`onRunOf`). */
const ON_RING_MM = 1e-3;

/** Whether the point `p` (the frame) stands on `frame`'s wall: on the ring and on the wall's run, between its corners. */
export function onRunOf(frame: WallFrame, p: P2): boolean {
  const s = ringArcOf(frame.ring, p);
  const at = ringPointAt(frame.ring, s);
  if (Math.hypot(at[0] - p[0], at[1] - p[1]) > ON_RING_MM) return false;
  const intoRun = wrapTo(s - frame.runFrom, frame.ring.total);
  return intoRun <= frame.runLength + ON_RING_MM || intoRun >= frame.ring.total - ON_RING_MM;
}

/** The place at frame x `x` on `frame`'s wall: its ring point, where the line `x` meets the wall's run (the highest such
 * meeting), and how far along the ring that point stands; `null` where the line meets the run nowhere. */
function ringPlaceAt(frame: WallFrame, x: number): { p: P2; s: number } | null {
  const { points, arc, total } = frame.ring;
  let best: { p: P2; s: number } | null = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a[0] === b[0]) continue;
    const f = (x - a[0]) / (b[0] - a[0]);
    if (f < 0 || f > 1) continue;
    const s = arc[i] + f * (arc[i + 1] - arc[i]);
    const intoRun = wrapTo(s - frame.runFrom, total);
    if (intoRun > frame.runLength + RING_TOL_MM && intoRun < total - RING_TOL_MM) continue;
    const y = a[1] + f * (b[1] - a[1]);
    if (best === null || y > best.p[1]) best = { p: [x, y], s };
  }
  return best;
}

/** The wall's face at a place (see the header): a point on it (`c`, the samples' middle), its direction (`t`, toward
 * +x), its slant off the frame's x axis (radians) and how far the ring strays from it at most across the part's width
 * (`strayMm`: a straight stretch stays on it, a corner round does not). */
interface RingFace {
  c: P2;
  t: P2;
  slantRad: number;
  strayMm: number;
}

/** The face too steep to be the wall's (its slant in degrees). */
type RingFaceMiss = { miss: 'slant'; deg: number };

/** The wall's face about the point `s` along `ring` over `widthMm` of it (see the header): the line square to the
 * samples (the principal axis of their spread), the same whichever frame the ring is turned into. */
function faceAt(ring: Ring, s: number, widthMm: number): RingFace | RingFaceMiss {
  const samples: P2[] = [];
  for (let i = 0; i <= WIDTH_SAMPLES; i++) samples.push(ringPointAt(ring, s + widthMm * (i / WIDTH_SAMPLES - 0.5)));
  const c: P2 = [samples.reduce((a, p) => a + p[0], 0) / samples.length, samples.reduce((a, p) => a + p[1], 0) / samples.length];
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of samples) {
    const dx = x - c[0], dy = y - c[1];
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  const slantRad = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (Math.abs(slantRad) > (MAX_SLANT_DEG * Math.PI) / 180) return { miss: 'slant', deg: (slantRad * 180) / Math.PI };
  const t: P2 = [Math.cos(slantRad), Math.sin(slantRad)];
  const strayMm = Math.max(...samples.map(([x, y]) => Math.abs(-(x - c[0]) * t[1] + (y - c[1]) * t[0])));
  return { c, t, slantRad, strayMm };
}

/** The foot of `p` on `face`'s line. */
function footOn(face: RingFace, p: P2): P2 {
  const along = (p[0] - face.c[0]) * face.t[0] + (p[1] - face.c[1]) * face.t[1];
  return [face.c[0] + along * face.t[0], face.c[1] + along * face.t[1]];
}

/** The place on `frame`'s wall a wall-facing end at `e` (the frame) stands at (see the header): the frame x whose ring
 * point's foot on its face is the end's own, found from the end's x a step at a time (each step exact on a straight
 * stretch) and kept on the wall's run; with its ring point and its face. `null` where the run or the face does not read. */
function readPlaceOf(frame: WallFrame, e: P2, widthMm: number): { x: number; p: P2; face: RingFace } | null {
  const lo = Math.min(frame.cornerX, frame.far[0]), hi = Math.max(frame.cornerX, frame.far[0]);
  let x = Math.max(lo, Math.min(hi, e[0]));
  for (let step = 0; step < READ_STEPS; step++) {
    const place = ringPlaceAt(frame, x);
    if (!place) return null;
    const face = faceAt(frame.ring, place.s, widthMm);
    if ('miss' in face) return null;
    // How far along the face the end stands past the ring point; a step of x moves the point 1 / cos(slant) as far.
    const r = (e[0] - place.p[0]) * face.t[0] + (e[1] - place.p[1]) * face.t[1];
    const next = Math.max(lo, Math.min(hi, x + r * Math.cos(face.slantRad)));
    if (Math.abs(r) <= READ_TOL_MM || next === x || step === READ_STEPS - 1) return { x, p: place.p, face };
    x = next;
  }
  return null;
}

/** The welled place at frame x `x` on `frame`'s wall, its end's point `gapMm` off the face; `where` the refusal's
 * numbers. */
export function ringPlaceOf(frame: WallFrame, x: number, widthMm: number, gapMm: number, where: () => string): PlaceRead {
  const place = ringPlaceAt(frame, x);
  if (!place) return { refused: `the place off the wall: the line x ${x.toFixed(2)} meets no point of the wall's run; ${where()}` };
  const face = faceAt(frame.ring, place.s, widthMm);
  if ('miss' in face) return { refused: `the slant: the wall's face ${face.deg.toFixed(1)} degrees off its axis, over ${MAX_SLANT_DEG}; ${where()}` };
  // The end's point: the ring point's foot on the face, `gapMm` back along the face's normal (+y side out).
  const foot = footOn(face, place.p);
  return { end: [foot[0] + gapMm * face.t[1], foot[1] - gapMm * face.t[0]], slantRad: face.slantRad, strayMm: face.strayMm };
}

/** The end's point `e` read back on the welled wall `frame` (see the header); `null` where its wall does not read it. */
export function ringReadOf(frame: WallFrame, e: P2, widthMm: number): PlaceReadBack | null {
  const at = readPlaceOf(frame, e, widthMm);
  if (!at) return null;
  const { c, t, slantRad } = at.face;
  // The end's point back from the face along its normal (-t.y, t.x), the +y side out: negative, into the wall.
  return { x: at.x, slantRad, gapMm: (c[1] - e[1]) * t[0] - (c[0] - e[0]) * t[1] };
}
