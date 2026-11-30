/**
 * holes.frames.ts -- WHERE A HALF'S SURFACES STAND, as the builders last built them, for the holes' dots and their
 * gizmo and for the bar's lines on a hole that cuts nothing: the plate's top and outline, the wall's outer loop with
 * its floor, top, thickness and lean, the base's underside and outline. Each builder publishes its own surface
 * (`publishHoleFrame`), both engines; a surface the shown half has not is `null`, and the chip hides its face.
 *
 * WHERE A NEW HOLE STARTS (`holeStartOf`), the one place both engines read: a plate or base hole at its surface's
 * centre; a wall hole at half the wall's height, at THE BACK WALL'S MIDDLE (the middle of the loop's extent across the
 * plan, on the loop's far side) slid along the wall to THE FIRST SPAN CLEAR OF EVERY PART'S BAND: the nearest point
 * along the wall's outer loop where the hole's plan box (the box the screw rule keeps its bosses off), widened by one
 * wall thickness each way along the wall, overlaps none of the wall's keep-outs (each part's box and band, each hole
 * already on the wall), the same keep-outs the screw rule's taken spans read. The wall thickness is the room a part's
 * sleeve takes round its band: a keep-out records the band, and its sleeve stands one wall thickness round it. With no
 * free span on the whole loop it starts at the back wall's middle, never refused; a wall hole that stands in a
 * keep-out is a line in the collisions bar (`wallHoleKeepOutHit`, read by `holes.issues.ts`).
 *
 * A hole started AT A MARK (`holeStartAtMark`): the mark's centre projected onto the chosen surface: the plan point itself on
 * the plate and the base; on the wall, the nearest point of its outer loop at half the wall's height.
 *
 * A BORED PART'S BORE ON ITS SURFACE (`boreHoleOf`): a heat insert stands on a surface as a hole does, its face the
 * bore's mouth at its DOT. Its engine publishes its bores (`publishPartBores`, `mountToWall.hook.ts`); each builder reads
 * them laid on the surfaces as built (`useBoreHoles`) as one more of its holes: on the plate at the dot carried onto the
 * plate's top as built (`plateSurfaceAlong`: the welled plate's top read off its mesh, `PlateSurfaceGrid`; the flat plate
 * level), through the plate along the plate's normal there; on a wall at the dot's plan place and its height over the floor,
 * through the wall along its outward normal (`wallHoleSolid`); on the base at the dot's plan place (a standing part's,
 * blind from the base's inner face, `BaseHoleFrame.innerZ`). Snap to Surface lays the face flush on the surface it faces
 * (`boreFlushPose`; a standing part's base on the base's inner face).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { HolePlace, HoleRecord, HoleSurface } from '@/types/keyboardTypes.holes';
import {
  holeNameOf, loopsOverlap, plateSurfaceAlong, skinLoopAt, wallHoleKeepOut, wallHolePlace,
  type HoleCut, type PartBore, type PlateSurfaceGrid, type WallColumns, type WallHoleFrame, type WallHolePlace,
} from './holes.cut';

type P = { x: number; y: number };

/** A plan surface (the plate, the base): its face's height in the half's frame and its outline in plan; a plate that is
 * not level (the welled plate) carries its top as built (`surface`), and one without it is level at `z`. */
interface PlanHoleFrame {
  z: number;
  outline: P[];
  surface?: PlateSurfaceGrid;
}

/** A wall: its outer loop in plan, the floor and the top, its thickness and its draft's lean at the floor, mm. A wall
 * whose outer face leans or bows (the welled walls) carries its outer face's `columns`: a hole stands on the loop they
 * draw at its height; without them, on `loop` at every height. */
export interface WallHoleFrameOf {
  loop: P[];
  floorZ: number;
  topZ: number;
  wallThicknessMm: number;
  leanMm: number;
  columns?: WallColumns;
  /** What a new wall hole starts clear of, in plan: each part's keep-out and each hole on the wall, named. */
  keepOuts?: WallHoleKeepOut[];
}

/** A keep-out of a wall, named, with the part instance it is about (`partId`; absent on one that is no part's, another
 * hole's). */
export interface WallHoleKeepOut {
  name: string;
  partId?: string;
  plan: P[];
}

/** The base: its underside's height (`z`, where a Cutter's base hole and a heat insert's bore start) and its outline,
 * and its inner face's height (`innerZ`, the baseplate's top), which a standing part stands on and its blind bore opens
 * on. */
