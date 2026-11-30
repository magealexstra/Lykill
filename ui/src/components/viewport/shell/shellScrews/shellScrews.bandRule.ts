/**
 * shellScrews.bandRule.ts -- where a body's screws go, read off its wall loop. One implementation for both engines:
 * the sculpted board runs it on its walls' lip (the unedited inner floor loop its bosses stand against), the flat
 * board on its unedited wall loop. Every body is solved on its own loop.
 *
 * THE BAND is the loop's convex hull in plan. It touches only what sticks out, so a bay, a key step, a tooth or a dent
 * never meets it. The rule:
 *   1. A CORNER is a run of band points with no band edge as long as a boss's width inside it (`bossWidthMm`): a rounded
 *      corner's facets are one corner, its turn summed. Two bosses cannot stand closer than a boss's width, so this only
 *      gathers facets; a corner cut in two steps or chamfered keeps a longer edge between its ends and is two corners.
 *   2. A corner that turns more than `SCREW_CORNER_MIN_DEG` takes a screw, at its turn-weighted centre along the band,
 *      taken to the nearest point of the wall.
 *   3. AN ENCODER ON THE BAND takes one screw, from the part: at the middle, along the wall, of the stretch of wall
 *      nearest its key's box (every wall point within `SCREW_ENCODER_NEAR_MM` of the nearest distance; the longer piece
 *      where it is in two), so a mirrored board's halves land on each other's mirror. Its
 *      stretch of wall is the wall within its box's distance to that point plus a boss's radius and the boss's box side
 *      (`BOSS_BOX_MM.side`); a band corner whose screw would stand in that stretch is the encoder's, and takes no screw of
 *      its own. An encoder is on the band where its stretch holds a band point; one in a bay, off the band, takes none.
 *   4. A run of wall between two consecutive screws longer than `SCREW_LONG_RUN_MM` takes one at its centre, each half
 *      read again while it is still longer.
 *   5. The count asked (`askedCount`) adds screws past the rule's own (`ScrewRuleResult.ownCount`), each at the middle
 *      of the longest run, and moves none.
 *
 * PLACE, NEVER SLIDE: the rule runs on the loop with the TAKEN spans out (`ScrewTakenSpan`: where a part's box or a
 * cutter's hole meets the boss's box). Every place the rule gives (a corner, an encoder, a long run's or the count's
 * middle) that falls in a taken span stands at the nearest end of it, either side, so every screw lands in free wall
 * from the start and a part's seat wins a corner over the corner's screw. Two screws that land on one place are one,
 * and the count's fill re-places the one lost. Taken spans that cover the whole loop leave every place where the rule
 * put it and say so (`noFreeWall`), for the engine's collision line.
 *
 * Pure: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  BOSS_BOX_MM,
  SCREW_CORNER_MIN_DEG,
  SCREW_ENCODER_NEAR_MM,
  SCREW_LONG_RUN_MM,
  type ScrewAnchor,
  type ScrewBandCorner,
  type ScrewEncoderRead,
  type ScrewLoopPoint,
  type ScrewRuleInput,
  type ScrewRuleResult,
  type ScrewTakenSpan,
} from './shellScrews.types';
import { cleaned, WELD_MM } from './shellScrews.taken';
import { insideLoop } from '../outline2d';

const DEG = 180 / Math.PI;
/** How many halvings find where a segment leaves an encoder's reach: past the floating point of any plan length. */
const BISECT_STEPS = 60;

type Pt = ScrewLoopPoint;

/** The loop's points' convex hull, counter-clockwise, as indices into `pts`; points on a hull edge are left out. */
function hullIndices(pts: readonly Pt[]): number[] {
  const order = pts.map((_, i) => i).sort((a, b) => pts[a][0] - pts[b][0] || pts[a][1] - pts[b][1]);
  const cross = (o: number, a: number, b: number): number =>
    (pts[a][0] - pts[o][0]) * (pts[b][1] - pts[o][1]) - (pts[a][1] - pts[o][1]) * (pts[b][0] - pts[o][0]);
  const chain = (ids: readonly number[]): number[] => {
    const out: number[] = [];
    for (const i of ids) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], i) <= 1e-9) out.pop();
      out.push(i);
    }
    out.pop();
    return out;
  };
  return [...chain(order), ...chain([...order].reverse())];
}

