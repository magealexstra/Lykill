/**
 * mountToWall.sleeve.ts -- THE SLEEVE: how a mount sits in its wall (`attach: wall`). THE BRIDGING SLEEVE: a
 * rectangular tube about the mount's face outline (its band, `mountToWall.band.ts`), along the mount's own axis, its
 * bore the outline less `SLEEVE_RULE.boreInsetMm` (the mount's body stands in the tube by that all round, which joins
 * them at export), its wall `SLEEVE_RULE.wallMm` thick out from the bore. THE CORNERS: the bore's four corners carry the
 * radius the part declares for its cut (`SeatedBand.corner`, the folder's one declaration, `bandCutCornerOf`), the
 * tube's outside the same corners offset by the wall; a declared 0 is a square bore and a square tube; a folder that
 * declares none has no sleeve built, the bar naming the figure missing. It runs from the wall's outer face, its outer
 * end trimmed flush with it, inward to `SLEEVE_RULE.pastBandMm` past the band's back with the mount at its stop: where
 * the mount's face plane crosses the wall (a curved welled wall, a level part on a leaning wall) the tube bridges from
 * the wall to the mount, so the band is held its whole depth at every point round it. It stops at the baseplate's top
 * plus `SLEEVE_RULE.overBaseplateMm` and keeps off the keys' keep-outs. Only a mount FLUSH ON ITS WALL (a seat on its
 * wall with no push, or a landing) takes the stop below. Every other mount stands at its seat (`SleeveInput.atSeat`) with
 * no stop, drawn as put: one PUSHED OUT past the wall or SET IN short of its outer face (its seat's `proudMm`), a free
 * wall seat, a PLAN SEAT. The tube's outer end reaches out to the mount's face wherever the wall's outer face stands
 * inside it, and to the wall's outer face wherever the mount's face stands inside the wall, so the cut is made for a
 * mount a fraction of a millimetre in as for one flush.
 *
 * THE BUILDER (`sleeveOf`, pure): the band, its pose and the wall's surfaces at the seat as data (`WallTris`: rays along
 * the mount's axis from inside the case enter the wall at its inner surface and leave it at its outer one). A welled
 * wall hands its walls' triangles near the seat; a flat wall's two planes are two such surfaces. Each ring of the tube,
 * the bore's and the outside's, is read at the same places round it, every `RING_STEP_MM`, and its outer end is laid
 * through the points read; its inner end is the plane past the band. It returns the tube and its bore's prism (the
 * opening) as closed meshes in the build frame, the floor it stops at and the keys' keep-outs it meets, the outer
 * outline's plan and height (the screw bosses keep off it) and THE STOP: the mount stops at the wall's nearest point
 * over the opening (the innermost point of the outer surface over the bore, read on the bore's ring and a grid inside
 * it), so it never breaks the wall's outer surface; where the wall stands further out the bore runs on from the
 * mount's face to the wall's surface, the recess, its rim the wall's curve. A bore point whose ray meets no wall, or
 * meets it from within, and an outside point whose ray meets no solid, refuse the sleeve with the reason.
 *
 * THE JOIN (`wallsWithSleeves`): every tube, trimmed at its floor and less the keep-outs it meets, unioned into the
 * wall, then every opening cut through both: two booleans for all the half's mounts, on clean solids, so the wall, the
 * tube and (at export) the mount's body are one body. Both engines read their sleeves by `sleevesFor` and join them
 * live from the Hardware stage, right after the walls and before the bosses, each part's arms unioned in right after
 * its sleeve (`wallsWithArms`, `mountToWall.setIn.ts`): the welled engine on its walls' shell (`sleevedWallsOf`,
 * `sculptedShell.build.ts`), the flat engine on its lofted walls (`flatWallsWithSleeves`,
 * `useEnclosureGeometries.sideBuilder.mount.ts`).
 *
 * A MOUNT SET INTO ITS WALL (`WallFace.embedMm`) takes no sleeve and no opening: it is merged with the wall, never cut
 * through. Its report keeps the check's word that it can be set in, with no sleeve, and its arms join the walls all
 * the same.
 *
 * It deletes every Manifold handle it makes except a solid it hands back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { convexHull2D, convexOverlap, type KeyKeepOutPlan, type PlacedBody } from './mountToWall.box';
import { isWallSeat, buildFramePoseOf } from './mountToWall.seat';
import { firstHit, isWallFace, trianglesNear, wallTrianglesNear, type WallTris } from './mountToWall.rays';
import type { MountSleeve, MountToWallInput, MountToWallReport, SeatedBand } from './mountToWall.types';
import { reportsWithArms, setInPartsOf, wallsWithArms, type WallArms } from './mountToWall.setIn';
import { isEmbeddedFace } from '@/data/wallParts';
import { bandTallLine, isOnWallSeat } from './mountToWall.snap';
import { normalizeCcw } from '../shell/outline2d';
import { arraysOfSolid, solidFromArrays } from '../manifold';

/** THE SLEEVE'S NUMBERS, in one place, mm: the bore is the face outline less `boreInsetMm` on every side, the tube's
 * wall stands `wallMm` out from the bore, its inner end `pastBandMm` past the band's back with the mount at its stop,
 * and nothing of it under the baseplate's top plus `overBaseplateMm`. */
