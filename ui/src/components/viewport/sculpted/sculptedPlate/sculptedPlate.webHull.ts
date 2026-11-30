/**
 * sculptedPlate.webHull.ts -- the web hulls: one convex hull per kept plan triangle, from the top face to the bottom
 * face of the bodies it joins.
 *
 * THE WEB'S BOTTOMS ARE THE SOCKETS' BOTTOM CORNERS: each hull's corners are its triangle's three tops and, under each,
 * the bottom corner of that top's socket as leaned (`plan.bot`), the bodies' own vertices in float32. The web runs from
 * the top face of what it joins to its bottom face, the lean's own model of the web; the plate's bottom loop is the
 * sockets' bottom corners and a boundary hull's outer face is the ruled quad between its two tops and the two bottom
 * corners under them, continuous with the sockets' sides. Each hull also takes a grip point inside every body it
 * touches, held inside the plate's sides at an outline corner and its own outer side (`heldGrip`), so it overlaps
 * them by volume and shares no face or edge with a box alone; where no slide holds a grip inside, the hull meets that
 * body along its corner's edge. At a reflex outline corner no grip is taken whose hull would reach round the corner's
 * outside in plan (`wrapsReflexCorner`), and a hull further round the corner's fan, along neither side, is held by no
 * corner side: it takes its grip as it stands and gives the body the overlap the hull along the side cannot. No hull stands over a socket's top inside its footprint or in its cap's sweep, so no
 * hull is cut: the plan holds no triangle whose corners would (`sculptedPlate.thumb.ts`), and a hull takes no grip
 * that would (`clearTops`). Where a socket's neighbour stands higher than its top just past its edge, the grip under that
 * edge would bring the hull's upper face over the top: the grip is held under the top, slid out toward the face the
 * hull meets the socket on (`heldUnderTop`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CTri, Plan, PlateSocket } from './sculptedPlate.types';
import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import { dot, edgeKey, sub, v3 } from './sculptedPlate.soup';
import { OVER_TOP_TOL_MM, SIDE_TOL_MM, gripOf, outsideOf, overFloor, sidePlanes, standsOverSocket, type SidePlane } from './sculptedPlate.thumb';

/** Where a plan point is: its socket and its place in that socket's frame (its participant's `where`, resolved), one
 * per plan point in the plan's order, so `buildWebHulls` can slide its grip (`heldGrip`). */
interface GripHome {
  sock: PlateSocket;
  local: Vec3;
}

/** The grips' inputs for `buildWebHulls`: each plan point's home (its socket carries its own box) and `webGripMm`. */
export interface WebGrips {
  homes: GripHome[];
  gripMm: number;
}

/** One convex hull per kept plan triangle: its three tops and the three sockets' bottom corners under them, which are
 * the bodies' own vertices, so each hull meets its bodies and its neighbour hulls face to face; and a grip inside each
 * body, held inside the plate's sides (`heldGrip`) and under its socket's top (`heldUnderTop`), each grip slid or not
 * taken named on `log`. No grip is taken that would stand the hull over a socket's top (`clearTops`); the grips are
 * read in turn, each with the grips taken before it. Caller owns every returned handle. */
export function buildWebHulls(mf: ManifoldToplevel, plan: Plan, grips: WebGrips): { hulls: Manifold[]; log: string[] } {
  const n = plan.loop.length;
  const ring: Ring = {
    onLoop: new Set(plan.loop.map((p, k) => edgeKey(p, plan.loop[(k + 1) % n]))),
    prev: new Map(plan.loop.map((p, k) => [p, plan.loop[(k + n - 1) % n]])),
    next: new Map(plan.loop.map((p, k) => [p, plan.loop[(k + 1) % n]])),
  };
  const log: string[] = [];
  return { hulls: plan.webTris.map(buildHull), log };

  function buildHull(t: CTri): Manifold {
    const tops = clearTops(plan, t, grips);
    const extra: Vec3[] = [];
    for (const v of t) {
      const held = heldGrip(plan, t, v, ring, grips, log);
      if (!held) continue;
      const { sock, local } = grips.homes[v];
      const name = `web grip ${sock.keyId} (${local[0].toFixed(0)}, ${local[1].toFixed(0)}) in triangle ${t.join(',')}`;
      const under = tops.clear.includes(sock) ? heldUnderTop(held, v, t, [...tops.corners, ...extra], grips) : { q: held, mm: 0, axis: '' };
      if (!under || heldPlanes(plan, t, v, ring).some((f) => f.inward !== 0 && outsideOf(f, under.q) > SIDE_TOL_MM) || tops.over([...extra, under.q])) {
        log.push(`${name}: no place under its socket's top leaves the hull clear of the tops; not taken`);
        continue;
      }
      if (under.mm > 0) log.push(`${name}: held under its socket's top, slid ${under.mm.toFixed(2)} mm out along local ${under.axis}`);
      extra.push(under.q);
    }
    return mf.Manifold.hull([...tops.corners, ...extra]);
  }
}

