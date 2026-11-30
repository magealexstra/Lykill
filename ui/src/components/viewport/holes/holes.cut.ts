/**
 * holes.cut.ts -- THE CUTTER's cuts: each hole's loop and solid, where a wall hole stands on its wall, and the plan
 * box a wall hole takes from the screw rule.
 *
 * THE CUT IS THE SIZE SET, EXACTLY: the hole the user sets is the hole cut, on the diameter or the side, with nothing
 * added or taken for any reason; a collision is marked, the hole's perimeter is never changed.
 *
 * A PLATE OR BASE HOLE is a loop in the half's plan, cut straight down through its surface's body alone by the builder
 * that makes that body (the flat plate's section, `flat/flatPlate`; the baseplate's slab before its columns and legs
 * join it, `manifold/manifoldBaseplate.ts`; the welled plate with the walls' solid, before the sleeves and the bosses
 join it, `holes/holes.welled.ts`; a craft's panel by the same flat plate section, `CraftCanvas/craftPanel.build.ts`).
 * A WALL HOLE stands at the nearest point of the wall's outer loop to its plan point (`wallHolePlace`), at its height
 * over the floor; its solid (`wallHoleSolid`) is the loop in the wall's own plane (along the wall, up) run along the
 * wall's outward normal from inside the wall's inner face to outside its drafted outer face, and it is subtracted from
 * the walls' solid alone, before any boss, sleeve or part joins them.
 *
 * A BORED PART'S BORE (`PartBore`, a heat insert's) is one more hole of the family (`HoleCut`): a circle of its bore
 * on the surface its face is set in, cut by that surface's builder as the Cutter's holes are, so the plate, the walls
 * and the keys are built as if the part were not there. Its dot on the plate stands on the plate's top as built
 * (`plateSurfaceAlong`, over `PlateSurfaceGrid`). EVERY BORE IS BLIND: the insert's hole (`HoleCut.cavity`, its length and
 * the melt chamber) opening on the surface under its dot and running into it, along the plate's normal, into a wall from
 * its outer face, or down into the base from its inner face; a hole deeper than the material opens through it. A STANDING
 * PART's bore (a battery holder's, on the base) carries the part's room (`StandingRoom`), which the bosses plan round
 * (`standingRoomKeepOuts`).
 *
 * Pure geometry: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { HoleRecord, HoleShape, HoleSurface } from '@/types/keyboardTypes.holes';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { CavityProfile } from '../shell/shellCavity';
import { insideLoop, mirrorPointX, signedArea } from '../shell/outline2d';

/** A circle's segments. */
const CIRCLE_SEGMENTS = 48;

/** How far a wall hole's solid runs past each face of the wall, mm. */
const WALL_OVERRUN_MM = 1.5;

type P = { x: number; y: number };

/** The loop of a hole of `shape` and size `sizeMm` about (`cx`, `cy`), counter-clockwise; a square's sides on the
 * frame's axes. */
export function holeLoop(shape: HoleShape, sizeMm: number, cx: number, cy: number): P[] {
  const r = sizeMm / 2;
  if (shape === 'square') return [{ x: cx - r, y: cy - r }, { x: cx + r, y: cy - r }, { x: cx + r, y: cy + r }, { x: cx - r, y: cy + r }];
  return Array.from({ length: CIRCLE_SEGMENTS }, (_, i) => {
    const t = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
    return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
  });
}

/** The holes of one surface of one half. */
export const holesOn = <H extends HoleRecord>(holes: readonly H[], surface: HoleSurface, side: HalfSide): H[] =>
  holes.filter((h) => h.surface === surface && h.side === side);

/**
 * A BORED PART'S BORE as its engine resolved it (`mountToWall.faceplateBore.ts` `faceplateBoreOf`), before it is laid on the
 * half's surfaces as built (`holes.frames.ts` `boreHoleOf`): the part (`partId`, and `name` as the bar calls it), the
 * surface its face is set in (the one it faces), its DOT (its face's centre, the bore's mouth, `at`, in the half's
 * frame, as its key's frame places it), the up of the key it rides (`plateNormal`: the line `boreHoleOf` carries the dot
 * along onto the plate's top as built, whose normal there the bore runs along), the bore's diameter, mm, and its insert's
 * hole (`cavity`), which every bore is cut to. A standing part's bore carries its room (`room`).
 */