export interface SleeveRule {
  boreInsetMm: number;
  wallMm: number;
  pastBandMm: number;
  overBaseplateMm: number;
}

export const SLEEVE_RULE: Readonly<SleeveRule> = Object.freeze({ boreInsetMm: 0.4, wallMm: 3.0, pastBandMm: 0.4, overBaseplateMm: 0.4 });

/** The rings are read every this much along them, mm: a wall's round of 12 mm bows under 0.01 mm over it. */
const RING_STEP_MM = 1.0;
/** The segments of a rounded corner's quarter arc on a ring (the port cutter's: 16 to a full circle). */
const ARC_SEGMENTS = 4;
/** The stop's grid over the bore, mm. */
const GRID_STEP_MM = 2.0;
/** A ray cast on through a face starts this far past it, mm. */
const RAY_STEP_MM = 1e-4;
/** The rays start this far behind the band's back, inside the case, mm. */
const RAYS_BEHIND_MM = 10.0;
/** The bore's prism runs this far past the wall's outer face and past the tube's inner end along the axis, mm. */
const PRISM_PAST_MM = 1.0;
/** A wall shorter than this along its axis anywhere is no wall there, mm. */
const MIN_LENGTH_MM = 0.1;
/** The tube's outer end stands this far inside the wall's outer face and its bore this far inside the opening, so no
 * face of the tube coincides with the wall's or the cut's, mm. */
const JOIN_OVERLAP_MM = 0.01;

/** A closed mesh, flat xyz. */
interface SleeveMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** A sleeve as built, in the build frame. */
export interface SleeveBuilt {
  /** The report's word on it. */
  sleeve: MountSleeve;
  /** The tube, a closed solid, before it is trimmed at its floor and cut by the keep-outs. */
  tube: SleeveMesh;
  /** The opening: the bore's prism, a closed box past the wall's outer face and the tube's inner end, cut through the
   * wall and the tube. */
  bore: SleeveMesh;
  /** The build frame's z the tube stops at: the baseplate's top plus the rule's figure. */
  floorZ: number;
  /** The keys' keep-outs the tube meets, cut from it. */
  keepOuts: KeyKeepOutPlan[];
  /** The keep-outs the tube is cut by run up this far past the body's top, mm (the part's `LykillWallFit.keepOutOver`). */
  keepOutOverMm: number;
  /** The outer outline in plan and its height over the floor: what a screw boss keeps off. */
  body: PlacedBody;
  log: string[];
}

/** What the builder hands back: the sleeve, or why it cannot be built. */
type SleeveOf = { built: SleeveBuilt; failure: null } | { built: null; failure: string };

/** One sleeve's inputs: the bar's name for the part, its band in the seated frame, the seated frame's pose in the
 * build frame, the wall's surfaces at the seat, the baseplate's top (the floor datum, the build frame's z), the
 * keys' keep-outs in the build frame (none on walls whose engine hands none), whether the mount stands at its seat
 * with no stop (pushed out past the wall's face, or a plan seat; see the header) and how far the keep-outs it is cut by run past its top. */
interface SleeveInput {
  name: string;
  band: SeatedBand;
  pose: THREE.Matrix4;
  wall: WallTris;
  datumZ: number;
  keys: readonly KeyKeepOutPlan[];
  atSeat: boolean;
  keepOutOverMm: number;
}

/** The faces of `wall` (the build frame) whose plan in the seated frame of `pose` comes within `RING_STEP_MM` of the
 * rectangle `xs` by `ys`: all a ray along the seated z through the rectangle can meet. */
function facesOver(wall: WallTris, pose: THREE.Matrix4, xs: [number, number], ys: [number, number]): WallTris {
  const inv = pose.clone().invert();
  const p = new THREE.Vector3();
  const t: number[] = [];
  const n: THREE.Vector3[] = [];
  for (let k = 0; k < wall.n.length; k++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let c = 0; c < 3; c++) {
      p.fromArray(wall.v, wall.t[3 * k + c] * 3).applyMatrix4(inv);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    if (x0 > xs[1] + RING_STEP_MM || x1 < xs[0] - RING_STEP_MM || y0 > ys[1] + RING_STEP_MM || y1 < ys[0] - RING_STEP_MM) continue;
    t.push(wall.t[3 * k], wall.t[3 * k + 1], wall.t[3 * k + 2]);
    n.push(wall.n[k]);
  }
  return { v: wall.v, t, n };
}

/** A rounded rectangle's ring about its centre, half-extents `hw` by `hh`, its corners arcs of radius `r` (`arc`
 * points to a corner, none for a square one), `nx` points along each x side's straight and `ny` along each y side's,
 * counter-clockwise seen from +z: the same places on two rectangles of the same counts and arcs, whose straights are
 * the same length. */
