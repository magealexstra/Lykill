/**
 * sculptedShell.wallsRead.ts -- what the walls stage reads, and how far it stands from what kept walls were built for:
 * the measure the screen's build keeps the walls part under (`sculptedEdits.rebuild.ts`).
 *
 * The walls are their OWN triangles on screen (the two skins, the floor or the lip, the flange), so this is what the
 * wall build reads to make those, each as it reads it (`sculptedWalls.build.ts`):
 *   - its parameters: the lengths may move (the thickness, the shoulder, the rim, the footer's smoothing, the floor's
 *     drop, the flange's and the lip's), the glide as the swing of the tallest wall's foot, every other one the same
 *     to the letter;
 *   - the plan's boundary walk after the notch fill (`perimeterAfterFill`): the same places, owners and fills, its
 *     points index for index;
 *   - the plate's lowest point (the floor stands under it);
 *   - the sockets' frames, which it asks only at points of the perimeter band (which socket holds a point, which is
 *     nearest it, that socket's up). A socket that moved less than the tolerance is within it; one that moved more
 *     must be shown never to answer there, before or after: no band point in its box, and another socket nearer every
 *     band point (`neverAsked`);
 *   - the plate's mesh, of which it reads the perimeter band: the faces it removes, and the hairline faces its repair
 *     takes in, have every vertex within the band's tolerance of a perimeter quad, and the opening they leave is
 *     their own edges. So a changed triangle with all three vertices that near the perimeter must be the same
 *     triangle a little off (`movedWhereRead`). Of any other face the stitch reads only whether an edge runs between
 *     two such vertices, so those edges must be the same edges. The walls also read the plane of the triangle on
 *     each opening edge (a station's up is that surface, `sculptedWalls.rimStations.ts`), so a triangle with two
 *     vertices that near the perimeter is compared too, its far vertex with it. A triangle with one such vertex or
 *     none is not compared.
 * The plate's inside goes into the walls' whole shell (`SculptedWallsResult.mesh`) untouched, which is why walls kept
 * this way are the screen's alone: their own triangles are right, their whole shell is another plate's.
 *
 * The walls read no part: the parts on them are seated and checked after the stage, on the walls it hands on.
 *
 * Pure arithmetic on plain data: no kernel call.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedPlateResult } from '../sculptedPlate';
import type { SocketBox } from '../sculptedPlate/sculptedPlate.types';
import { meshDifference, movedWhereRead, SCREEN_KEEP_MM, type TriangleInReach, type VertexInReach } from '../sculptedEdits';
import { perimeterAfterFill } from '../sculptedWalls/sculptedWalls.build';
import { BOX_ASK_MM, closestOnTri } from '../sculptedWalls/sculptedWalls.geom';
import type { SculptedWallsParams } from '../sculptedWalls/sculptedWalls.types';

/** What one build's walls stage reads. */
export interface WallsRead {
  plate: SculptedPlateResult;
  /** The sockets the walls are handed: the half's, then the plate's blanks, as the plate's boxes list them. */
  sockets: SocketCriticalPoints3D[];
  params: SculptedWallsParams;
}

/** How far past the band's own tolerances a socket's box and its nearness must stand clear of every band point for the
 * socket to be shown never asked, mm: over the band's tolerance, the screen's tolerance on the perimeter and on the
 * other sockets, and the turn a socket's small move gives the plane between it and the next. */
const NEVER_ASKED_MARGIN_MM = 1.5;

const dist3 = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A measure of a read's object, worked out once per object: the kept side of a compare is the same object frame after
 * frame of a drag, so its measures are held, never walked again. */
function heldPer<K extends object, V>(of: (key: K) => V): (key: K) => V {
  const held = new WeakMap<K, V>();
  return (key) => {
    if (held.has(key)) return held.get(key) as V;
    const value = of(key);
    held.set(key, value);
    return value;
  };
}

/** The walls' parameters as they are compared: what must be the same to the letter, the lengths that may move (each
 * as far as it moves the wall), and the glide. */
