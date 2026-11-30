/**
 * RING OR ROWS: the one detector that decides how a hand's thumb table is read, and the table's frame either way.
 *
 * A thumb row of three or more keys whose centres fit a circle of `RING_RADIUS_LIMIT_MM` radius or less is a RING
 * (`ringOfRow`): a ring around a 55 mm ball with its 4 mm rim gap stands at 40.5 mm, the first fan in the library at
 * 55 mm. The fit is the least-squares circle through the key centres; the keys stand on it when they lie no wider
 * about it than a straight row may lie about its line (`THUMB_ROW_SPLIT_MM`, the furthest key from the centre less the
 * nearest). A row of three keys always fits a circle; a straight or gently bent row fits one far wider than the limit.
 * And each key of a ring FACES its centre: one of its own axes (a key's turn read within a quarter turn, as a square
 * cap is) lies within `RING_FACING_LIMIT_DEG` of its line from the centre. A row whose centres bend round a tight
 * circle but whose keys do not turn with it (a manuform's thumb rows) is a row.
 *
 * A hand whose rows hold a ring reads its whole table about that ring's centre (`thumbTableFrame`): the ring of the
 * primary's row, else the ring of the row with the most keys. Its rows are rings, ordered by their distance from the
 * centre, the outermost nearest the user, so the next ring in is the row above and the rows rise toward the centre
 * as rows rise away from the user. Its keys are ordered along the ring by their angle about the centre, read as the
 * arc at the primary's radius from the primary's own radial line, so a key on the next ring out or in stands on the
 * line of the key it steps from. A hand with no ring reads its rows straight, in the primary's frame.
 *
 * Plain numbers in and out. Strictly zero emojis. 100% strict TypeScript.
 */

import { THUMB_ROW_SPLIT_MM } from './boardWellPose.thumb';

/** The widest ring, mm: the largest radius a row's key centres may fit and read as a ring. */
const RING_RADIUS_LIMIT_MM = 45;

/** How far a ring's key may turn from facing the ring's centre, degrees (see the file's head). */
const RING_FACING_LIMIT_DEG = 20;

/** A key's centre in the plane, mm. */
interface RingPoint {
  x: number;
  y: number;
}

/** A key's turn about the plane's normal, radians, by the key. */
type TurnOf<P> = (p: P) => number;

/** The circle a ring's key centres fit: its centre and radius, mm, in the frame the points were given in. */
export interface ThumbRing {
  centre: readonly [number, number];
  radiusMm: number;
}

/** The least-squares circle through `points` (the algebraic fit); undefined where they lie on a line. */
function circleThrough(points: ReadonlyArray<RingPoint>): ThumbRing | undefined {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  const u = points.map((p) => [p.x - mx, p.y - my] as const);
  const sum = (f: (a: number, b: number) => number) => u.reduce((s, [a, b]) => s + f(a, b), 0);
  const suu = sum((a) => a * a);
  const svv = sum((_, b) => b * b);
  const suv = sum((a, b) => a * b);
  const ru = sum((a, b) => a * a * a + a * b * b) / 2;
  const rv = sum((a, b) => b * b * b + b * a * a) / 2;
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9 * Math.max(1, suu * svv)) return undefined;
  const uc = (ru * svv - rv * suv) / det;
  const vc = (rv * suu - ru * suv) / det;
  return { centre: [uc + mx, vc + my], radiusMm: Math.sqrt(uc * uc + vc * vc + (suu + svv) / n) };
}

const distanceFrom = (ring: ThumbRing, p: RingPoint): number => Math.hypot(p.x - ring.centre[0], p.y - ring.centre[1]);

/**
 * How far `p`, turned `turnRad`, turns from facing the centre of `ring`, degrees: the nearest of its own axes to its
 * line from the centre (its turn less that line's angle, within a quarter turn).
 */