function ringOf(hw: number, hh: number, r: number, arc: number, nx: number, ny: number): [number, number][] {
  const out: [number, number][] = [];
  const sx = hw - r, sy = hh - r;
  const corner = (cx: number, cy: number, from: number): void => {
    for (let k = 0; k < arc; k++) {
      const a = from + (Math.PI / 2) * (k / arc);
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  };
  // A side with no straight (the arcs meet) has no points of its own.
  const alongX = sx > 0 ? nx : 0, alongY = sy > 0 ? ny : 0;
  for (let i = 0; i < alongX; i++) out.push([-sx + (2 * sx * i) / alongX, -hh]);
  corner(sx, -sy, -Math.PI / 2);
  for (let i = 0; i < alongY; i++) out.push([hw, -sy + (2 * sy * i) / alongY]);
  corner(sx, sy, 0);
  for (let i = 0; i < alongX; i++) out.push([sx - (2 * sx * i) / alongX, hh]);
  corner(-sx, sy, Math.PI / 2);
  for (let i = 0; i < alongY; i++) out.push([-hw, sy - (2 * sy * i) / alongY]);
  corner(-sx, -sy, Math.PI);
  return out;
}

/** A mesh's signed volume. */
function signedVolume(v: number[], t: number[]): number {
  let vol = 0;
  for (let k = 0; k < t.length; k += 3) {
    const a = 3 * t[k], b = 3 * t[k + 1], c = 3 * t[k + 2];
    vol += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1])
      - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c])
      + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
  }
  return vol / 6;
}

/** `faces` (each a convex polygon of three or more vertex indices, consistently wound) as a closed mesh posed by `pose`,
 * wound outward. */
function closedMesh(seated: THREE.Vector3[], faces: number[][], pose: THREE.Matrix4): SleeveMesh {
  const v: number[] = [];
  for (const p of seated) { const q = p.clone().applyMatrix4(pose); v.push(q.x, q.y, q.z); }
  const t: number[] = [];
  for (const face of faces) for (let k = 1; k + 1 < face.length; k++) t.push(face[0], face[k], face[k + 1]);
  if (signedVolume(v, t) < 0) for (let k = 0; k < t.length; k += 3) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]];
  return { vertProperties: Float32Array.from(v), triVerts: Uint32Array.from(t) };
}

/**
 * THE SLEEVE of one mount (see the header): its tube and its opening in the build frame, the floor it stops at and
 * the keep-outs it meets, the outer outline as a body the bosses keep off, and the stop; or the reason it cannot be
 * built.
 */