export interface BaseHoleFrame extends PlanHoleFrame {
  innerZ: number;
}

export interface HalfHoleFrames {
  plate: PlanHoleFrame | null;
  wall: WallHoleFrameOf | null;
  base: BaseHoleFrame | null;
}

const NONE: HalfHoleFrames = { plate: null, wall: null, base: null };

interface HoleFramesStore {
  left: HalfHoleFrames;
  right: HalfHoleFrames;
}

export const useHoleFrames = create<HoleFramesStore>(() => ({ left: NONE, right: NONE }));

const sameFrame = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A half's `surface` as built (`null`: the half has none), written only when it changed. */
export function publishHoleFrame<S extends HoleSurface>(side: HalfSide, surface: S, frame: HalfHoleFrames[S]): void {
  const now = useHoleFrames.getState()[side];
  if (sameFrame(now[surface], frame)) return;
  useHoleFrames.setState({ [side]: { ...now, [surface]: frame } });
}

/** The plan centre of `loop` (its vertices' mean). */
const loopCentre = (loop: readonly P[]): P => ({
  x: loop.reduce((a, p) => a + p.x, 0) / Math.max(1, loop.length),
  y: loop.reduce((a, p) => a + p.y, 0) / Math.max(1, loop.length),
});

/** Whether a half has built `surface`: a face the chip offers. */
export function hasHoleFace(frames: HalfHoleFrames, surface: HoleSurface): boolean {
  if (surface === 'wall') return !!frames.wall && frames.wall.loop.length >= 3;
  const f = frames[surface];
  return !!f && f.outline.length >= 3;
}

/** Where a new `hole` starts on `surface` of a half (see the header). `null` where the half has no such surface. */
export function holeStartOf(frames: HalfHoleFrames, surface: HoleSurface, hole: Pick<HoleRecord, 'sizeMm'>): HolePlace | null {
  if (!hasHoleFace(frames, surface)) return null;
  if (surface === 'wall') return frames.wall && wallHoleStart(frames.wall, hole);
  const f = frames[surface];
  return f && loopCentre(f.outline);
}

/** Where a new hole starts at a mark whose centre is `at` in the half's plan: `at` projected onto `surface` (see the
 * header). `null` where the half has no such surface. */
export function holeStartAtMark(frames: HalfHoleFrames, surface: HoleSurface, at: P): HolePlace | null {
  if (!hasHoleFace(frames, surface)) return null;
  if (surface !== 'wall') return { x: at.x, y: at.y };
  const wall = frames.wall;
  if (!wall) return null;
  const heightMm = (wall.topZ - wall.floorZ) / 2;
  const place = wallPlaceOf(wall, { ...at, heightMm });
  return place && { x: place.at.x, y: place.at.y, heightMm };
}

/** The back wall's middle on `loop`: the loop's point at the middle of its extent across the plan (not the vertices'
 * mean, which the vertex density skews), on its far side. */
function backWallMiddle(loop: readonly P[]): P {
  const xs = loop.map((p) => p.x);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const far = { x, y: Math.max(...loop.map((p) => p.y)) };
  return wallHolePlace(loop, far)?.at ?? far;
}

/** The wall frame `wallHoleKeepOut` reads, from wall `w`. */
const wallFrameOf = (w: WallHoleFrameOf): WallHoleFrame => ({ floorZ: 0, wallThicknessMm: w.wallThicknessMm, leanMm: w.leanMm });

/** The first keep-out of wall `w` (a part's box or band, another hole) that wall hole `hole` stands in, in plan, or
 * `null`: the line the bar names for a hole slid onto a part, or started where no span was free; its `partId` is the
 * part the line is about. */
export function wallHoleKeepOutHit(w: WallHoleFrameOf, hole: HoleCut): WallHoleKeepOut | null {
  const place = wallPlaceOf(w, hole);
  if (!place) return null;
  const box = wallHoleKeepOut(hole, place, wallFrameOf(w));
  const own = holeNameOf(hole);
  return (w.keepOuts ?? []).find((k) => k.name !== own && k.plan.length >= 3 && loopsOverlap(box, k.plan)) ?? null;
}

/** The step a new wall hole's start walks the wall by, mm. */
const START_STEP_MM = 0.5;

