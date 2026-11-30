/**
 * sculptedWalls.profile.ts -- the wall's column profile: a true ROUND at the
 * crest, then a straight GLIDE to the floor end. Built in the column's own vertical plane, in (x, z): x along the
 * column's plan line, z up.
 *
 * The outer skin (`outerProfile`): from the plate's edge E, leaving along the plate top (`leave`, unit), a round of
 * radius R tangent to that direction and turning down (its centre R off the edge, square to the leave, on the
 * outside), to the point where the tangent from the floor end P1 touches it, then the straight glide to P1. The end is
 * given (the footer line placed it, `sculptedWalls.footer.ts`), so the glide's angle is whatever joins the round to it;
 * the glide angle the ends were placed by (`stationReach`) is what it comes out as on a straight run. A wall too short
 * for the round takes the largest round whose circle does not hold the end (`fitRadius`), the end then on the round;
 * an end the leave already points past (a socket facing the floor whose end the footer line put far out) gets no
 * round, the column running straight to it; and the glide never rises: a round whose tangent point from the end would
 * sit below the end shrinks until it is level with it.
 *
 * The inner skin as drawn (`innerProfile`) is the outer's offset by the wall's thickness t in the same plane: the
 * concentric round of R - t and the parallel glide to its own end; it is then held under the finished outer surface
 * in 3D (`sculptedWalls.skins.ts` `holdUnderOuter`). It starts at the plumb end face's bottom B (the plate's
 * underside, `plumbUnder`), which lies inside the offset circle on a plate deeper than the wall is thick: the end face
 * continues plumb up from B to the offset round, which passes over the underside there; outside the circle (a thin
 * plate, a short wall) B joins the round by the tangent it arrives on.
 *
 * Sampling (`samplePieces`): n points at equal arc length over the pieces, the last the end exactly.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2 } from 'manifold-3d';

/** A piece of a profile: a straight line, or an arc about `c` from heading angle `a0` to `a1` (radians, the angle of
 * the point about the centre; the arc runs from `a0` toward `a1`). */
type Piece = { kind: 'line'; a: Vec2; b: Vec2 } | { kind: 'arc'; c: Vec2; r: number; a0: number; a1: number };

export interface Profile { pieces: Piece[]; lengthMm: number }

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const len = (v: Vec2): number => Math.hypot(v[0], v[1]);
const ang = (v: Vec2): number => Math.atan2(v[1], v[0]);
const at = (c: Vec2, r: number, a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

/** The arc from `a0` clockwise to `a1` as a signed sweep (negative, at most a full turn). */
const clockwise = (a0: number, a1: number): number => {
  let d = a1 - a0;
  while (d > 0) d -= 2 * Math.PI;
  while (d <= -2 * Math.PI) d += 2 * Math.PI;
  return d;
};

/** The largest radius, at most `R`, of a round tangent to `leave` at `E` whose circle does not hold `P1`. */
function fitRadius(E: Vec2, leave: Vec2, P1: Vec2, R: number): number {
  const nd: Vec2 = [leave[1], -leave[0]];
  const w = sub(P1, E);
  const wn = w[0] * nd[0] + w[1] * nd[1];
  return wn > 1e-9 ? Math.min(R, (w[0] * w[0] + w[1] * w[1]) / (2 * wn)) : R;
}

/** The point where the tangent from `P` touches the circle (`c`, `r`) so that the circle is left clockwise toward
 * `P`; `P` on or inside the circle gives its nearest point of the circle. */
function tangentPoint(c: Vec2, r: number, P: Vec2): Vec2 {
  const d = sub(P, c), dl = len(d);
  if (!(dl > r + 1e-9)) return dl > 1e-12 ? at(c, r, ang(d)) : at(c, r, 0);
  const alpha = Math.acos(r / dl), base = ang(d);
  // Clockwise travel about c leaves the circle at T heading (T - c) turned -90 degrees; it must point toward P.
  for (const s of [1, -1]) {
    const T = at(c, r, base + s * alpha);
    const tx = T[1] - c[1], ty = -(T[0] - c[0]);
    if ((P[0] - T[0]) * tx + (P[1] - T[1]) * ty > 0) return T;
  }
  return at(c, r, base + alpha);
}

function arcLength(p: Piece): number {
  return p.kind === 'line' ? len(sub(p.b, p.a)) : Math.abs(p.a1 - p.a0) * p.r;
}

function finish(pieces: Piece[]): Profile {
  const kept = pieces.filter((p) => arcLength(p) > 1e-9);
  return { pieces: kept, lengthMm: kept.reduce((s, p) => s + arcLength(p), 0) };
}

/** The outer profile (see the header): the round's centre and radius are returned for the inner skin. */
export function outerProfile(E: Vec2, leave: Vec2, P1: Vec2, R: number): { profile: Profile; c: Vec2; r: number } {
  const centre = (rad: number): Vec2 => [E[0] + leave[1] * rad, E[1] - leave[0] * rad];
  let r = Math.max(0, fitRadius(E, leave, P1, R));
  // The glide never rises: a round whose tangent point from the end sits below the end (a socket facing the floor,
  // the round's centre under the floor) shrinks to the largest round whose tangent point is level with the end or above.
  if (r > 1e-9 && tangentPoint(centre(r), r, P1)[1] < P1[1] - 1e-9) {
    let lo = 0, hi = r;
    for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; if (tangentPoint(centre(m), m, P1)[1] < P1[1] - 1e-9) hi = m; else lo = m; }
    r = lo;
  }
  const c = centre(r);
  if (!(r > 1e-9)) return { profile: finish([{ kind: 'line', a: E, b: P1 }]), c, r: 0 };
  const T = tangentPoint(c, r, P1);
  const a0 = ang(sub(E, c));
  const sweep = clockwise(a0, ang(sub(T, c)));
  // An end the leave already points past (a socket facing the floor whose end the footer line put far out) would
  // need the round to turn up first: no round, the column runs straight to its end.
  if (sweep <= -Math.PI) return { profile: finish([{ kind: 'line', a: E, b: P1 }]), c, r: 0 };
  return { profile: finish([{ kind: 'arc', c, r, a0, a1: a0 + sweep }, { kind: 'line', a: T, b: P1 }]), c, r };
}