function sleeveOf(input: SleeveInput): SleeveOf {
  const { band, pose, name } = input;
  const rule = SLEEVE_RULE;
  const [cx, cy] = band.centre;
  const boreW = band.widthMm / 2 - rule.boreInsetMm, boreH = band.heightMm / 2 - rule.boreInsetMm;
  const outW = boreW + rule.wallMm, outH = boreH + rule.wallMm;
  if (boreW <= 0 || boreH <= 0) return { built: null, failure: `${name}: its band ${band.widthMm.toFixed(2)} x ${band.heightMm.toFixed(2)} mm leaves no bore` };
  if ('missing' in band.corner) return { built: null, failure: `${name}: its cut cannot be made: ${band.corner.missing}` };
  const boreR = band.corner.cornerMm, outR = boreR > 0 ? boreR + rule.wallMm : 0;
  if (boreR > Math.min(boreW, boreH)) return { built: null, failure: `${name}: its cut's corner ${boreR.toFixed(2)} mm does not fit the bore ${(2 * boreW).toFixed(2)} x ${(2 * boreH).toFixed(2)} mm` };
  const arc = boreR > 0 ? ARC_SEGMENTS : 0;
  const out = new THREE.Vector3(0, 0, -1).transformDirection(pose);
  const startZ = band.backZ + RAYS_BEHIND_MM;
  const near = facesOver(input.wall, pose, [cx - outW, cx + outW], [cy - outH, cy + outH]);
  /** The solid along the axis at (x, y) of the seated frame: the z where the ray from inside the case enters it and
   * where it leaves by the outer face, or null. `wall`: the face it enters by must be the wall's (`isWallFace`); the
   * tube's outside may meet the plate over the wall, which is the case's solid too. */
  const across = (x: number, y: number, wall: boolean): { zIn: number; zOut: number } | null => {
    const origin = new THREE.Vector3(cx + x, cy + y, startZ).applyMatrix4(pose);
    const hit = firstHit(near, origin, out);
    if (!hit || (wall && !isWallFace(near.n[hit.tri])) || near.n[hit.tri].dot(out) >= 0) return null;
    const exit = firstHit(near, origin.clone().addScaledVector(out, hit.d + RAY_STEP_MM), out);
    if (!exit) return null;
    return { zIn: startZ - hit.d, zOut: startZ - (hit.d + RAY_STEP_MM + exit.d) };
  };
  const nx = Math.max(1, Math.ceil((2 * (outW - outR)) / RING_STEP_MM)), ny = Math.max(1, Math.ceil((2 * (outH - outR)) / RING_STEP_MM));
  const outer = ringOf(outW, outH, outR, arc, nx, ny), bore = ringOf(boreW, boreH, boreR, arc, nx, ny);
  const read = (ring: [number, number][], which: string, wall: boolean): { zIn: number; zOut: number }[] | string => {
    const zs: { zIn: number; zOut: number }[] = [];
    for (const [x, y] of ring) {
      const z = across(x, y, wall);
      if (!z) {
        const tall = bandTallLine(input.wall, band, pose);
        return `${name}: ${tall ?? `its sleeve's ${which} at (${x.toFixed(2)}, ${y.toFixed(2)}) on its face meets no ${wall ? 'wall' : 'solid'} from inside the case: no sleeve`}`;
      }
      if (z.zIn - z.zOut < MIN_LENGTH_MM) return `${name}: the wall at its sleeve's ${which} is ${(z.zIn - z.zOut).toFixed(2)} mm along its axis: no sleeve`;
      zs.push(z);
    }
    return zs;
  };
  const zOuter = read(outer, 'outside', false);
  if (typeof zOuter === 'string') return { built: null, failure: zOuter };
  const zBore = read(bore, 'bore', true);
  if (typeof zBore === 'string') return { built: null, failure: zBore };
  // THE STOP: the innermost point of the wall's outer surface over the opening, the bore's ring and a grid inside it
  // (a mount pushed out stands at its seat); and the wall's inner surface there at its deepest, which the opening cuts
  // through.
  let faceZ = Math.max(...zBore.map((z) => z.zOut));
  let deepZ = Math.max(...zBore.map((z) => z.zIn));
  const gx = Math.max(1, Math.ceil((2 * boreW) / GRID_STEP_MM)), gy = Math.max(1, Math.ceil((2 * boreH) / GRID_STEP_MM));
  for (let i = 1; i < gx; i++) for (let j = 1; j < gy; j++) {
    const x = -boreW + (2 * boreW * i) / gx, y = -boreH + (2 * boreH * j) / gy;
    // A grid place in a rounded corner's cut-off is wall beside the opening, not over it.
    if (Math.hypot(Math.max(Math.abs(x) - (boreW - boreR), 0), Math.max(Math.abs(y) - (boreH - boreR), 0)) > boreR) continue;
    const z = across(x, y, true);
    if (!z) return { built: null, failure: `${name}: the wall over its opening is not whole: no sleeve` };
    faceZ = Math.max(faceZ, z.zOut);
    deepZ = Math.max(deepZ, z.zIn);
  }
  if (input.atSeat) faceZ = band.faceZ;
  // THE TUBE'S ENDS: its inner end past the band's back with the mount at its stop, its outer end the wall's outer face,
  // or a pushed out mount's face where the wall's stands inside it (flush with that face, which the body closes).
  const innerZ = faceZ + band.depthMm + rule.pastBandMm;
  const toFace = (z: { zOut: number }): boolean => input.atSeat && faceZ < z.zOut + JOIN_OVERLAP_MM;
  const reachZ = (z: { zOut: number }): number => (toFace(z) ? faceZ : z.zOut);
  const outerEnd = (z: { zOut: number }): number => (toFace(z) ? faceZ : z.zOut + JOIN_OVERLAP_MM);
  if (Math.max(...[...zOuter, ...zBore].map(outerEnd)) > innerZ - MIN_LENGTH_MM) {
    return { built: null, failure: `${name}: the wall's outer face stands past its sleeve's inner end along its axis: no sleeve` };
  }
  const n = outer.length;
  const tubeBore = ringOf(boreW - JOIN_OVERLAP_MM, boreH - JOIN_OVERLAP_MM, boreR > 0 ? boreR - JOIN_OVERLAP_MM : 0, arc, nx, ny);
  const seated: THREE.Vector3[] = [];
  // Per ring place: the outside's inner end, its outer end, the bore's inner end, its outer end.
  for (let i = 0; i < n; i++) {
    seated.push(
      new THREE.Vector3(cx + outer[i][0], cy + outer[i][1], innerZ), new THREE.Vector3(cx + outer[i][0], cy + outer[i][1], outerEnd(zOuter[i])),
      new THREE.Vector3(cx + tubeBore[i][0], cy + tubeBore[i][1], innerZ), new THREE.Vector3(cx + tubeBore[i][0], cy + tubeBore[i][1], outerEnd(zBore[i])),
    );
  }
  const oi = (i: number): number => 4 * (i % n), oo = (i: number): number => 4 * (i % n) + 1;
  const bi = (i: number): number => 4 * (i % n) + 2, bo = (i: number): number => 4 * (i % n) + 3;
  const faces: number[][] = [];
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    faces.push([oi(i), oi(j), oo(j), oo(i)], [bi(j), bi(i), bo(i), bo(j)], [oi(j), oi(i), bi(i), bi(j)], [oo(i), oo(j), bo(j), bo(i)]);
  }
  const tube = closedMesh(seated, faces, pose);
  // THE OPENING: the bore's prism from past the tube's outer end to past its inner end and the wall's inner face.
  const outs = [...zOuter, ...zBore].map(reachZ);
  const zLo = Math.min(...outs) - PRISM_PAST_MM, zHi = Math.max(innerZ, deepZ) + PRISM_PAST_MM;
  const profile = ringOf(boreW, boreH, boreR, arc, 1, 1);
  const count = profile.length;
  const corners: THREE.Vector3[] = [];
  for (const z of [zLo, zHi]) for (const [x, y] of profile) corners.push(new THREE.Vector3(cx + x, cy + y, z));
  const ids = profile.map((_, i) => i);
  const opening = closedMesh(corners, [
    [...ids].reverse(), ids.map((i) => count + i),
    ...ids.map((i) => [i, (i + 1) % count, count + ((i + 1) % count), count + i]),
  ], pose);
  const plan: { x: number; y: number }[] = [];
  const zs: number[] = [];
  for (let k = 0; k < tube.vertProperties.length; k += 3) { plan.push({ x: tube.vertProperties[k], y: tube.vertProperties[k + 1] }); zs.push(tube.vertProperties[k + 2]); }
  const hull = convexHull2D(plan);
  const zMin = Math.min(...zs), zMax = Math.max(...zs);
  // THE FLOOR AND THE KEYS: the tube stops at the baseplate's top plus the rule's figure and keeps off every key
  // keep-out tier whose plan meets its outline under its top.
  const floorZ = input.datumZ + rule.overBaseplateMm;
  const keepOuts = input.keys.filter((k) => k.bottomZ < zMax && convexOverlap(k.polygon, hull));
  const lengths = [...zOuter, ...zBore].map((z) => innerZ - reachZ(z));
  const sleeve: MountSleeve = {
    stopMm: faceZ - band.faceZ,
    boreMm: [2 * boreW, 2 * boreH],
    lengthMm: [Math.min(...lengths), Math.max(...lengths)],
  };
  const trims = [
    ...(zMin < floorZ ? [`trimmed ${(floorZ - zMin).toFixed(2)} mm at the baseplate's top plus ${rule.overBaseplateMm.toFixed(2)}`] : []),
    ...(keepOuts.length ? [`kept off the keep-outs of ${[...new Set(keepOuts.map((k) => k.id))].join(', ')}`] : []),
  ];
  return {
    built: {
      sleeve,
      tube,
      bore: opening,
      floorZ,
      keepOuts,
      keepOutOverMm: input.keepOutOverMm,
      body: { polygon: hull, zMin: Math.max(zMin, floorZ), zMax },
      log: [`mount: ${name}: its sleeve, the bore ${sleeve.boreMm[0].toFixed(2)} x ${sleeve.boreMm[1].toFixed(2)} mm r ${boreR.toFixed(2)} (the band less ${rule.boreInsetMm.toFixed(2)} all round), its wall ${rule.wallMm.toFixed(2)} mm, ${sleeve.lengthMm[0].toFixed(2)} to ${sleeve.lengthMm[1].toFixed(2)} mm along its axis from ${input.atSeat ? `the mount's face (it stands ${Math.max(0, Math.min(...zBore.map((z) => z.zOut)) - faceZ).toFixed(2)} to ${Math.max(0, Math.max(...zBore.map((z) => z.zOut)) - faceZ).toFixed(2)} mm proud of the wall's outer face over the bore, the tube bridging to the wall where the face stands short of it)` : "the wall's outer face"} to ${rule.pastBandMm.toFixed(2)} mm past the band's back: the band held its whole ${band.depthMm.toFixed(2)} mm all round${trims.length ? `; ${trims.join('; ')}` : ''}; ${input.atSeat ? 'the mount stands at its seat, drawn as put' : `the mount stops ${sleeve.stopMm.toFixed(2)} mm in from its seat, at the wall's nearest point over the opening`}`],
    },
    failure: null,
  };
}