/**
 * Web triangle `t`'s corners (its tops and bottoms), the sockets it joins whose tops the corners alone stand clear of
 * (`clear`), and whether the hull of the corners with `extra` points stands over one of those tops (`over`,
 * `standsOverSocket`). A grip for which `over` holds is not taken. Where the corners themselves stand over a top (an
 * inner triangle the plan's peel does not reach, under a body that overhangs its neighbour), a grip changes nothing
 * there and is read against the other tops only.
 */
function clearTops(plan: Plan, t: CTri, grips: WebGrips): { corners: Vec3[]; clear: PlateSocket[]; over: (extra: Vec3[]) => boolean } {
  const corners = [...t.map((i) => plan.top[i]), ...t.map((i) => plan.bot[i])];
  const clear = [...new Set(t.map((v) => grips.homes[v].sock))].filter((s) => !standsOverSocket(corners, s));
  return { corners, clear, over: (extra) => clear.some((s) => standsOverSocket([...corners, ...extra], s)) };
}

/**
 * Grip `g` of web triangle `t`'s vertex `v`, held under its socket's top. Where the hull's other points `pts` stand over
 * that top just past the face the triangle meets the socket on (a neighbour standing higher), the grip, `webGripMm` in
 * from that face and half the depth down, brings the hull's upper face across the top inside the edge. In the
 * socket's frame, a face whose top edge holds the triangle's corners on the socket and whose line holds the hull's
 * outline over the top (`overFloor`) on its outside keeps that outline outside it while the grip stands in from the
 * face no further than each point over the top reaches past the line, scaled by the grip's depth over the point's
 * height. The grip slides out toward the face to `GRIP_FACE_CLEAR_MM` inside that reach, along the face needing the
 * shorter slide; a grip that leaves the hull clear of the top stays. Null where no face holds the outline or leaves the
 * grip room inside the body.
 */
function heldUnderTop(g: Vec3, v: number, t: CTri, pts: Vec3[], grips: WebGrips): { q: Vec3; mm: number; axis: string } | null {
  const { sock } = grips.homes[v];
  if (!standsOverSocket([...pts, g], sock)) return { q: g, mm: 0, axis: '' };
  const inv = new THREE.Matrix4().copy(sock.worldMatrix).invert();
  const local = (p: Vec3): Vec3 => v3(new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(inv));
  const { above, plan } = overFloor(pts.map(local), 0);
  const gl = local(g);
  const half = [sock.tpl.halfX, sock.tpl.halfY];
  const on = t.filter((w) => grips.homes[w].sock === sock).map((w) => grips.homes[w].local);
  let best: { k: 0 | 1; at: number; slide: number } | null = null;
  for (const k of [0, 1] as const) for (const s of [-1, 1]) {
    if (!on.every((p) => Math.abs(s * p[k] - half[k]) <= OVER_TOP_TOL_MM)) continue;
    if (plan.some((p) => s * p[k] < half[k] - OVER_TOP_TOL_MM)) continue;
    const reach = Math.min(...above.map((q) => ((s * q[k] - half[k]) * -gl[2]) / q[2])) - GRIP_FACE_CLEAR_MM;
    const inset = half[k] - s * gl[k];
    const to = Math.min(inset, reach);
    if (to <= 0 || (best && inset - to >= best.slide)) continue;
    best = { k, at: s * (half[k] - to), slide: inset - to };
  }
  if (!best) return null;
  const q: Vec3 = [gl[0], gl[1], gl[2]];
  q[best.k] = best.at;
  return { q: v3(new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(sock.worldMatrix)), mm: best.slide, axis: best.k === 0 ? 'x' : 'y' };
}

/** The plan's boundary walk (CCW): its edges (`edgeKey`), and each outline corner's neighbours along it. */
interface Ring {
  onLoop: Set<string>;
  prev: Map<number, number>;
  next: Map<number, number>;
}