const comparedParams = heldPer(comparedParamsOf);
function comparedParamsOf(w: WallsRead['params']) {
  const { flange, lip } = w;
  return {
    fixed: JSON.stringify([
      w.relaxPasses, w.relaxLambda, w.relaxRampRows, w.facetSagMm, w.dotSpacingMm, w.curveRows, w.floorZ, w.roundSegments,
      w.bandTolMm, w.bandUpDeg, w.clusterMm, w.departureDisparity,
      flange.enabled, flange.screwSize, flange.holes, flange.holeCount, flange.holeMarginMm, lip.enabled,
      lip.jointColumn,
    ]),
    // A column's end can stand twice the shoulder's radius from its foot, so the radius counts twice.
    lengths: [
      w.thicknessMm, 2 * w.shoulderRadiusMm, w.footerSmoothingMm, w.floorRaiseMm,
      flange.heightMm, flange.widthMm, flange.thicknessMm, lip.baseplateThicknessMm,
    ],
    glideDeg: w.glideDeg,
    floorRaiseMm: w.floorRaiseMm,
    bandTolMm: w.bandTolMm,
  };
}

/** A mesh's lowest and highest z. */
const zSpan = heldPer((v: Float32Array): { low: number; high: number } => {
  let low = Infinity, high = -Infinity;
  for (let i = 2; i < v.length; i += 3) { if (v[i] < low) low = v[i]; if (v[i] > high) high = v[i]; }
  return { low, high };
});

/** The plate's boundary walk after the notch fill, as the walls read it. */
const walkOf = heldPer(perimeterAfterFill);

/** How far a socket moved, read at `armMm` from its origin: the farthest of its origin and the three points that far
 * along its axes, so a turn counts as the swing of what stands on the socket. */
export function socketMovedMm(a: SocketCriticalPoints3D, b: SocketCriticalPoints3D, armMm: number): number {
  const ea = a.worldMatrix.elements, eb = b.worldMatrix.elements;
  let moved = Math.hypot(ea[12] - eb[12], ea[13] - eb[13], ea[14] - eb[14]);
  for (let axis = 0; axis < 3; axis++) {
    const c = 4 * axis;
    moved = Math.max(moved, Math.hypot(
      ea[12] + armMm * ea[c] - eb[12] - armMm * eb[c],
      ea[13] + armMm * ea[c + 1] - eb[13] - armMm * eb[c + 1],
      ea[14] + armMm * ea[c + 2] - eb[14] - armMm * eb[c + 2],
    ));
  }
  return moved;
}

/** A perimeter quad's four corners: two tops, two bottoms. */
type Quad = [Vec3, Vec3, Vec3, Vec3];

const quadsOf = (top: Vec3[], bot: Vec3[]): Quad[] => top.map((p, i) => {
  const j = (i + 1) % top.length;
  return [p, top[j], bot[j], bot[i]];
});

/**
 * Whether the walls never ask the socket at `pose` (its box `box`) at a point of the perimeter band: every quad lies
 * wholly beyond one face of its box, and at every quad some socket of `calm` (the origins of the sockets that did not
 * move past the tolerance) is nearer all four corners by the margin, which holds over the whole quad (nearer one
 * origin than another is one side of a plane).
 */