function facingOffDeg(ring: ThumbRing, p: RingPoint, turnRad: number): number {
  const quarter = Math.PI / 2;
  const off = turnRad - Math.atan2(p.y - ring.centre[1], p.x - ring.centre[0]);
  const within = ((off % quarter) + quarter) % quarter;
  return (Math.min(within, quarter - within) * 180) / Math.PI;
}

/**
 * The ring `points` (one thumb row's keys, each turned `turnOf`) make, or undefined where the row is a row (see the
 * file's head).
 */
function ringOfRow<P extends RingPoint>(points: ReadonlyArray<P>, turnOf: TurnOf<P>): ThumbRing | undefined {
  if (points.length < 3) return undefined;
  const ring = circleThrough(points);
  if (!ring || ring.radiusMm > RING_RADIUS_LIMIT_MM) return undefined;
  const radii = points.map((p) => distanceFrom(ring, p));
  if (Math.max(...radii) - Math.min(...radii) > THUMB_ROW_SPLIT_MM) return undefined;
  return points.every((p) => facingOffDeg(ring, p, turnOf(p)) <= RING_FACING_LIMIT_DEG) ? ring : undefined;
}

/**
 * The ring a hand's table is read about (see the file's head): of `rows` (each row's key centres), the ring of the row
 * holding `primary`, else the ring of the row with the most keys (the first of as many). Undefined: the hand's rows
 * are rows.
 */
function handRingOf<P extends RingPoint>(
  rows: ReadonlyArray<ReadonlyArray<P>>, primary: P, turnOf: TurnOf<P>,
): { ring: ThumbRing; row: ReadonlyArray<P> } | undefined {
  const own = rows.find((row) => row.includes(primary));
  const ownRing = own && ringOfRow(own, turnOf);
  if (own && ownRing) return { ring: ownRing, row: own };
  let best: { ring: ThumbRing; row: ReadonlyArray<P> } | undefined;
  for (const row of rows) {
    const ring = row === own ? undefined : ringOfRow(row, turnOf);
    if (ring && (!best || row.length > best.row.length)) best = { ring, row };
  }
  return best;
}

/** The frame a hand's thumb table is read in (see the file's head). */
export interface ThumbTableFrame {
  /** The ring the table is read about; undefined: the rows are rows. */
  ring?: ThumbRing;
  /** A key's place across the rows, mm: greater away from the user, and on a ring nearer its centre. */
  across(p: RingPoint): number;
  /** A key's place along its row from the primary's, mm, inboard positive: on a ring the arc at the primary's radius. */
  along(p: RingPoint): number;
}

const TURN = 2 * Math.PI;
const wrap = (a: number): number => ((a % TURN) + TURN) % TURN;

/**
 * The frame of a hand's thumb table (see the file's head): `rows` its rows' keys (centres, each turned `turnOf`),
 * `primary` the primary thumb (one of them), `inboard` and `up` the primary's unit axes in the plane. On a ring the
 * angles are counted from the middle of the widest gap between the ring's own keys, so a ring that wraps past half a turn still counts
 * in order, and inboard along the ring is the way the ring leaves the primary toward its inboard (a ring square to
 * the inboard there: toward its up).
 */
export function thumbTableFrame<P extends RingPoint>(
  rows: ReadonlyArray<ReadonlyArray<P>>, primary: P, inboard: readonly [number, number], up: readonly [number, number],
  turnOf: TurnOf<P>,
): ThumbTableFrame {
  const found = handRingOf(rows, primary, turnOf);
  if (!found) {
    const dot = (p: RingPoint, [ux, uy]: readonly [number, number]) => (p.x - primary.x) * ux + (p.y - primary.y) * uy;
    return { across: (p) => dot(p, up), along: (p) => dot(p, inboard) };
  }
  const { ring } = found;
  const [cx, cy] = ring.centre;
  const angleOf = (p: RingPoint) => Math.atan2(p.y - cy, p.x - cx);
  const angles = found.row.map((p) => wrap(angleOf(p))).sort((a, b) => a - b);
  const gaps = angles.map((a, i) => ({ from: a, size: i + 1 < angles.length ? angles[i + 1] - a : angles[0] + TURN - a }));
  const widest = gaps.reduce((a, b) => (b.size > a.size ? b : a));
  const cut = widest.from + widest.size / 2;
  const turned = (p: RingPoint) => wrap(angleOf(p) - cut);
  const radius = distanceFrom(ring, primary);
  const theta = angleOf(primary);
  const [tx, ty] = [-Math.sin(theta), Math.cos(theta)];
  const leaning = tx * inboard[0] + ty * inboard[1];
  const sense = Math.abs(leaning) > 1e-6 ? Math.sign(leaning) : Math.sign(tx * up[0] + ty * up[1]) || 1;
  return {
    ring,
    across: (p) => -distanceFrom(ring, p),
    along: (p) => sense * (turned(p) - turned(primary)) * radius,
  };
}

