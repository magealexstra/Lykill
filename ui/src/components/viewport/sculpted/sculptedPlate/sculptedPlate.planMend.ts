/**
 * sculptedPlate.planMend.ts -- the plan mended where its boundary is not one simple loop once the peel is done: a
 * pinched vertex no flap hangs from, a hole in the web, a piece standing apart. The plan is never refused:
 * triangles of the triangulation that are off the plan are let back in where they close the fault, and only those, and
 * `buildPlan` names each mend in a line the bar shows.
 *
 * The mend lets triangles in, never takes them out: a pinch closed by taking the web at the vertex can leave the thumb
 * block standing apart from the matrix (two loops, and walls for neither); a triangle let back in only widens the web
 * where it was one vertex wide, so the plate stays one piece with one outline.
 *
 * A RUN'S OUTER SIDE HAS NO SLIVER (`runSliverMm`): a plan triangle, web or fill, whose three corners stand on one
 * outer side of one run (a matrix column, a thumb row, a lone piece) and that is under `RUN_SLIVER_MM` wide in plan is
 * no triangle of the plan. A step between two sockets' sides along a run (a jog, or a corner the lean pushes out past
 * the next socket's side) would be closed with a ribbon along that side, and the walls leave down off it and fold;
 * without it the outline runs the sockets' own sides and the step stays a jog. A thin triangle between two pieces has
 * corners on two runs and is a web. The plan peels such a triangle and the mend never lets one in (`buildPlan`); a plan
 * kept on leaned corners takes out one the lean thins, only where its boundary stays one simple loop
 * (`dropKeepingOneLoop`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import { insideLoop, signedArea } from '../../shell/outline2d';
import { edgeKey } from './sculptedPlate.soup';
import type { CTri, P2 } from './sculptedPlate.types';

/** A plan triangle along one outer side of one run narrower than this in plan is no triangle of the plan, mm. */
export const RUN_SLIVER_MM = 2;

/** How wide triangle `t` is in plan (its least altitude, read on the tops `top`) where its three corners stand on one
 * outer side of one run (`sides`: each plan point's run sides, `piece|run|axis|sign`, empty off every one; a socket's
 * corner can stand on two) and it is under `RUN_SLIVER_MM` wide; null otherwise. */
export function runSliverMm(top: Vec3[], sides: string[][], t: CTri): number | null {
  if (!sides[t[0]].some((s) => sides[t[1]].includes(s) && sides[t[2]].includes(s))) return null;
  const [a, b, c] = t.map((i) => top[i]);
  const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const longest = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
  const width = longest > 0 ? area2 / longest : 0;
  return width < RUN_SLIVER_MM ? width : null;
}

/** The boundary of a set of triangles: each edge one triangle holds, as each vertex's neighbours along it. */
function boundaryOf(tris: CTri[]): Map<number, number[]> {
  const use = new Map<string, { n: number; a: number; b: number }>();
  for (const t of tris) for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], k = edgeKey(a, b);
    const e = use.get(k);
    if (e) e.n++;
    else use.set(k, { n: 1, a, b });
  }
  const adj = new Map<number, number[]>();
  for (const { n, a, b } of use.values()) {
    if (n !== 1) continue;
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  }
  return adj;
}

/**
 * The web triangles `webTris` with each of `drop` taken out where the plan's boundary (with `holeTris`) stays one
 * simple loop without it, tried again on what is left until nothing more goes (a triangle behind another comes onto
 * the boundary once the first is out). `loop` is the boundary walked again, CCW, null when none went; `held` the ones
 * that would pinch or hole the boundary and stay.
 */
export function dropKeepingOneLoop(
  pts: P2[], webTris: CTri[], holeTris: CTri[], drop: CTri[],
): { webTris: CTri[]; loop: number[] | null; held: CTri[] } {
  let kept = webTris;
  const left = new Set(drop);
  for (let again = true; again;) {
    again = false;
    for (const t of [...left]) {
      const trial = kept.filter((u) => u !== t);
      const adj = boundaryOf([...trial, ...holeTris]);
      if ([...adj.values()].some((nb) => nb.length !== 2) || boundaryLoops(adj).length !== 1) continue;
      kept = trial;
      left.delete(t);
      again = true;
    }
  }
  if (left.size === drop.length) return { webTris, loop: null, held: drop };
  const loop = boundaryLoops(boundaryOf([...kept, ...holeTris]))[0];
  if (loopArea(pts, loop) < 0) loop.reverse();
  return { webTris: kept, loop, held: [...left] };
}