/**
 * The sides web triangle `t`'s grip at vertex `v` is held inside (`sidePlanes`, each the convex split of its
 * quad, inside read from the plan): at an outline corner, each outline side at the corner that `t`'s other corners
 * stand inside in plan (both sides at a convex corner, the side the hull lies along at a reflex one), so no hull
 * meeting the corner wraps round its outside; and `t`'s own outer side opposite `v`, so the hull bulges past no side
 * it shows.
 *
 * At a reflex corner a hull along neither side (further round the corner's fan) is held by neither: the plate's
 * inside there is the two sides' insides together, and the body the grip stands in lies inside one of them. Held by
 * the far side, whose line can run along the body's own inner face, every grip in the body stands outside it, the
 * grip is slid deep along that face or not taken, and with none taken the hull meets the body's inner neighbour face
 * to face and the union leaves a sheet there that pinches the walls' opening. Such a hull is kept off the corner's
 * outside by `wrapsReflexCorner` instead.
 */
function heldPlanes(plan: Plan, t: CTri, v: number, ring: Ring): SidePlane[] {
  const planes: SidePlane[] = [];
  const others = t.filter((u) => u !== v);
  const p = plan.pts;
  const left = (a: number, b: number, q: number) => (p[b][0] - p[a][0]) * (p[q][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[q][0] - p[a][0]);
  const prev = ring.prev.get(v), next = ring.next.get(v);
  if (prev !== undefined && next !== undefined) {
    const reflex = reflexCorner(plan, v, ring);
    for (const [a, b] of [[prev, v], [v, next]]) {
      const off = others.filter((u) => u !== a && u !== b);
      if (!off.length || off.some((u) => left(a, b, u) < 0)) continue;
      // both other corners off this side: the hull does not lie along it
      if (reflex && off.length === 2) continue;
      planes.push(...sidePlanes(plan.top, plan.bot, a, b, off.reduce((m, u) => (left(a, b, u) > left(a, b, m) ? u : m))));
    }
  }
  if (ring.onLoop.has(edgeKey(others[0], others[1]))) planes.push(...sidePlanes(plan.top, plan.bot, others[0], others[1], v));
  return planes;
}

/** Whether plan point `v` is a reflex corner of the plan's boundary walk: the walk (counter-clockwise) turns clockwise
 * there, read in plan. False off the walk. */
function reflexCorner(plan: Plan, v: number, ring: Ring): boolean {
  const a = ring.prev.get(v), b = ring.next.get(v);
  if (a === undefined || b === undefined) return false;
  const p = plan.pts;
  return (p[v][0] - p[a][0]) * (p[b][1] - p[a][1]) - (p[v][1] - p[a][1]) * (p[b][0] - p[a][0]) < 0;
}

/**
 * Whether grip `g` of web triangle `t`'s vertex `v` would wrap the hull round a reflex corner's outside, read in plan
 * about `v`'s top: the hull reaches round `v` over the arc its two other tops and `g` span the short way (the full turn
 * less the widest gap between their directions), and it wraps where that arc holds the corner's outside (the turn from
 * the side before `v` to the side after it, counter-clockwise; its middle direction is read). `g` is the grip's place
 * on its socket's top face, the way into the body from the corner: a tilted socket's grip at half its depth can stand
 * past its top's outline in plan. False off a reflex corner.
 *
 * The arc decides, not a slide inside a far side. Where a corner side runs near the line of the body's
 * inner face, every grip in the body stands outside that side, and the slide along the inner face that turns it back
 * grows without bound as the two lines meet: the grip lands deep in the body, and the hull from its triangle down to
 * it stands over the join beside the body and over its neighbour's top, which the test of the hull's own sockets does
 * not read; past the slide's length limit the hull takes no grip. A hair's move then switches between the slab and no
 * grip. Read on the arc, the answer changes only where the hull's reach round `v` is a straight angle (the grip on the
 * line from a far corner through `v`): there the grip would put nothing past the outside, so taking it or not moves
 * no outer face.
 */
function wrapsReflexCorner(plan: Plan, t: CTri, v: number, ring: Ring, g: Vec3): boolean {
  if (!reflexCorner(plan, v, ring)) return false;
  const T = plan.top;
  const turn = (q: readonly number[]) => Math.atan2(q[1] - T[v][1], q[0] - T[v][0]);
  const TAU = 2 * Math.PI;
  const norm = (a: number) => ((a % TAU) + TAU) % TAU;
  // the corner's outside, counter-clockwise from the side before to the side after; its middle direction
  const from = turn(T[ring.prev.get(v)!]);
  const outsideMid = from + norm(turn(T[ring.next.get(v)!]) - from) / 2;
  // the hull's reach round the corner in plan: the three directions less the widest gap between them
  const dirs = [...t.filter((u) => u !== v).map((u) => turn(T[u])), turn(g)].map(norm).sort((a, b) => a - b);
  const gaps = dirs.map((a, k) => ({ start: a, width: k + 1 < dirs.length ? dirs[k + 1] - a : dirs[0] + TAU - a }));
  const widest = gaps.reduce((m, x) => (x.width > m.width ? x : m));
  return norm(outsideMid - widest.start) >= widest.width;
}

/** How far inside the hull's own face a slid grip comes to rest, mm. */
const GRIP_FACE_CLEAR_MM = 0.01;

/**
 * The grip of web triangle `t`'s vertex `v`, held inside the sides `heldPlanes` names. A grip at a socket's box corner
 * that stands outside them slides along a box face it sits on (`webGripMm` from that face the whole way) until it is
 * `GRIP_FACE_CLEAR_MM` inside, the shorter of the two slides, never past `webGripMm` from the opposite face. A grip
 * already inside does not move; where no slide within the margin brings it inside the hull takes no grip there and
 * meets the body along the corner's edge (null). Each slide and each grip not taken is named on `log`.
 *
 * Where a web side meets a socket's corner at more than 45 deg to the box face it leaves (a sharp perimeter
 * corner), the grip pulled in from both faces stands outside the side; and where the outline turns past 180 deg at a
 * corner, a hull further round the fan spans the short way across the corner's outside to it. A hull taking such a grip
 * bulges past the side's quad, the walls' band leaves a sliver of its face on the opening and the opening pinches or
 * leaves an island at the corner.
 *
 * At a reflex corner a grip whose hull would reach round the corner's outside is not taken, before any slide
 * (`wrapsReflexCorner`): the hull meets the body along the corner's edge, and a hull further round the fan holds the
 * body's overlap (`heldPlanes`).
 */
function heldGrip(plan: Plan, t: CTri, v: number, ring: Ring, grips: WebGrips, log: string[]): Vec3 | null {
  const p = plan.grip[v];
  const { sock, local } = grips.homes[v];
  const name = `${sock.keyId} (${local[0].toFixed(0)}, ${local[1].toFixed(0)})`;
  if (wrapsReflexCorner(plan, t, v, ring, gripOf(sock, local, grips.gripMm, [0, 0], 0))) {
    log.push(`web grip ${name} in triangle ${t.join(',')}: the hull would wrap round the reflex corner's outside; not taken`);
    return null;
  }
  const planes = heldPlanes(plan, t, v, ring);
  const outside = (q: Vec3) => Math.max(...planes.map((f) => outsideOf(f, q)));
  if (!planes.length || outside(p) <= SIDE_TOL_MM) return p;
  const { gripMm } = grips;
  const tpl = sock.tpl;
  const at = (q: number, k: 0 | 1) => Math.abs(Math.abs(q) - (k === 0 ? tpl.halfX : tpl.halfY)) <= 1e-3;
  let best: { q: Vec3; mm: number; axis: string } | null = null;
  if (at(local[0], 0) && at(local[1], 1)) {
    for (const k of [0, 1] as const) {
      const reach = 2 * ((k === 0 ? tpl.halfX : tpl.halfY) - gripMm);
      const slide = (mm: number) => gripOf(sock, local, gripMm, k === 0 ? [mm, 0] : [0, mm]);
      const g0 = slide(0), dir = sub(slide(1), g0);
      // each plane's outside distance is linear in the slide: the slide that brings every plane inside
      let mm = 0;
      for (const f of planes) {
        const o0 = outsideOf(f, g0), rate = -f.inward * dot(f.nn, dir);
        if (o0 <= -GRIP_FACE_CLEAR_MM) continue;
        mm = rate < 0 ? Math.max(mm, (o0 + GRIP_FACE_CLEAR_MM) / -rate) : Infinity;
      }
      if (mm > reach) continue;
      const q = slide(mm);
      if (outside(q) <= 0 && (!best || mm < best.mm)) best = { q, mm, axis: k === 0 ? 'x' : 'y' };
    }
  }
  if (!best) {
    log.push(`web grip ${name} in triangle ${t.join(',')}: ${outside(p).toFixed(3)} mm outside the plate's side, no slide within the ${gripMm} mm margins brings it inside; not taken`);
    return null;
  }
  log.push(`web grip ${name} in triangle ${t.join(',')}: ${outside(p).toFixed(3)} mm outside the plate's side, slid ${best.mm.toFixed(2)} mm along local ${best.axis}`);
  return best.q;
}