/** `polygon` as a CCW loop, for an extrusion. */
function ccwLoop(polygon: readonly { x: number; y: number }[]): [number, number][] {
  return normalizeCcw(polygon.map((p): [number, number] => [p.x, p.y]));
}

/** A keep-out tier as a prism from its bottom up to `topZ`, as it is cut from a tube; its intermediate handle is freed,
 * the prism is the caller's. */
function keepOutPrism(mf: ManifoldToplevel, k: KeyKeepOutPlan, topZ: number): Manifold {
  const extruded = mf.Manifold.extrude([ccwLoop(k.polygon)], topZ - k.bottomZ);
  try {
    return extruded.translate([0, 0, k.bottomZ]);
  } finally {
    extruded.delete();
  }
}

/** The solids `wallsWithSleeves` cuts, as meshes in the build frame: each opening's bore, and each keep-out prism its
 * sleeve's tube is cut by. The thin-wall check leaves the edges of these alone. */
export function sleeveCutsOf(mf: ManifoldToplevel, sleeves: readonly SleeveBuilt[]): SleeveMesh[] {
  return sleeves.flatMap((s) => [
    { vertProperties: s.bore.vertProperties, triVerts: s.bore.triVerts },
    ...s.keepOuts.map((k) => {
      const prism = keepOutPrism(mf, k, s.body.zMax + s.keepOutOverMm);
      try {
        return arraysOfSolid(prism);
      } finally {
        prism.delete();
      }
    }),
  ]);
}

/** The wall `solid` with every tube in, each trimmed at its floor and less the keys' keep-outs it meets, and every
 * opening cut through both: a new handle the caller owns. */
export function wallsWithSleeves(mf: ManifoldToplevel, solid: Manifold, sleeves: readonly SleeveBuilt[]): Manifold {
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  const solidOf = (mesh: SleeveMesh): Manifold => keep(solidFromArrays(mf, mesh));
  try {
    const tubes = sleeves.map((s) => {
      const trimmed = keep(solidOf(s.tube).trimByPlane([0, 0, 1], s.floorZ));
      if (s.keepOuts.length === 0) return trimmed;
      return keep(trimmed.subtract(keep(mf.Manifold.union(s.keepOuts.map((k) => keep(keepOutPrism(mf, k, s.body.zMax + s.keepOutOverMm)))))));
    });
    const joined = keep(mf.Manifold.union([solid, ...tubes]));
    return joined.subtract(keep(mf.Manifold.union(sleeves.map((s) => solidOf(s.bore)))));
  } finally {
    handles.forEach((m) => m.delete());
  }
}