export interface PartBore {
  partId: string;
  name: string;
  surface: HoleSurface;
  at: readonly [number, number, number];
  plateNormal: readonly [number, number, number];
  sizeMm: number;
  cavity: CavityProfile;
  room?: StandingRoom;
}

/**
 * A STANDING PART'S ROOM on the base (`mountToWall.faceplateBase.ts`): its keep-out box's outline in the half's plan and
 * how far the box reaches under and over its dot along the base's up, mm: what the bosses plan round, laid on the base's
 * inner face by the builder that plans them (`standingRoomKeepOuts`), so the room follows the floor as built.
 */
export interface StandingRoom {
  plan: readonly P[];
  belowMm: number;
  overMm: number;
}

/** The cosine of half a right angle: a face turned more than this off a surface's normal faces another surface. */
const FACING_COS = Math.SQRT1_2;

/**
 * THE SURFACE A FACE FACES, read off its outward normal `out` (the half's frame): the plate where it points within half a
 * right angle of the plate's up there (`plateUp`), the base where it points within half a right angle of straight down,
 * else a wall (the one its outward normal meets, `wallHolePlace`).
 */
export function facedSurfaceOf(out: THREE.Vector3, plateUp: THREE.Vector3): HoleSurface {
  const n = out.clone().normalize();
  if (n.dot(plateUp.clone().normalize()) >= FACING_COS) return 'plate';
  return -n.z >= FACING_COS ? 'base' : 'wall';
}

/**
 * A HOLE AS THE BUILDERS CUT IT: one of the Cutter's holes, or a part's bore laid on its surface (`boreHoleOf`), a
 * circle of its part (`partId`) that the bar calls by its part (`name`). A bore in a welled plate runs along the
 * plate's normal at its dot (`normal`, from the dot's height `z`, `plateHoleCutter`) as deep as its insert hole
 * (`cavity`); a bore in a wall runs in from the wall's outer face that deep; on the base it runs down from the base's
 * inner face, a standing part's with the part's room (`room`); every other hole runs through, as the Cutter's does.
 */
export type HoleCut = HoleRecord & {
  partId?: string; name?: string; normal?: readonly [number, number, number]; z?: number; cavity?: CavityProfile; room?: StandingRoom;
};

/** `hole` reflected in x (a right half's build frame and its own): its place, the normal it runs along and its room. */
export const mirrorHoleCutX = (hole: HoleCut): HoleCut => ({
  ...hole, x: -hole.x,
  ...(hole.normal ? { normal: [-hole.normal[0], hole.normal[1], hole.normal[2]] as const } : {}),
  ...(hole.room ? { room: { ...hole.room, plan: hole.room.plan.map(mirrorPointX) } } : {}),
});

/** A plate or base hole's cut loop in the half's plan, with its id; a blind bore's insert hole (`cavity`) at its centre
 * (`at`), its name and part, and the room of the part it is under (`room`). */
export interface PlanHoleCut {
  id: string;
  loop: P[];
  cavity?: { profile: CavityProfile; at: P };
  name?: string;
  partId?: string;
  room?: StandingRoom;
}

/** The cut loops of `holes` (a plate's or a base's) in the half's plan. */
export function planHoleCuts(holes: readonly Pick<HoleCut, 'id' | 'x' | 'y' | 'shape' | 'sizeMm' | 'cavity' | 'room' | 'name' | 'partId'>[]): PlanHoleCut[] {
  return holes.map((h) => ({
    id: h.id, loop: holeLoop(h.shape, h.sizeMm, h.x, h.y),
    ...(h.cavity ? { cavity: { profile: h.cavity, at: { x: h.x, y: h.y } } } : {}),
    ...(h.room ? { room: h.room, name: holeNameOf(h), ...(h.partId ? { partId: h.partId } : {}) } : {}),
  }));
}