function neverAsked(pose: SocketCriticalPoints3D, box: SocketBox, quads: Quad[], calm: Vec3[]): boolean {
  const inv = new THREE.Matrix4().copy(pose.worldMatrix).invert().elements;
  const local = (p: Vec3): Vec3 => [
    inv[0] * p[0] + inv[4] * p[1] + inv[8] * p[2] + inv[12],
    inv[1] * p[0] + inv[5] * p[1] + inv[9] * p[2] + inv[13],
    inv[2] * p[0] + inv[6] * p[1] + inv[10] * p[2] + inv[14],
  ];
  const origin: Vec3 = [pose.worldPosition.x, pose.worldPosition.y, pose.worldPosition.z];
  const grow = BOX_ASK_MM + NEVER_ASKED_MARGIN_MM;
  for (const quad of quads) {
    const l = quad.map(local);
    const beyond = l.every((q) => q[0] > box.halfX + grow) || l.every((q) => q[0] < -box.halfX - grow)
      || l.every((q) => q[1] > box.halfY + grow) || l.every((q) => q[1] < -box.halfY - grow)
      || l.every((q) => q[2] > grow) || l.every((q) => q[2] < -box.depth - grow);
    if (!beyond) return false;
    const centre: Vec3 = [0, 1, 2].map((k) => (quad[0][k] + quad[1][k] + quad[2][k] + quad[3][k]) / 4) as Vec3;
    let nearest: Vec3 | null = null, nearestMm = Infinity;
    for (const o of calm) { const d = dist3(centre, o); if (d < nearestMm) { nearestMm = d; nearest = o; } }
    if (!nearest) return false;
    const apart = dist3(origin, nearest);
    const other = nearest;
    if (!quad.every((c) => dist3(c, origin) ** 2 - dist3(c, other) ** 2 > 2 * apart * NEVER_ASKED_MARGIN_MM)) return false;
  }
  return true;
}

/** What the walls read of the plate's mesh (see the header), by the vertices within `reachMm` of a perimeter quad:
 * a triangle of three such vertices (`triangle`), and the edges between two (`vertex`). */
function bandReach(quads: Quad[], reachMm: number): { triangle: TriangleInReach; vertex: VertexInReach } {
  const CELL_MM = 10;
  const boxes = quads.map((quad) => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of quad) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - reachMm); hi[k] = Math.max(hi[k], p[k] + reachMm); }
    return { lo, hi };
  });
  const cellKey = (ix: number, iy: number): number => (ix + 32768) * 65536 + (iy + 32768);
  const cells = new Map<number, number[]>();
  boxes.forEach(({ lo, hi }, q) => {
    for (let ix = Math.floor(lo[0] / CELL_MM); ix <= Math.floor(hi[0] / CELL_MM); ix++) {
      for (let iy = Math.floor(lo[1] / CELL_MM); iy <= Math.floor(hi[1] / CELL_MM); iy++) {
        const key = cellKey(ix, iy);
        const list = cells.get(key);
        if (list) list.push(q); else cells.set(key, [q]);
      }
    }
  });
  const onBand = (p: Vec3): boolean => {
    const list = cells.get(cellKey(Math.floor(p[0] / CELL_MM), Math.floor(p[1] / CELL_MM)));
    if (!list) return false;
    for (const q of list) {
      const { lo, hi } = boxes[q];
      if (p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2]) continue;
      const [a, b, c, d] = quads[q];
      // Both diagonals, as the band reads a quad.
      for (const t of [[a, b, c], [a, c, d], [a, b, d], [b, c, d]] as const) {
        if (dist3(p, closestOnTri(p, t[0], t[1], t[2])) <= reachMm) return true;
      }
    }
    return false;
  };
  // Each vertex of a mesh is asked once.
  const asked = new Map<Float32Array, Map<number, boolean>>();
  const vertex: VertexInReach = (v, i) => {
    let of = asked.get(v);
    if (!of) { of = new Map<number, boolean>(); asked.set(v, of); }
    let near = of.get(i);
    if (near === undefined) { near = onBand([v[3 * i], v[3 * i + 1], v[3 * i + 2]]); of.set(i, near); }
    return near;
  };
  // A triangle with two vertices in reach is read too: the walls take the plane of the triangle on each opening edge,
  // so its far vertex's move counts.
  const two = (x: boolean, y: boolean, z: boolean): boolean => (x ? 1 : 0) + (y ? 1 : 0) + (z ? 1 : 0) >= 2;
  return { triangle: (v, a, b, c) => two(vertex(v, a), vertex(v, b), vertex(v, c)), vertex };
}

/**
 * How far what the walls stage reads now (`now`) stands from what kept walls were built for (`builtFor`), mm:
 * `Infinity` where something it reads is not the same thing a little off (see the header).
 */