/** A sleeve's outer outline in the build frame, named, with the part instance it is about, for the bosses to keep off. */
type SleeveBody = PlacedBody & { name: string; partId: string };

/** One part a sleeve is built for: the bar's name, its band, its seated frame's pose in the build frame, its floor
 * datum (the baseplate's top), whether it stands at its seat with no stop (see `SleeveInput`) and how far the keep-outs its tube is
 * cut by run past its top. */
interface SleevePart {
  name: string;
  partId: string;
  band: SeatedBand;
  pose: THREE.Matrix4;
  datumZ: number;
  atSeat: boolean;
  keepOutOverMm: number;
}

/** Each of `parts`'s sleeve read on `solid` (the walls in the build frame), in order, kept off `keys` (the keys'
 * keep-outs in the build frame): the walls' triangles read once, each part's near it. */
function sleevesOn(solid: Manifold, parts: readonly SleevePart[], keys: readonly KeyKeepOutPlan[]): SleeveOf[] {
  if (parts.length === 0) return [];
  const all = wallTrianglesNear(solid, new THREE.Vector3(), Infinity);
  return parts.map((p) => {
    const centre = new THREE.Vector3(p.band.centre[0], p.band.centre[1], p.band.faceZ).applyMatrix4(p.pose);
    const reach = Math.hypot(p.band.widthMm, p.band.heightMm) + 2 * SLEEVE_RULE.wallMm + p.band.depthMm + RAYS_BEHIND_MM + 10;
    return sleeveOf({ name: p.name, band: p.band, pose: p.pose, wall: trianglesNear(all, centre, reach), datumZ: p.datumZ, keys, atSeat: p.atSeat, keepOutOverMm: p.keepOutOverMm });
  });
}

/** A half's sleeves read on its walls (`sleevesFor`): each built, the reports with them, the outlines the bosses keep
 * off, a line per part. */
export interface SleevesRead {
  built: SleeveBuilt[];
  /** The reports, each part with a sleeve built carrying it; a part whose sleeve cannot be built is not set in, its
   * failure the reason. */
  reports: MountToWallReport[];
  bodies: SleeveBody[];
  log: string[];
  /** The same lines by part, index for index with the reports (none for a part not wanted). */
  partLog: string[][];
}

/**
 * THE SLEEVES OF A HALF, both engines' (see the header): every part the live check said can be cut (`reports`, index for
 * index with `parts`) given its sleeve on `solid` (the walls in the build frame, `mirrored`: the half's own reflected),
 * kept off `keys` (the keys' keep-outs, the build frame). Joins nothing: `wallsWithSleeves` joins what is built.
 */
export function sleevesFor(
  solid: Manifold, parts: readonly MountToWallInput[], reports: readonly MountToWallReport[], mirrored: boolean, keys: readonly KeyKeepOutPlan[],
): SleevesRead {
  // A part the check says can be cut but that gives no seat, band or mount to sleeve is named, never passed over.
  const unsleeved = new Map<number, string>();
  const wanted = reports.flatMap((report, i) => {
    const part = parts[i];
    // A mount set into its wall is merged with it, never cut: it takes no sleeve and no opening.
    if (!report.canCut || isEmbeddedFace(part?.face)) return [];
    if (!report.seat || !part?.band || !part.mesh) {
      unsleeved.set(i, `${report.partName}: its cut was not made: ${!report.seat ? 'no seat' : !part?.band ? 'no band' : 'no mount solid'} to build its sleeve on`);
      return [];
    }
    // Only a seat flush on its wall takes a stop; any other stands at its seat (see the header).
    const atSeat = !!part.seat && (!isOnWallSeat(part.seat, part.face) || (isWallSeat(part.seat) && !!part.seat.proudMm));
    return [{ i, name: part.partName, partId: part.id, band: part.band, pose: buildFramePoseOf(report.seat, part.box, report.datumZ, mirrored), datumZ: report.datumZ, atSeat, keepOutOverMm: part.wallFit.keepOutOver }];
  });
  const made = sleevesOn(solid, wanted, keys);
  const out = [...reports];
  const built: SleeveBuilt[] = [];
  const bodies: SleeveBody[] = [];
  const partLog: string[][] = reports.map(() => []);
  unsleeved.forEach((failure, i) => {
    out[i] = { ...reports[i], canCut: false, sleeve: null, failure };
    partLog[i] = [`mount: ${failure}`];
  });
  made.forEach((m, k) => {
    const { i, name, partId } = wanted[k];
    if (m.built) {
      built.push(m.built);
      bodies.push({ name: `${name}'s sleeve`, partId, ...m.built.body });
      out[i] = { ...reports[i], sleeve: m.built.sleeve };
      partLog[i] = m.built.log;
    } else {
      // A wall too low for the band refuses the sleeve too; the report's `proud` line already names that fault with the
      // wall's figures and the way out, so the refusal goes to the log alone and the bar carries the one line.
      out[i] = { ...reports[i], canCut: false, sleeve: null, failure: reports[i].proud ? null : m.failure };
      partLog[i] = [`mount: ${m.failure}`];
    }
  });
  return { built, reports: out, bodies, log: partLog.flat(), partLog };
}