/** The nearest point of segment `a`-`b` to `p`, as its parameter in [0, 1]. */
function nearestOnSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const ll = dx * dx + dy * dy;
  return ll === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ll));
}

const lerp = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** How far `p` stands from the box `poly`: 0 inside it. */
function distToBox(p: Pt, poly: readonly Pt[]): number {
  if (insideLoop(poly, p)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const q = lerp(a, b, nearestOnSegment(p, a, b));
    d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return d;
}

/** Where segment `a`-`b` meets segment `c`-`d`, as its parameter on `a`-`b`; `null` where they do not meet. */
function crossingOn(a: Pt, b: Pt, c: Pt, d: Pt): number | null {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
  const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/**
 * The rule's screws on a closed loop (see the header). Arc lengths are measured from the loop's first point along its
 * own order, so either winding works. `taken`: the spans no screw stands on.
 */
export function screwAnchorsOnLoop(loop: readonly Pt[], input: ScrewRuleInput, taken: readonly ScrewTakenSpan[] = []): ScrewRuleResult {
  const pts = cleaned(loop);
  const n = pts.length;
  if (n < 3) throw new Error(`screw rule: the loop has ${n} distinct points, needs 3`);
  if (!(input.bossWidthMm > 0)) throw new Error(`screw rule: the boss's width is ${input.bossWidthMm} mm, needs more than 0`);
  const cum: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = cum[n];
  const wrap = (s: number): number => ((s % L) + L) % L;
  /** Signed arc from `from` to `to` in (-L/2, L/2]. */
  const dArc = (from: number, to: number): number => {
    let d = (to - from) % L;
    if (d > L / 2) d -= L;
    if (d <= -L / 2) d += L;
    return d;
  };
  /** Forward arc from `from` to `to`, in [0, L). */
  const fwd = (from: number, to: number): number => wrap(to - from);
  const segAt = (s: number): { i: number; u: number } => {
    const w = wrap(s);
    let i = 0;
    while (i < n - 1 && cum[i + 1] < w) i++;
    const len = cum[i + 1] - cum[i];
    return { i, u: len > 0 ? (w - cum[i]) / len : 0 };
  };
  const pointAt = (s: number): Pt => {
    const { i, u } = segAt(s);
    return lerp(pts[i], pts[(i + 1) % n], u);
  };
  /** The arc of the loop's point nearest `q`. */
  const nearestArc = (q: Pt): number => {
    let best = { d: Infinity, s: 0 };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const u = nearestOnSegment(q, a, b);
      const p = lerp(a, b, u);
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < best.d) best = { d, s: cum[i] + u * (cum[i + 1] - cum[i]) };
    }
    return wrap(best.s);
  };

  // ---- the band and its corners (steps 1 and 2)
  const hull = hullIndices(pts);
  const m = hull.length;
  const band = hull.map((i) => pts[i]);
  const bandTurn = band.map((p, k) => {
    const a = band[(k - 1 + m) % m], b = band[(k + 1) % m];
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  });
  const bandArc: number[] = [0];
  for (let k = 0; k < m; k++) bandArc.push(bandArc[k] + Math.hypot(band[(k + 1) % m][0] - band[k][0], band[(k + 1) % m][1] - band[k][1]));
  const Lb = bandArc[m];
  const bandPointAt = (s: number): Pt => {
    const w = ((s % Lb) + Lb) % Lb;
    let k = 0;
    while (k < m - 1 && bandArc[k + 1] <= w) k++;
    const len = bandArc[k + 1] - bandArc[k];
    return lerp(band[k], band[(k + 1) % m], len > 0 ? (w - bandArc[k]) / len : 0);
  };
  // Edge k runs from band point k to k + 1; the points between two parting edges are one corner.
  const parting = band.map((_, k) => bandArc[k + 1] - bandArc[k] >= input.bossWidthMm);
  const runs: number[][] = [];
  const firstCut = parting.indexOf(true);
  if (firstCut < 0) runs.push(band.map((_, k) => k));
  else {
    let run: number[] = [];
    for (let j = 1; j <= m; j++) {
      const k = (firstCut + j) % m;
      run.push(k);
      if (parting[k]) { runs.push(run); run = []; }
    }
  }
  const lim = SCREW_CORNER_MIN_DEG / DEG;
  const corners = runs.map((run) => {
    const turn = run.reduce((t, k) => t + bandTurn[k], 0);
    const k0 = run[0];
    const centre = bandArc[k0] + (turn !== 0 ? run.reduce((t, k) => t + bandTurn[k] * (((bandArc[k] - bandArc[k0]) % Lb + Lb) % Lb), 0) / turn : 0);
    const arcMm = nearestArc(bandPointAt(centre));
    return { arcMm, turnRad: turn, over: turn > lim };
  });

  // ---- the encoders (step 3)
  const hullArcs = hull.map((i) => cum[i]);
  const encoders = input.encoders.map((e) => {
    // The wall's point nearest the box: on each segment, its ends, its nearest points to the box's corners and where it
    // crosses the box are the candidates (the box is convex).
    let near = { d: Infinity, s: 0 };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const us = [0, 1, ...e.box.map((v) => nearestOnSegment(v, a, b))];
      for (let j = 0; j < e.box.length; j++) {
        const t = crossingOn(a, b, e.box[j], e.box[(j + 1) % e.box.length]);
        if (t !== null) us.push(t);
      }
      for (const u of us) {
        const d = distToBox(lerp(a, b, u), e.box);
        if (d < near.d) near = { d, s: cum[i] + u * (cum[i + 1] - cum[i]) };
      }
    }
    // The nearest stretch: the wall within SCREW_ENCODER_NEAR_MM of the nearest distance. The box's distance along one
    // segment is convex, so the part of a segment inside the threshold is one interval; adjoining intervals are one piece.
    const nearLimit = near.d + SCREW_ENCODER_NEAR_MM;
    const intervals: Array<{ from: number; to: number }> = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const dAt = (u: number): number => distToBox(lerp(a, b, u), e.box);
      let lo = 0, hi = 1;
      for (let k = 0; k < BISECT_STEPS; k++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (dAt(m1) <= dAt(m2)) hi = m2; else lo = m1;
      }
      const uMin = (lo + hi) / 2;
      if (dAt(uMin) > nearLimit) continue;
      const edge = (inside0: number, outside0: number): number => {
        if (dAt(outside0) <= nearLimit) return outside0;
        let x = inside0, y = outside0;
        for (let k = 0; k < BISECT_STEPS; k++) { const mid = (x + y) / 2; if (dAt(mid) <= nearLimit) x = mid; else y = mid; }
        return x;
      };
      const len = cum[i + 1] - cum[i];
      intervals.push({ from: cum[i] + edge(uMin, 0) * len, to: cum[i] + edge(uMin, 1) * len });
    }
    const pieces: Array<{ from: number; to: number }> = [];
    for (const iv of intervals) {
      const last = pieces.at(-1);
      if (last && iv.from <= last.to + 1e-6) last.to = Math.max(last.to, iv.to);
      else pieces.push({ ...iv });
    }
    if (pieces.length > 1 && pieces[0].from <= 1e-6 && pieces[pieces.length - 1].to >= L - 1e-6) {
      const tail = pieces.pop()!;
      pieces[0] = { from: tail.from - L, to: pieces[0].to };
    }
    // The longer piece where the stretch is in two; its middle along the wall is the screw's place.
    const piece = pieces.reduce((best, p) => (p.to - p.from > best.to - best.from + 1e-9 ? p : best), pieces[0]);
    near = { d: near.d, s: wrap((piece.from + piece.to) / 2) };
    const reach = near.d + input.bossWidthMm / 2 + BOSS_BOX_MM.side;
    const within = (s: number): boolean => distToBox(pointAt(s), e.box) <= reach;
    /** How far the stretch runs from the nearest point in direction `dir` (+1 forward, -1 back), mm: whole segments while
     * their far end is within reach (the box's distance along a segment is convex, so the segment between is too), then
     * the one crossing on the segment that leaves it. */
    const extent = (dir: 1 | -1): number => {
      const s0 = wrap(near.s);
      // The loop's vertices by their distance from the nearest point that way, out to half the loop.
      const marks = cum.slice(0, n).map((c) => (dir > 0 ? fwd(s0, c) : fwd(c, s0))).filter((d) => d > 1e-9 && d < L / 2).sort((a, b) => a - b);
      let at = 0;
      for (const next of [...marks, L / 2]) {
        if (!within(s0 + dir * next)) {
          let lo = at, hi = next;
          for (let b = 0; b < BISECT_STEPS; b++) { const mid = (lo + hi) / 2; if (within(s0 + dir * mid)) lo = mid; else hi = mid; }
          return lo;
        }
        at = next;
      }
      return L / 2;
    };
    const back = extent(-1), ahead = extent(1);
    const from = wrap(near.s - back), len = back + ahead;
    const inStretch = (s: number): boolean => fwd(from, s) <= len + 1e-9;
    return { name: e.name, arcMm: wrap(near.s), wallGapMm: near.d, onBand: hullArcs.some(inStretch), inStretch };
  });
  const ownerOf = (arcMm: number) => encoders.find((e) => e.onBand && e.inStretch(arcMm)) ?? null;

  // ---- the taken spans, merged, each from its start forward by its length
  const spans: Array<{ from: number; len: number }> = [];
  for (const t of taken.map((sp) => ({ from: wrap(sp.fromMm), len: sp.toMm - sp.fromMm >= L - 1e-9 ? L : fwd(sp.fromMm, sp.toMm) })).sort((a, b) => a.from - b.from)) {
    const last = spans.at(-1);
    if (last && t.from <= last.from + last.len + 1e-9) last.len = Math.min(L, Math.max(last.len, t.from + t.len - last.from));
    else spans.push({ ...t });
  }
  // A last span that runs past the loop's start into the first is one span with it.
  if (spans.length > 1) {
    const last = spans[spans.length - 1], head = spans[0];
    const lastEnd = last.from + last.len - L;
    if (lastEnd >= head.from - 1e-9) {
      spans[0] = { from: last.from, len: Math.min(L, L - last.from + Math.max(head.from + head.len, lastEnd)) };
      spans.pop();
    }
  }
  const noFreeWall = spans.some((sp) => sp.len >= L - 1e-9);
  /** The place the rule gives at `s`, or the nearest end of the taken span it falls in (the back end on a tie). */
  const freeArc = (s: number): { arcMm: number; freedMm: number } => {
    if (!noFreeWall) {
      for (const sp of spans) {
        const into = fwd(sp.from, s);
        if (into > 1e-9 && into < sp.len - 1e-9) {
          return into <= sp.len - into ? { arcMm: sp.from, freedMm: into } : { arcMm: wrap(sp.from + sp.len), freedMm: sp.len - into };
        }
      }
    }
    return { arcMm: wrap(s), freedMm: 0 };
  };
  /** The screw for the rule's place `ruleArcMm` (freed off a taken span), `what` naming it in its label. */
  const anchorAt = (ruleArcMm: number, reason: ScrewAnchor['reason'], what: string): ScrewAnchor => {
    const { arcMm, freedMm } = freeArc(ruleArcMm);
    const [x, y] = pointAt(arcMm);
    const label = `${what} at arc ${wrap(ruleArcMm).toFixed(1)} mm`
      + (freedMm > 0 ? `, placed ${freedMm.toFixed(1)} mm along the wall at arc ${arcMm.toFixed(1)}, clear of a box` : '');
    return { arcMm, x, y, reason, label };
  };
  /** `list` with no two screws on one place (the first kept). */
  const oneEach = (list: ScrewAnchor[]): ScrewAnchor[] => list.filter((a, i) => list.findIndex((b) => Math.abs(dArc(a.arcMm, b.arcMm)) <= WELD_MM) === i);

  const bandCorners: ScrewBandCorner[] = corners.map((c) => {
    const [x, y] = pointAt(c.arcMm);
    return { x, y, turnDeg: c.turnRad * DEG, fate: !c.over ? 'under' : ownerOf(c.arcMm) ? 'encoder' : 'screw' };
  });
  const placed: ScrewAnchor[] = [
    ...corners.flatMap((c, i) => (bandCorners[i].fate === 'screw' ? [anchorAt(c.arcMm, 'corner', `corner ${bandCorners[i].turnDeg.toFixed(0)} deg`)] : [])),
    ...encoders.filter((e) => e.onBand).map((e) => {
      const joined = corners.filter((c, i) => bandCorners[i].fate === 'encoder' && ownerOf(c.arcMm) === e).map((c) => `${(c.turnRad * DEG).toFixed(0)} deg`);
      return anchorAt(e.arcMm, 'encoder', `encoder ${e.name}${joined.length ? ` (its band corner ${joined.join(', ')} with it)` : ''}`);
    }),
  ];
  const anchors = oneEach(placed.sort((a, b) => a.arcMm - b.arcMm));

  // ---- step 4: a run longer than the long run takes a screw at its centre, recursively
  const fills: ScrewAnchor[] = [];
  const split = (from: number, run: number): void => {
    if (run <= SCREW_LONG_RUN_MM) return;
    const mid = from + run / 2;
    fills.push(anchorAt(wrap(mid), 'long-run', 'long-run centre'));
    split(from, run / 2);
    split(mid, run / 2);
  };
  if (anchors.length === 0) {
    // no corner at all: the whole loop is one run from its first point, closed on itself
    fills.push(anchorAt(0, 'long-run', 'long-run centre'));
    split(0, L);
  } else {
    anchors.forEach((a, i) => {
      const b = anchors[(i + 1) % anchors.length];
      split(a.arcMm, anchors.length === 1 ? L : fwd(a.arcMm, b.arcMm));
    });
  }
  // ---- step 5: the count asked, past the rule's own: the longest run takes a screw at its middle, repeated; a run whose
  // middle frees onto a screw already standing gives way to the next longest, and with none left the count stays short.
  const all = oneEach([...anchors, ...fills].sort((a, b) => a.arcMm - b.arcMm));
  const ownCount = all.length;
  while (all.length < input.askedCount) {
    const runsNow = all.length === 0
      ? [{ at: 0, run: L }]
      : all.map((a, i) => ({ at: a.arcMm, run: all.length === 1 ? L : fwd(a.arcMm, all[(i + 1) % all.length].arcMm) })).sort((p, q) => q.run - p.run);
    const next = runsNow
      .map(({ at, run }) => anchorAt(wrap(at + run / 2), 'asked', 'asked-count middle'))
      .find((c) => all.every((a) => Math.abs(dArc(a.arcMm, c.arcMm)) > WELD_MM));
    if (!next) break;
    all.push(next);
    all.sort((a, b) => a.arcMm - b.arcMm);
  }
  const encoderReads: ScrewEncoderRead[] = encoders.map((e) => ({ name: e.name, onBand: e.onBand, wallGapMm: e.wallGapMm }));
  return { anchors: all, perimeterMm: L, noFreeWall, ownCount, corners: bandCorners, encoders: encoderReads };
}