/** A new wall hole's start on wall `w` (see the header). */
function wallHoleStart(w: WallHoleFrameOf, hole: Pick<HoleRecord, 'sizeMm'>): HolePlace {
  const heightMm = (w.topZ - w.floorZ) / 2;
  const seed = backWallMiddle(w.loop);
  const keepOuts = (w.keepOuts ?? []).filter((k) => k.plan.length >= 3);
  const loop = w.columns ? skinLoopAt(w.columns, w.floorZ + heightMm) : w.loop;
  if (keepOuts.length === 0 || loop.length < 3) return { ...seed, heightMm };
  const cum = [0];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[loop.length];
  const pointAt = (s: number): P => {
    const u = ((s % total) + total) % total;
    let i = 0;
    while (i < loop.length - 1 && cum[i + 1] < u) i++;
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const len = cum[i + 1] - cum[i];
    const t = len > 1e-9 ? (u - cum[i]) / len : 0;
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  };
  const free = (s: number): P | null => {
    const at = pointAt(s);
    const place = wallHolePlace(loop, at);
    if (!place) return null;
    const box = wallHoleKeepOut({ sizeMm: hole.sizeMm + 2 * w.wallThicknessMm }, place, wallFrameOf(w));
    return keepOuts.every((k) => !loopsOverlap(box, k.plan)) ? at : null;
  };
  const s0 = arcOf(loop, cum, seed);
  for (let k = 0; k * START_STEP_MM <= total / 2; k++) {
    for (const s of k === 0 ? [s0] : [s0 + k * START_STEP_MM, s0 - k * START_STEP_MM]) {
      const at = free(s);
      if (at) return { x: at.x, y: at.y, heightMm };
    }
  }
  return { ...seed, heightMm };
}

/** How far along `loop` (its running lengths `cum`) the point nearest `p` stands, mm. */
function arcOf(loop: readonly P[], cum: readonly number[], p: P): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const len2 = ex * ex + ey * ey;
    const t = len2 > 1e-18 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / len2)) : 0;
    const d = Math.hypot(a.x + t * ex - p.x, a.y + t * ey - p.y);
    if (d < bestD) {
      bestD = d;
      best = cum[i] + t * Math.sqrt(len2);
    }
  }
  return best;
}

/** Where a wall hole at `hole` stands on wall `w`: on the loop its outer face draws at the hole's height. */
export function wallPlaceOf(w: WallHoleFrameOf, hole: HolePlace): WallHolePlace | null {
  return wallHolePlace(w.columns ? skinLoopAt(w.columns, w.floorZ + (hole.heightMm ?? 0)) : w.loop, hole);
}

/** A half's bored parts' bores as its engine resolved them (`PartBore`), each half's, published by the engine that builds
 * it (`publishPartBores`). */
interface PartBoresStore {
  left: readonly PartBore[];
  right: readonly PartBore[];
}

const NO_BORES: readonly PartBore[] = Object.freeze([]);

export const usePartBores = create<PartBoresStore>(() => ({ left: NO_BORES, right: NO_BORES }));

/** `side`'s bores as its engine resolved them (none: the half has no bored part, or its engine stopped), written only
 * when they changed. */
export function publishPartBores(side: HalfSide, bores: readonly PartBore[]): void {
  if (sameFrame(usePartBores.getState()[side], bores)) return;
  usePartBores.setState({ [side]: bores.length ? bores : NO_BORES });
}

/**
 * `bore` LAID ON THE HALF'S SURFACES AS BUILT (see the header): the Cutter's hole it cuts on `side`'s half, a circle of
 * its bore at its dot, named for its part. On the plate its dot is carried along the up of the key it rides onto the
 * plate's top as built (`plateSurfaceAlong`), and it carries the plate's normal there and the dot's height, so a welled
 * plate is bored along it (a flat plate's normal is its up); a plate not built yet, or no top under the dot, leaves the
 * dot where it is asked. On a wall its height is the dot's over the wall's floor. On the base a standing part's bore
 * keeps its insert hole and its room (`PartBore.cavity`, `room`). `null` where the half has not built the surface the
 * bore faces (a wall below the Walls stage): it cuts nothing there, as a Cutter's hole on a surface not built does.
 */