/** A welled half's walls with its sleeves in (`sleevedWallsOf`). */
export interface SleevedWalls {
  /** The walls, each opening cut, its sleeve and its part's arms in: one closed solid, the plate's remainder with it. */
  mesh: SleeveMesh;
  /** `mesh` without the arms (the same arrays where no arm is built): what the fill reads the arms' loops against. */
  bareMesh: SleeveMesh;
  /** What the screen draws of the walls: the walls' own triangles, the sleeves' and the arms', apart from the plate's. */
  ownMesh: SleeveMesh;
  /** The arms the walls carry, as data. */
  arms: WallArms;
  /** The reports, each part with a sleeve built carrying it and the roots its arms were built from; a part whose
   * sleeve cannot be built is not set in, its failure the reason. */
  reports: MountToWallReport[];
  /** Each sleeve's outer outline, named, for the bosses to keep off. */
  bodies: SleeveBody[];
  /** The solids cut (`sleeveCutsOf`: each bore, each keep-out the tubes are cut by), closed meshes in the build frame;
   * empty with no sleeve built. */
  cuts: SleeveMesh[];
  /** How many sleeves were built: each bore is one handle through the wall. */
  count: number;
  log: string[];
}

/** `mesh` (the walls' shell) as a solid of two runs carrying `ids`: first the walls' own triangles, then the plate's.
 * The Cutter's welled cut reads it too (`holes/holes.welled.ts`).
 * A triangle is the walls' own when its three corners are corners of `own` (the walls' own triangles as built, bit for
 * bit) and either one of them stands off `own`'s rims (the plate's edge, which the plate's triangles share) or the
 * triangle is one of `own`'s. */
export function wallsSolidWithRuns(mf: ManifoldToplevel, mesh: SleeveMesh, own: SleeveMesh, ids: { own: number; plate: number }): Manifold {
  const bits = (v: Float32Array): Uint32Array => new Uint32Array(v.buffer, v.byteOffset, v.length);
  const ownBits = bits(own.vertProperties), meshBits = bits(mesh.vertProperties);
  const hash = (u: Uint32Array, i: number): number => (Math.imul(u[3 * i], 73856093) ^ Math.imul(u[3 * i + 1], 19349663) ^ Math.imul(u[3 * i + 2], 83492791)) >>> 0;
  // The own corners by their bits' hash, each bucket's corners compared bit for bit.
  const buckets = new Map<number, number[]>();
  const nOwn = own.vertProperties.length / 3;
  for (let i = 0; i < nOwn; i++) {
    const h = hash(ownBits, i);
    const bucket = buckets.get(h);
    if (bucket) bucket.push(i); else buckets.set(h, [i]);
  }
  const ownIndex = (i: number): number => (buckets.get(hash(meshBits, i)) ?? []).find((j) =>
    ownBits[3 * j] === meshBits[3 * i] && ownBits[3 * j + 1] === meshBits[3 * i + 1] && ownBits[3 * j + 2] === meshBits[3 * i + 2]) ?? -1;
  const asOwn = Array.from({ length: mesh.vertProperties.length / 3 }, (_, i) => ownIndex(i));
  // The rims: the corners of every edge of `own` that one of its triangles alone uses.
  const edgeUses = new Map<number, number>();
  const edgeKey = (a: number, b: number): number => Math.min(a, b) * nOwn + Math.max(a, b);
  const triKey = (a: number, b: number, c: number): number => { const [p, q, r] = [a, b, c].sort((x, y) => x - y); return (p * nOwn + q) * nOwn + r; };
  const ownTris = new Set<number>();
  for (let k = 0; k < own.triVerts.length; k += 3) {
    const [a, b, c] = [own.triVerts[k], own.triVerts[k + 1], own.triVerts[k + 2]];
    ownTris.add(triKey(a, b, c));
    for (const [p, q] of [[a, b], [b, c], [c, a]]) edgeUses.set(edgeKey(p, q), (edgeUses.get(edgeKey(p, q)) ?? 0) + 1);
  }
  const onRim = new Uint8Array(nOwn);
  for (const [key, uses] of edgeUses) if (uses === 1) { onRim[Math.floor(key / nOwn)] = 1; onRim[key % nOwn] = 1; }
  const ownT: number[] = [], plateT: number[] = [];
  for (let k = 0; k < mesh.triVerts.length; k += 3) {
    const [a, b, c] = [asOwn[mesh.triVerts[k]], asOwn[mesh.triVerts[k + 1]], asOwn[mesh.triVerts[k + 2]]];
    const isOwn = a >= 0 && b >= 0 && c >= 0 && (!onRim[a] || !onRim[b] || !onRim[c] || ownTris.has(triKey(a, b, c)));
    (isOwn ? ownT : plateT).push(mesh.triVerts[k], mesh.triVerts[k + 1], mesh.triVerts[k + 2]);
  }
  return new mf.Manifold(new mf.Mesh({
    numProp: 3, vertProperties: mesh.vertProperties, triVerts: Uint32Array.from([...ownT, ...plateT]),
    runIndex: Uint32Array.from([0, ownT.length, ownT.length + plateT.length]), runOriginalID: Uint32Array.from([ids.own, ids.plate]),
  }));
}