/** The triangulation's triangles by edge (one or two each) and by vertex, as indices into its list. */
export interface CdtIndex {
  byEdge: Map<string, number[]>;
  byVertex: Map<number, number[]>;
}

export function indexCdt(tris: CTri[]): CdtIndex {
  const byEdge = new Map<string, number[]>();
  const byVertex = new Map<number, number[]>();
  tris.forEach((t, ti) => {
    for (let i = 0; i < 3; i++) {
      const k = edgeKey(t[i], t[(i + 1) % 3]);
      byEdge.set(k, [...(byEdge.get(k) ?? []), ti]);
      byVertex.set(t[i], [...(byVertex.get(t[i]) ?? []), ti]);
    }
  });
  return { byEdge, byVertex };
}


/** The angle triangle `t` makes at its vertex `v`, rad. */
function angleAt(pts: P2[], t: CTri, v: number): number {
  const [a, b] = t.filter((u) => u !== v);
  const ax = pts[a][0] - pts[v][0], ay = pts[a][1] - pts[v][1], bx = pts[b][0] - pts[v][0], by = pts[b][1] - pts[v][1];
  return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
}

/**
 * The gap that closes the pinch at vertex `v`: the triangles round `v` in order, and of the runs of them off the plan
 * that stand between two runs on it and that the plan's rules let in (`fits`), the one with the narrowest angle at `v`.
 * Let in, it joins two of the plan's fans at `v` into one. `gap` is null when no such run stands round `v` (it is not
 * pinched, or no run round it fits). `cycled` when the fan round `v` does
 * not close in a ring (the walk met a triangle it had walked, or a triangle with a repeated corner, as a degenerate
 * outline makes): the fan is then read as the row of triangles walked, only runs with the plan on both sides of them
 * count, and the caller says so in the bar (the walk stops there rather than push for ever).
 */
export function pinchGap(
  pts: P2[], tris: CTri[], ix: CdtIndex, onPlan: (ti: number) => boolean, fits: (tis: number[]) => boolean, v: number,
): { gap: number[] | null; cycled: boolean } {
  const around = ix.byVertex.get(v) ?? [];
  const spokes = (ti: number): number[] => tris[ti].filter((u) => u !== v);
  const bySpoke = new Map<number, number[]>();
  for (const ti of around) for (const u of spokes(ti)) bySpoke.set(u, [...(bySpoke.get(u) ?? []), ti]);
  // a vertex on the triangulation's edge has its triangles in a row from one edge spoke to the other; else a ring
  let start = around[0];
  let entered = start === undefined ? -1 : spokes(start)[0];
  let ring = true;
  for (const ti of around) {
    const edge = spokes(ti).find((u) => bySpoke.get(u)!.length === 1);
    if (edge !== undefined) { start = ti; entered = edge; ring = false; break; }
  }
  if (start === undefined) return { gap: null, cycled: false };
  const order = [start];
  const walked = new Set(order);
  let cycled = false;
  for (let cur = start; ;) {
    const out = spokes(cur).find((u) => u !== entered);
    const next = out === undefined ? undefined : bySpoke.get(out)!.find((ti) => ti !== cur);
    if (next === start) break;
    if (next === undefined) { cycled = ring; break; } // a row ends at the edge; a ring that ends has no ring
    if (walked.has(next)) { cycled = true; break; }
    order.push(next);
    walked.add(next);
    entered = out!;
    cur = next;
  }
  if (cycled) ring = false;
  // a ring is read from a triangle on the plan, so every run off it has the plan on both sides
  if (ring) {
    const first = order.findIndex((ti) => onPlan(ti));
    if (first < 0) return { gap: null, cycled };
    order.push(...order.splice(0, first));
  }
  let best: number[] | null = null;
  let bestAngle = Infinity;
  for (let k = 0; k < order.length;) {
    if (onPlan(order[k])) { k++; continue; }
    const run: number[] = [];
    while (k < order.length && !onPlan(order[k])) run.push(order[k++]);
    const closed = k < order.length || ring; // a row's run at either end opens onto the triangulation's edge
    if (!closed || run[0] === order[0] || !fits(run)) continue;
    const angle = run.reduce((a, ti) => a + angleAt(pts, tris[ti], v), 0);
    if (angle < bestAngle) { bestAngle = angle; best = run; }
  }
  return { gap: best, cycled };
}

/**
 * The bar's lines for the pinches the mend closed, one per pair of keys: which keys, and how far apart their
 * outlines stand at the pinch (the nearest corner of another key among the triangles round the pinched vertex).
 * `keyOf` names the key a plan vertex belongs to; `cycled` the vertices whose fan did not close (`pinchGap`).
 * Run on the mend's path only, so a plan with no pinch pays nothing.
 */