function boreHoleOf(bore: PartBore, frames: HalfHoleFrames, side: HalfSide): HoleCut | null {
  const [x, y, z] = bore.at;
  const hole: HoleCut = {
    id: bore.partId, partId: bore.partId, name: `${bore.name}'s bore`, surface: bore.surface, side, x, y, shape: 'circle', sizeMm: bore.sizeMm,
    ...(bore.cavity ? { cavity: bore.cavity } : {}), ...(bore.room ? { room: bore.room } : {}),
  };
  if (bore.surface === 'plate') {
    const laid = frames.plate ? plateSurfaceAlong(frames.plate, new THREE.Vector3(x, y, z), new THREE.Vector3(...bore.plateNormal)) : null;
    if (!laid) return { ...hole, normal: bore.plateNormal, z };
    const r = (v: number): number => Math.round(v * 1e4) / 1e4;
    return { ...hole, x: r(laid.at.x), y: r(laid.at.y), z: r(laid.at.z), normal: [r(laid.normal.x), r(laid.normal.y), r(laid.normal.z)] };
  }
  if (bore.surface === 'base') return hole;
  return frames.wall ? { ...hole, heightMm: z - frames.wall.floorZ } : null;
}

/** Each of `bores` laid on the half's surfaces `frames` (`boreHoleOf`); a bore on a surface not built is left out. */
export const boreHolesOf = (bores: readonly PartBore[], frames: HalfHoleFrames, side: HalfSide): HoleCut[] =>
  bores.flatMap((b) => boreHoleOf(b, frames, side) ?? []);

/** `side`'s bores laid on its surfaces as last built (`boreHolesOf`), by value: the same list while they cut the same. */
export function useBoreHoles(side: HalfSide): readonly HoleCut[] {
  const bores = usePartBores((s) => s[side]);
  const frames = useHoleFrames((s) => s[side]);
  const key = JSON.stringify(boreHolesOf(bores, frames, side));
  return useMemo(() => JSON.parse(key) as HoleCut[], [key]);
}

/** A frame at `at` whose z is `normal`, its x `x` laid square to it (any square direction where `x` runs along it). */
function squareFrameAt(at: THREE.Vector3, normal: THREE.Vector3, x: THREE.Vector3): THREE.Matrix4 {
  const n = normal.clone().normalize();
  const u = x.clone().addScaledVector(n, -x.dot(n));
  if (u.lengthSq() < 1e-9) u.set(1, 0, 0).addScaledVector(n, -n.x);
  if (u.lengthSq() < 1e-9) u.set(0, 1, 0).addScaledVector(n, -n.y);
  u.normalize();
  return new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(n, u), n).setPosition(at);
}

/**
 * SNAP TO SURFACE on a bored part: the pose its face frame `pose` (the half's frame, its z out of its face, its origin
 * the dot) takes laid flush on `surface` as built, its turn about its own axis kept: on the plate, on the plate's top
 * as built where the line through the dot along `up` (the up of the key it rides) meets it (`plateSurfaceAlong`), its z
 * the plate's normal there; on a wall, at the point of the wall's outer face nearest the dot at the dot's height
 * (`wallPlaceOf`), its z the wall's outward normal there, as a wall hole's solid runs; on the base, on the base's face
 * under the dot (its underside; a part that `stands` on it, its inner face), its z straight down. `null` where the half
 * has not built that surface, or no top of the plate stands on that line.
 */
export function boreFlushPose(pose: THREE.Matrix4, surface: HoleSurface, frames: HalfHoleFrames, up: THREE.Vector3, stands: boolean): THREE.Matrix4 | null {
  const at = new THREE.Vector3().setFromMatrixPosition(pose);
  const x = new THREE.Vector3().setFromMatrixColumn(pose, 0);
  if (surface === 'plate') {
    const laid = frames.plate ? plateSurfaceAlong(frames.plate, at, up) : null;
    return laid ? squareFrameAt(laid.at, laid.normal, x) : null;
  }
  if (surface === 'base') {
    return frames.base ? squareFrameAt(new THREE.Vector3(at.x, at.y, stands ? frames.base.innerZ : frames.base.z), new THREE.Vector3(0, 0, -1), x) : null;
  }
  const wall = frames.wall;
  const place = wall ? wallPlaceOf(wall, { x: at.x, y: at.y, heightMm: at.z - wall.floorZ }) : null;
  return place ? squareFrameAt(new THREE.Vector3(place.at.x, place.at.y, at.z), new THREE.Vector3(place.out.x, place.out.y, 0), x) : null;
}