/** The triangles of `mesh` outside the runs of every one of `plateIDs`, as a mesh of their own. */
export function ownOf(mesh: { vertProperties: Float32Array; triVerts: Uint32Array; runIndex: Uint32Array; runOriginalID: Uint32Array; numProp: number }, ...plateIDs: number[]): SleeveMesh {
  const at = new Map<number, number>();
  const verts: number[] = [], tris: number[] = [];
  for (let r = 0; r < mesh.runOriginalID.length; r++) {
    if (plateIDs.includes(mesh.runOriginalID[r])) continue;
    for (let k = mesh.runIndex[r]; k < mesh.runIndex[r + 1]; k++) {
      const v = mesh.triVerts[k];
      let i = at.get(v);
      if (i === undefined) { i = at.size; at.set(v, i); verts.push(mesh.vertProperties[v * mesh.numProp], mesh.vertProperties[v * mesh.numProp + 1], mesh.vertProperties[v * mesh.numProp + 2]); }
      tris.push(i);
    }
  }
  return { vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(tris) };
}

/**
 * A WELLED HALF'S SLEEVES, live (see the header): every part the live check said can be cut (`reports`, index for index
 * with `parts`) given its sleeve on `walls` (the bare walls in the build frame, `mirrored`: the half's own reflected),
 * kept off `keys` (the keys' keep-outs, the build frame), and the walls with them in, then each part's arms
 * (`wallsWithArms`, the plate in the case's solid). A part whose sleeve cannot be built is not set in and its report
 * says why.
 */
export function sleevedWallsOf(
  mf: ManifoldToplevel,
  walls: { mesh: SleeveMesh; ownMesh: SleeveMesh },
  parts: readonly MountToWallInput[],
  reports: readonly MountToWallReport[],
  mirrored: boolean,
  keys: readonly KeyKeepOutPlan[],
): SleevedWalls {
  const t0 = performance.now();
  const first = mf.Manifold.reserveIDs(2);
  const ids = { own: first, plate: first + 1 };
  const solid = wallsSolidWithRuns(mf, walls.mesh, walls.ownMesh, ids);
  try {
    const tr = performance.now();
    const { built, reports: out, bodies, log } = sleevesFor(solid, parts, reports, mirrored, keys);
    const raysMs = performance.now() - tr;
    const setIn = setInPartsOf(parts, out);
    // A part set into its wall has no sleeve but its arms still join the walls.
    if (built.length === 0 && !setIn.some((p) => p.embedded && p.arms.length > 0)) {
      return { mesh: walls.mesh, bareMesh: walls.mesh, ownMesh: walls.ownMesh, arms: { sets: [], blocks: [], byPart: [] }, reports: out, bodies, cuts: [], count: 0, log };
    }
    const tj = performance.now();
    // No sleeve built: the walls as they are, the solid this owns (deleted below), not a copy.
    const joined = built.length > 0 ? wallsWithSleeves(mf, solid, built) : solid;
    let armed: Manifold | null = null;
    try {
      // Checks the property count and keeps the full mesh (run data), so it stays out of `arraysOfSolid`.
      const arraysOf = (m: Manifold): SleeveMesh & { full: ReturnType<Manifold['getMesh']> } => {
        const full = m.getMesh();
        if (full.numProp !== 3) throw new Error(`the sleeved walls have ${full.numProp} properties per vertex, expected 3`);
        return { full, vertProperties: Float32Array.from(full.vertProperties), triVerts: Uint32Array.from(full.triVerts) };
      };
      const sleevedMesh = arraysOf(joined);
      const joinMs = performance.now() - tj;
      const arms = wallsWithArms(mf, joined, setIn, { mirrored, plateInCase: true });
      armed = arms.solid;
      const finalMesh = armed ? arraysOf(armed) : sleevedMesh;
      const ownMesh = ownOf(finalMesh.full, ids.plate);
      log.push(`mount: the sleeves: ${built.length} opening${built.length === 1 ? '' : 's'} cut and sleeved in the walls, the walls drawn ${ownMesh.triVerts.length / 3} triangles (${walls.ownMesh.triVerts.length / 3} bare); ${(performance.now() - t0).toFixed(1)} ms (the walls read ${(tr - t0).toFixed(1)}, the rays ${raysMs.toFixed(1)}, the join ${joinMs.toFixed(1)})`, ...arms.log);
      return {
        mesh: { vertProperties: finalMesh.vertProperties, triVerts: finalMesh.triVerts },
        bareMesh: { vertProperties: sleevedMesh.vertProperties, triVerts: sleevedMesh.triVerts },
        ownMesh,
        arms: arms.arms,
        reports: reportsWithArms(out, arms.arms),
        bodies,
        cuts: sleeveCutsOf(mf, built),
        count: built.length,
        log,
      };
    } finally {
      if (joined !== solid) joined.delete();
      armed?.delete();
    }
  } finally {
    solid.delete();
  }
}