/** The rooms of the standing parts over `holes` (a base's cut loops, `PlanHoleCut.room`) as keep-outs the bosses plan
 * round, each laid on the base's inner face `innerZ` as built: its plan, from `innerZ` less its reach under its dot to
 * `innerZ` plus its reach over it, named for its part. */
export function standingRoomKeepOuts(holes: readonly PlanHoleCut[], innerZ: number): { name: string; partId?: string; polygon: P[]; zMin: number; zMax: number }[] {
  return holes.flatMap((h) => (h.room ? [{
    name: h.name ?? h.id, ...(h.partId ? { partId: h.partId } : {}), polygon: h.room.plan.map((p) => ({ x: p.x, y: p.y })),
    zMin: innerZ - h.room.belowMm, zMax: innerZ + h.room.overMm,
  }] : []));
}

/** The upright prism of a plan loop from `z0` to `z1`. The caller owns it. */
export function uprightHoleSolid(mf: ManifoldToplevel, loop: readonly P[], z0: number, z1: number): Manifold {
  const section: CrossSection = new mf.CrossSection([loop.map((p) => [p.x, p.y] as [number, number])], 'Positive');
  try {
    const prism = section.extrude(Math.max(0.01, z1 - z0));
    try {
      return prism.translate([0, 0, z0]);
    } finally {
      prism.delete();
    }
  } finally {
    section.delete();
  }
}

/** Whether the closed loops `a` and `b` overlap: an edge of one crosses an edge of the other, or one stands inside the
 * other. */
export function loopsOverlap(a: readonly P[], b: readonly P[]): boolean {
  if (a.some((p) => insideLoop(b, p)) || b.some((p) => insideLoop(a, p))) return true;
  const cross = (o: P, p: P, q: P): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  for (let i = 0; i < a.length; i++) {
    const p1 = a[i], p2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const q1 = b[j], q2 = b[(j + 1) % b.length];
      if (cross(p1, p2, q1) * cross(p1, p2, q2) < 0 && cross(q1, q2, p1) * cross(q1, q2, p2) < 0) return true;
    }
  }
  return false;
}

/** Where a wall hole stands on its wall: the point of the wall's outer loop nearest its plan point, the wall's
 * direction there (along the loop, counter-clockwise) and its outward normal, in the half's plan. */
export interface WallHolePlace {
  at: P;
  along: P;
  out: P;
}

/** The place on `loop` (the wall's outer loop, either winding) nearest `p`; `null` for a loop of under three points. */
export function wallHolePlace(loop: readonly P[], p: P): WallHolePlace | null {
  if (loop.length < 3) return null;
  const ccw = signedArea(loop) > 0;
  let best: WallHolePlace | null = null;
  let bestD = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (len * len)));
    const q = { x: a.x + t * ex, y: a.y + t * ey };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d >= bestD) continue;
    bestD = d;
    const s = ccw ? 1 : -1;
    const along = { x: (s * ex) / len, y: (s * ey) / len };
    best = { at: q, along, out: { x: along.y, y: -along.x } };
  }
  return best;
}

/** A wall face's columns, each its points `[x, y, z]` from the top down (a welled wall's skin). */
export type WallColumns = readonly (readonly (readonly number[])[])[];

/** The loop the face of `columns` draws at height `z`: each column read where it crosses `z`, a column that does not
 * reach `z` at its end nearer it. */
export function skinLoopAt(columns: WallColumns, z: number): P[] {
  return columns.flatMap((col) => {
    if (col.length === 0) return [];
    for (let i = 0; i + 1 < col.length; i++) {
      const a = col[i], b = col[i + 1];
      if (a[2] !== b[2] && (a[2] - z) * (b[2] - z) <= 0) {
        const t = (z - a[2]) / (b[2] - a[2]);
        return [{ x: a[0] + t * (b[0] - a[0]), y: a[1] + t * (b[1] - a[1]) }];
      }
    }
    const top = col[0], bottom = col[col.length - 1];
    const end = Math.abs(top[2] - z) <= Math.abs(bottom[2] - z) ? top : bottom;
    return [{ x: end[0], y: end[1] }];
  });
}