export function wallsMovedMm(builtFor: WallsRead, now: WallsRead, say?: (why: string) => void): number {
  /** Past the tolerance, and why (the build's log names it). */
  const past = (why: string): number => { say?.(why); return Infinity; };
  let moved = 0;
  /** Takes one more measure; false once the walls are past the tolerance. */
  const within = (mm: number): boolean => { moved = Math.max(moved, mm); return moved < SCREEN_KEEP_MM; };

  // ---- the parameters
  const pa = comparedParams(builtFor.params), pn = comparedParams(now.params);
  if (pa.fixed !== pn.fixed) return past('a wall parameter that is no length changed');
  for (let i = 0; i < pn.lengths.length; i++) if (!within(Math.abs(pn.lengths[i] - pa.lengths[i]))) return past('a wall length moved past the tolerance');
  const span = zSpan(now.plate.mesh.vertProperties), spanBefore = zSpan(builtFor.plate.mesh.vertProperties);
  // The tallest wall's drop: a direction is read as the swing of that wall's foot.
  const armMm = span.high - span.low + pn.floorRaiseMm;
  if (!within(Math.abs(pn.glideDeg - pa.glideDeg) * (Math.PI / 180) * armMm)) return past('the glide swung the foot past the tolerance');
  if (!within(Math.abs(span.low - spanBefore.low))) return past('the plate\'s lowest point moved past the tolerance');

  // ---- the plate's own counts, the perimeter walk
  const A = builtFor.plate, N = now.plate;
  if (A.expectedGenus !== N.expectedGenus || JSON.stringify(A.boxes) !== JSON.stringify(N.boxes)) return past('the sockets\' boxes changed');
  const wa = walkOf(A), wn = walkOf(N);
  if (wa.pos.length !== wn.pos.length || wa.pos.some((k, i) => k !== wn.pos[i]) || wa.owner.some((k, i) => k !== wn.owner[i])) return past('the perimeter walk is another walk');
  if (wa.fillEdge.size !== wn.fillEdge.size || [...wa.fillEdge].some((e) => !wn.fillEdge.has(e))) return past('the notch fills changed');
  if (A.perimeter.length !== N.perimeter.length) return past('the perimeter walk is another walk');
  for (let i = 0; i < wn.top.length; i++) {
    if (!within(Math.max(dist3(wa.top[i], wn.top[i]), dist3(wa.bot[i], wn.bot[i])))) return past(`perimeter point ${i} moved past the tolerance`);
  }

  // ---- the sockets: within the tolerance, or never asked
  const sa = builtFor.sockets, sn = now.sockets;
  if (sa.length !== sn.length || sa.some((s, k) => s.keyId !== sn[k].keyId)) return past('the sockets are other sockets');
  const quads = quadsOf(wn.top, wn.bot);
  const far: number[] = [];
  const calm: Vec3[] = [];
  let calmMoved = 0;
  sn.forEach((s, k) => {
    const mm = socketMovedMm(sa[k], s, armMm);
    if (mm < SCREEN_KEEP_MM) { calmMoved = Math.max(calmMoved, mm); calm.push([s.worldPosition.x, s.worldPosition.y, s.worldPosition.z]); } else far.push(k);
  });
  for (const k of far) {
    if (!neverAsked(sa[k], N.boxes[k], quads, calm) || !neverAsked(sn[k], N.boxes[k], quads, calm)) return past(`${sn[k].keyId} moved past the tolerance and the walls read it`);
  }
  // A socket that moved within the tolerance counts as moved that far, asked or not.
  if (!within(calmMoved)) return past('a socket moved past the tolerance');

  // ---- the plate's mesh, where the band reads it
  if (A.mesh !== N.mesh) {
    const diff = meshDifference(A.mesh, N.mesh, A.kinds, N.kinds);
    if (!diff) return past('the plate is too large to compare');
    const band = bandReach(quads, pn.bandTolMm + SCREEN_KEEP_MM + 0.05);
    if (!within(movedWhereRead(diff, band.triangle, SCREEN_KEEP_MM, band.vertex))) return past('the plate\'s perimeter band is not the same faces a little off');
  }
  return moved;
}