export function pinchLines(
  pts: P2[], tris: CTri[], ix: CdtIndex, keyOf: (v: number) => string, pinches: Set<number>, cycled: Set<number>,
): string[] {
  const pairs = new Map<string, { a: string; b: string | null; mm: number; at: P2; cycled: boolean }>();
  for (const v of pinches) {
    const a = keyOf(v);
    let b: string | null = null;
    let mm = Infinity;
    for (const ti of ix.byVertex.get(v) ?? []) {
      for (const u of tris[ti]) {
        const ku = u === v ? a : keyOf(u);
        const d = Math.hypot(pts[u][0] - pts[v][0], pts[u][1] - pts[v][1]);
        if (ku !== a && d < mm) { mm = d; b = ku; }
      }
    }
    const id = b === null ? a : [a, b].sort().join('|');
    const had = pairs.get(id);
    if (!had || mm < had.mm) pairs.set(id, { a, b, mm, at: pts[v], cycled: cycled.has(v) || !!had?.cycled });
    else if (cycled.has(v)) had.cycled = true;
  }
  return [...pairs.values()].map((p) => {
    const where = `near (${p.at[0].toFixed(1)}, ${p.at[1].toFixed(1)})`;
    const who = p.b === null ? `the key ${p.a}'s outline pinches ${where}` : `the keys ${p.a} and ${p.b} stand ${p.mm.toFixed(2)} mm apart ${where}`;
    return `plan: ${who}: the plate's web is pinched there${p.cycled ? ' and the triangles round it do not close in a ring' : ''}; the plate is built with the gap let in`;
  });
}

/** The loops of a boundary in which every vertex has two neighbours, each as its vertices in walk order. */
export function boundaryLoops(adj: Map<number, number[]>): number[][] {
  const seen = new Set<number>();
  const loops: number[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = [start];
    seen.add(start);
    for (let prev = -1, cur = start; ;) {
      const nb = adj.get(cur)!;
      const next = nb[0] === prev ? nb[1] : nb[0];
      if (next === start || seen.has(next)) break;
      loop.push(next);
      seen.add(next);
      prev = cur;
      cur = next;
    }
    loops.push(loop);
  }
  return loops;
}

/** A loop's signed area in plan. */
export const loopArea = (pts: P2[], loop: number[]): number => signedArea(loop.map((i) => pts[i]));

/**
 * The triangles off the plan that close `loop`, a loop besides the plan's `outer` one. Inside the outer loop (a hole in
 * the web, or a piece standing in one): every triangle off the plan reached from the loop's edges, so the hole is
 * filled. Outside it (a piece standing apart): the shortest run of triangles off the plan from the loop's edges to the
 * outer loop's, a bridge. Either only where the plan's rules let it in (`fits`). Empty when neither is found.
 */
export function loopFill(
  pts: P2[], tris: CTri[], ix: CdtIndex, onPlan: (ti: number) => boolean, fits: (tis: number[]) => boolean, outer: number[], loop: number[],
): { tris: number[]; kind: 'hole' | 'bridge' } {
  const edgesOf = (l: number[]): string[] => l.map((p, k) => edgeKey(p, l[(k + 1) % l.length]));
  const offAcross = (k: string): number[] => (ix.byEdge.get(k) ?? []).filter((ti) => !onPlan(ti));
  const hole = insideLoop(outer.map((i) => pts[i]), pts[loop[0]][0], pts[loop[0]][1]);
  const outerEdges = new Set(edgesOf(outer));
  const from = new Map<number, number>();
  const front: number[] = [];
  for (const k of edgesOf(loop)) for (const ti of offAcross(k)) if (!from.has(ti)) { from.set(ti, -1); front.push(ti); }
  for (let h = 0; h < front.length; h++) {
    const ti = front[h];
    const t = tris[ti];
    const edges = [0, 1, 2].map((i) => edgeKey(t[i], t[(i + 1) % 3]));
    if (!hole && edges.some((k) => outerEdges.has(k))) {
      const path: number[] = [];
      for (let at = ti; at !== -1; at = from.get(at)!) path.push(at);
      if (fits(path)) return { tris: path, kind: 'bridge' };
    }
    for (const k of edges) for (const o of offAcross(k)) if (!from.has(o)) { from.set(o, ti); front.push(o); }
  }
  return { tris: hole && fits(front) ? front : [], kind: hole ? 'hole' : 'bridge' };
}