/** The point where the line from `P` reaches the circle (`c`, `r`) tangentially so that travel continues clockwise
 * round it; `P` on or inside the circle gives its nearest point of the circle. */
function arrivalPoint(c: Vec2, r: number, P: Vec2): Vec2 {
  const d = sub(P, c), dl = len(d);
  if (!(dl > r + 1e-9)) return dl > 1e-12 ? at(c, r, ang(d)) : at(c, r, 0);
  const alpha = Math.acos(r / dl), base = ang(d);
  for (const s of [1, -1]) {
    const T = at(c, r, base + s * alpha);
    const tx = T[1] - c[1], ty = -(T[0] - c[0]);
    if ((T[0] - P[0]) * tx + (T[1] - P[1]) * ty > 0) return T;
  }
  return at(c, r, base - alpha);
}

/** The inner profile (see the header): from the end face's bottom `B` (the foot, with no rim) to the inner end `P1`,
 * the offset round about `c` of radius `r` (the outer's less the thickness, held so it does not hold `P1`). Inside the
 * circle, the round shrinks to pass through `B`, which leaves on it at once; outside, `B` joins the round by the tangent
 * it arrives on. A join that would sweep more than a half turn, or whose tangent point lies behind the start, is no
 * round: `B` runs straight to `P1`, never behind its foot. */
export function innerProfile(B: Vec2, c: Vec2, r: number, P1: Vec2): Profile {
  let rr = Math.max(0, Math.min(r, len(sub(P1, c))));
  if (!(rr > 1e-9)) return finish([{ kind: 'line', a: B, b: P1 }]);
  // The glide never rises (as the outer's): the inner round shrinks about the same centre until its tangent point from
  // the end is level with the end or above.
  if (tangentPoint(c, rr, P1)[1] < P1[1] - 1e-9) {
    let lo = 0, hi = rr;
    for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; if (m > 1e-9 && tangentPoint(c, m, P1)[1] < P1[1] - 1e-9) hi = m; else lo = m; }
    rr = lo;
    if (!(rr > 1e-9)) return finish([{ kind: 'line', a: B, b: P1 }]);
  }
  const db = sub(B, c), dbl = len(db);
  let S: Vec2;
  if (dbl < rr - 1e-9) {
    // Inside the round (a rim thicker than the wall, or no rim and the plate's bottom vertex): the round shrinks to
    // pass through B and the skin leaves B on it at once, the wall only thicker there. No join segment: at a fan every
    // column leaves the one shared point in its own direction and nothing is degenerate.
    rr = dbl;
    S = B;
    if (!(rr > 1e-9)) return finish([{ kind: 'line', a: B, b: P1 }]);
  } else S = arrivalPoint(c, rr, B);
  const T = tangentPoint(c, rr, P1);
  const a0 = ang(sub(S, c));
  const sweep = clockwise(a0, ang(sub(T, c)));
  // A round that would sweep more than a half turn, or whose tangent point lies behind the start (a start past it on a
  // round shrunk through the start), is no round: the skin never runs behind its foot, it goes straight to its end.
  if (sweep < -Math.PI || T[0] < S[0] - 1e-9) return finish([{ kind: 'line', a: B, b: P1 }]);
  return finish([{ kind: 'line', a: B, b: S }, { kind: 'arc', c, r: rr, a0, a1: a0 + sweep }, { kind: 'line', a: T, b: P1 }]);
}

/** `n` points along the profile at equal arc length, from just past its start to its end (the last point exact). */
export function samplePieces(p: Profile, n: number): Vec2[] {
  const out: Vec2[] = [];
  const last = p.pieces[p.pieces.length - 1];
  const endPt: Vec2 = last.kind === 'line' ? last.b : at(last.c, last.r, last.a1);
  for (let k = 1; k <= n; k++) {
    if (k === n) { out.push(endPt); break; }
    let s = (p.lengthMm * k) / n;
    let q: Vec2 = endPt;
    for (const piece of p.pieces) {
      const l = arcLength(piece);
      if (s > l) { s -= l; continue; }
      const u = s / l;
      q = piece.kind === 'line' ? [piece.a[0] + (piece.b[0] - piece.a[0]) * u, piece.a[1] + (piece.b[1] - piece.a[1]) * u] : at(piece.c, piece.r, piece.a0 + (piece.a1 - piece.a0) * u);
      break;
    }
    out.push(q);
  }
  return out;
}