/** The wall a hole is cut through, at its place: the floor its height is read from, the wall's thickness and how far
 * its outer face leans out at the floor (the draft), mm. */
export interface WallHoleFrame {
  floorZ: number;
  wallThicknessMm: number;
  leanMm: number;
}

/** The solid of wall hole `hole` at `place` (see the header). A blind bore (`HoleCut.cavity`) runs in from the wall's outer
 * face only as deep as its cavity, however thick the wall. The caller owns it. */
export function wallHoleSolid(mf: ManifoldToplevel, hole: HoleRecord & Pick<HoleCut, 'cavity'>, place: WallHolePlace, frame: WallHoleFrame): Manifold {
  const loop = holeLoop(hole.shape, hole.sizeMm, 0, 0);
  const inMm = hole.cavity ? hole.cavity.depthMm : frame.wallThicknessMm + WALL_OVERRUN_MM;
  const outMm = frame.leanMm + WALL_OVERRUN_MM;
  const section: CrossSection = new mf.CrossSection([loop.map((q) => [q.x, q.y] as [number, number])], 'Positive');
  try {
    const prism = section.extrude(inMm + outMm);
    try {
      const z = frame.floorZ + (hole.heightMm ?? 0);
      // Local x along the wall, y up, z out of the wall; the prism starts `inMm` inside the outer face.
      const m = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(place.along.x, place.along.y, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(place.out.x, place.out.y, 0),
      ).setPosition(place.at.x - place.out.x * inMm, place.at.y - place.out.y * inMm, z);
      return prism.transform(Array.from(m.elements) as unknown as Mat4);
    } finally {
      prism.delete();
    }
  } finally {
    section.delete();
  }
}

/** The plan box a wall hole takes from the screw rule: its width along the wall, from outside the wall to its inner
 * face's overrun, at its place. */
export function wallHoleKeepOut(hole: Pick<HoleRecord, 'sizeMm'>, place: WallHolePlace, frame: WallHoleFrame): P[] {
  const r = hole.sizeMm / 2;
  const inMm = frame.wallThicknessMm + WALL_OVERRUN_MM;
  const outMm = frame.leanMm + WALL_OVERRUN_MM;
  const { at, along, out } = place;
  const pt = (u: number, n: number): P => ({ x: at.x + along.x * u + out.x * n, y: at.y + along.y * u + out.y * n });
  return [pt(-r, -inMm), pt(r, -inMm), pt(r, outMm), pt(-r, outMm)];
}

/** A wall hole whose centre stands outside its wall's height (under the floor plus half its size, or over `topZ` less
 * that): the line the bar names, or `null`. */
export function wallHoleOffWall(hole: HoleCut, floorZ: number, topZ: number): string | null {
  const z = floorZ + (hole.heightMm ?? 0);
  if (z < floorZ || z > topZ) return `the ${holeNameOf(hole)} stands ${z < floorZ ? 'under the floor' : 'over the wall'} (${(hole.heightMm ?? 0).toFixed(1)} mm over the floor, the wall ${(topZ - floorZ).toFixed(1)} mm high): it cuts nothing`;
  return null;
}

/** A plate or base hole whose centre stands off its surface's plan `outline`: the line the bar names, or `null`. */
export function planHoleOff(hole: Pick<HoleCut, 'id' | 'x' | 'y' | 'shape' | 'name'>, outline: readonly P[] | null, surfaceName: string): string | null {
  if (!outline || outline.length < 3 || insideLoop(outline, hole)) return null;
  return `the ${holeNameOf(hole)} at (${hole.x.toFixed(1)}, ${hole.y.toFixed(1)}) stands off ${surfaceName}: it cuts nothing`;
}

/** What the bar and the screw rule's keep-outs call a hole: a bore its part's (`HoleCut.name`), a Cutter's hole its
 * shape and id. */
export const holeNameOf = (hole: Pick<HoleCut, 'id' | 'shape' | 'name'>): string => hole.name ?? `${hole.shape} hole ${hole.id}`;