/**
 * The angle, radians, between two caps on a ring of `radiusMm`, each facing its centre, at which they clear each other
 * by `gapMm`: their inner corners, the nearest points, `gapMm` apart. A cap is `alongMm` along the ring and `acrossMm`
 * across it; its inner corner stands `acrossMm / 2` in from the radius and `alongMm / 2` to the side, an angle
 * atan(along / 2 / (r - across / 2)) off its centre's line at a distance d from the centre, so the angle is
 * 2 (atan(along / 2 / (r - across / 2)) + asin(gap / 2d)); with no gap, 2 atan(cap / 2 / (r - cap / 2)) for a square
 * cap. Undefined where the ring is no wider than half a cap (the corners meet at its centre).
 */
export function capClearAngleRad(radiusMm: number, alongMm: number, acrossMm: number, gapMm: number): number | undefined {
  const inner = radiusMm - acrossMm / 2;
  if (inner <= 0) return undefined;
  const corner = Math.hypot(inner, alongMm / 2);
  return 2 * (Math.atan(alongMm / 2 / inner) + Math.asin(Math.min(1, gapMm / (2 * corner))));
}

/** `p` and its turn `turnDeg` carried `angleRad` about the ring's centre (counter-clockwise positive). */
export function turnedOnRing(
  ring: ThumbRing, p: RingPoint, turnDeg: number, angleRad: number,
): { x: number; y: number; rotationDeg: number } {
  const [cx, cy] = ring.centre;
  const [c, s] = [Math.cos(angleRad), Math.sin(angleRad)];
  const [dx, dy] = [p.x - cx, p.y - cy];
  return { x: cx + c * dx - s * dy, y: cy + s * dx + c * dy, rotationDeg: turnDeg + (angleRad * 180) / Math.PI };
}

/**
 * The rows of a ring hand (`ids`, the stored rows, each key's centre and turn, radians, by `pointOf`) ordered from
 * the user, the outermost first, as its table reads them; undefined for a hand whose rows are rows. The stadium rule
 * (`stepThumbRows`) rises in this order, so a ring's rows rise toward its centre.
 */
export function ringRowsFromUser(
  ids: ReadonlyArray<ReadonlyArray<string>>, pointOf: (id: string) => (RingPoint & { turnRad: number }) | undefined,
  primaryId: string,
): string[][] | undefined {
  const rows = ids.map((row) => row.flatMap((id) => {
    const p = pointOf(id);
    return p ? [{ id, x: p.x, y: p.y, turnRad: p.turnRad }] : [];
  })).filter((row) => row.length > 0);
  const primary = rows.flat().find((p) => p.id === primaryId);
  if (!primary) return undefined;
  const frame = thumbTableFrame(rows, primary, [1, 0], [0, 1], (p) => p.turnRad);
  if (!frame.ring) return undefined;
  const mean = (row: ReadonlyArray<RingPoint>) => row.reduce((s, p) => s + frame.across(p), 0) / row.length;
  return [...rows].sort((a, b) => mean(a) - mean(b)).map((row) => row.map((p) => p.id));
}