/** How many of `loops` stand wholly inside `outer` clear of each other and of every loop of `others`: each is one
 * tunnel more in the surface's genus; a hole at the edge or over another opening merges with it and adds none. */
export function standaloneHoleCount(loops: readonly (readonly P[])[], outer: readonly P[], others: readonly (readonly P[])[]): number {
  const apart = (a: readonly P[], b: readonly P[]): boolean => !a.some((p) => insideLoop(b, p)) && !b.some((p) => insideLoop(a, p));
  return loops.filter((loop, i) => loop.every((p) => insideLoop(outer, p))
    && others.every((o) => o.length < 3 || apart(loop, o))
    && loops.every((o, j) => j === i || apart(loop, o))).length;
}

/**
 * THE PLATE'S TOP AS BUILT (`holes.welled.ts` `plateTopGridOf`): the height of the plate's top over each point of a
 * square grid in the half's plan, row by row along x (`z[j * nx + i]` at `x0 + i * stepMm`, `y0 + j * stepMm`); `null`
 * where no face of the plate faces up over the point.
 */
export interface PlateSurfaceGrid {
  x0: number;
  y0: number;
  stepMm: number;
  nx: number;
  ny: number;
  z: (number | null)[];
}

/** The plate's top at the plan point (`x`, `y`) of `grid`, read between its four samples, with its slope; `null` where
 * a sample is missing or the point is off the grid. */
function gridAt(grid: PlateSurfaceGrid, x: number, y: number): { z: number; dzdx: number; dzdy: number } | null {
  const u = (x - grid.x0) / grid.stepMm, v = (y - grid.y0) / grid.stepMm;
  const i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= grid.nx - 1 || j >= grid.ny - 1) return null;
  const at = (a: number, b: number): number | null => grid.z[(j + b) * grid.nx + i + a];
  const z00 = at(0, 0), z10 = at(1, 0), z01 = at(0, 1), z11 = at(1, 1);
  if (z00 === null || z10 === null || z01 === null || z11 === null) return null;
  const s = u - i, t = v - j;
  return {
    z: (z00 * (1 - s) + z10 * s) * (1 - t) + (z01 * (1 - s) + z11 * s) * t,
    dzdx: ((z10 - z00) * (1 - t) + (z11 - z01) * t) / grid.stepMm,
    dzdy: ((z01 - z00) * (1 - s) + (z11 - z10) * s) / grid.stepMm,
  };
}

/** How near the plate a read along a line must come, mm. */
const SURFACE_READ_MM = 1e-4;

/**
 * THE PLATE AS BUILT UNDER A POINT: where the line through `at` along `dir` (the half's frame) meets the top of `plate`,
 * and the plate's normal there (out of its top). A level plate (no `surface`): its face at `z`, its normal up. `null`
 * where the line runs along the plate, or meets no top the plate has.
 */
export function plateSurfaceAlong(
  plate: { z: number; surface?: PlateSurfaceGrid }, at: THREE.Vector3, dir: THREE.Vector3,
): { at: THREE.Vector3; normal: THREE.Vector3 } | null {
  const n = dir.clone().normalize();
  if (Math.abs(n.z) < 1e-6) return null;
  if (!plate.surface) return { at: at.clone().addScaledVector(n, (plate.z - at.z) / n.z), normal: new THREE.Vector3(0, 0, 1) };
  // Newton's steps along the line on its height over the top.
  let t = 0;
  for (let step = 0; step < 16; step++) {
    const p = at.clone().addScaledVector(n, t);
    const s = gridAt(plate.surface, p.x, p.y);
    if (!s) return null;
    const off = p.z - s.z;
    if (Math.abs(off) < SURFACE_READ_MM) return { at: new THREE.Vector3(p.x, p.y, s.z), normal: new THREE.Vector3(-s.dzdx, -s.dzdy, 1).normalize() };
    const slope = n.z - s.dzdx * n.x - s.dzdy * n.y;
    if (Math.abs(slope) < 1e-6) return null;
    t -= off / slope;
  }
  return null;
}
