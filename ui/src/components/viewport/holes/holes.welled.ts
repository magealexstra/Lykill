/**
 * holes.welled.ts -- THE CUTTER on a welled half: where a wall hole stands on the welled walls, the plate's and the
 * walls' cut, the plan boxes the screw rule keeps its bosses off, and the half's surfaces for the dots.
 *
 * A WELLED WALL leans and bows: its outer face at a height is the loop the outer skin's columns draw there
 * (`skinLoopAt`). A wall hole stands at the point of that loop nearest its plan point, at its height over the floor; its
 * solid runs along the wall's outward normal there from past the inner skin to past the outer skin, both skins read
 * over the hole's whole height, so a leaning wall is cut clean through (`welledWallHoleAt`).
 * A PLATE HOLE is the upright prism of its loop over the height the plate stands at inside it (`plateHoleCutter`), so it
 * cuts the plate's own body and the cavity just under it. A PART'S BORE in the plate (`HoleCut.normal`, a heat
 * insert's) is the prism of its circle along the plate's normal at its dot, down as far as its insert's hole is deep
 * (`HoleCut.cavity`): blind, and through where the plate is thinner. A bore in a wall runs in from the outer face that deep
 * (`wallHoleSolid`).
 * THE CUT (`welledWallsLessHoles`) is made on the walls' solid, the plate's remainder with it, before the parts' sleeves
 * are cut and joined and before the bosses are placed: a sleeve, a boss, a part or a socket standing in a hole's circle
 * joins after and is left whole. The plate as a part (`platePartLessHoles`) takes the same plate cut. The wall holes
 * join the parts' boxes in what the bosses keep off (`welledWallHoleKeepOuts`), so the screw rule's taken spans carry
 * them.
 *
 * Pure geometry: no store, no React. Everything in one frame (the build frame).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { PlacedBody } from '../mountToWall/mountToWall.box';
import { ownOf, wallsSolidWithRuns } from '../mountToWall/mountToWall.sleeve';
import {
  holeLoop, holeNameOf, planHoleCuts, skinLoopAt, uprightHoleSolid, wallHoleKeepOut, wallHolePlace, wallHoleSolid,
  type HoleCut, type PlateSurfaceGrid, type WallColumns, type WallHoleFrame, type WallHolePlace,
} from './holes.cut';
import type { HalfHoleFrames } from './holes.frames';
import { mirrorPointX } from '../shell/outline2d';
import { arraysOfSolid, copyArrays, solidFromArrays } from '../manifold';

type P = { x: number; y: number };

/** A mesh as the welled builders hand it on. */
interface MeshArrays {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** A welled wall's two faces, each its columns from the plate's edge down. */
export interface WelledSkins {
  outer: WallColumns;
  inner: WallColumns;
}

/** The heights over a hole's span its wall is read at, foot to top. */
const SPAN_SAMPLES = 5;

/** How far a plate hole's prism runs past the plate's lowest and highest point inside it, mm. */
const PLATE_OVERRUN_MM = 0.5;

/** A wall hole placed on a welled wall: its place and the frame its solid is cut with (`wallThicknessMm`: how far in the
 * inner skin stands; `leanMm`: how far out the outer skin stands, over the hole's span). */
interface WelledWallHole {
  hole: HoleCut;
  place: WallHolePlace;
  frame: WallHoleFrame;
}

/** `hole` on the welled wall of `skins` over `floorZ` (see the header); `null` where the wall has no face. */
function welledWallHoleAt(skins: WelledSkins, floorZ: number, hole: HoleCut): WelledWallHole | null {
  const z = floorZ + (hole.heightMm ?? 0);
  const place = wallHolePlace(skinLoopAt(skins.outer, z), hole);
  if (!place) return null;
  const r = hole.sizeMm / 2;
  const across = (columns: WallColumns, zi: number): number | null => {
    const q = wallHolePlace(skinLoopAt(columns, zi), place.at);
    return q ? (q.at.x - place.at.x) * place.out.x + (q.at.y - place.at.y) * place.out.y : null;
  };
  let leanMm = 0, inMm = 0;
  for (let i = 0; i < SPAN_SAMPLES; i++) {
    const zi = z - r + (2 * r * i) / (SPAN_SAMPLES - 1);
    leanMm = Math.max(leanMm, across(skins.outer, zi) ?? 0);
    inMm = Math.max(inMm, -(across(skins.inner, zi) ?? 0));
  }
  return { hole, place, frame: { floorZ, wallThicknessMm: inMm, leanMm } };
}

/** The boxes the bosses keep off for the wall holes `holes` (each its plan box across the wall, over the hole's span),
 * named for the screw rule's line. */
export function welledWallHoleKeepOuts(
  skins: WelledSkins, floorZ: number, holes: readonly HoleCut[],
): (PlacedBody & { name: string; partId?: string })[] {
  return holes.flatMap((h) => {
    const at = welledWallHoleAt(skins, floorZ, h);
    if (!at) return [];
    const z = floorZ + (h.heightMm ?? 0), r = h.sizeMm / 2;
    return [{ name: holeNameOf(h), ...(h.partId ? { partId: h.partId } : {}), polygon: wallHoleKeepOut(h, at.place, at.frame), zMin: z - r, zMax: z + r }];
  });
}

/** The run of plate hole `h`: upright for a Cutter's hole, its prism from `t0` to `t1` in z; for a bore that carries the
 * plate's normal (`HoleCut.normal`), along that normal from its dot, `t0` to `t1` from the dot. The caller owns it. */
function plateHolePrism(mf: ManifoldToplevel, h: HoleCut, loop: readonly P[], t0: number, t1: number): Manifold {
  if (!h.normal || h.z === undefined) return uprightHoleSolid(mf, loop, t0, t1);
  const n = new THREE.Vector3(...h.normal).normalize();
  const u = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x);
  if (u.lengthSq() < 1e-9) u.set(0, 1, 0).addScaledVector(n, -n.y);
  u.normalize();
  const prism = uprightHoleSolid(mf, holeLoop(h.shape, h.sizeMm, 0, 0), t0, t1);
  try {
    const m = new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(n, u), n).setPosition(h.x, h.y, h.z);
    return prism.transform(Array.from(m.elements) as unknown as Mat4);
  } finally {
    prism.delete();
  }
}

/** How far `inside` (the plate within a hole's run) reaches along the run of `h` (`plateHolePrism`): its z range, or for a
 * bore along the plate's normal its range along that normal from the dot. */
function runSpanOf(inside: Manifold, h: HoleCut): [number, number] {
  if (!h.normal || h.z === undefined) {
    const box = inside.boundingBox();
    return [box.min[2], box.max[2]];
  }
  const n = new THREE.Vector3(...h.normal).normalize();
  const v = inside.getMesh().vertProperties;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i + 2 < v.length; i += 3) {
    const t = (v[i] - h.x) * n.x + (v[i + 1] - h.y) * n.y + (v[i + 2] - h.z) * n.z;
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return [lo, hi];
}

/** The plate holes' prisms, one solid (see the header), with each hole's loop; `null` with none that meets the plate.
 * The caller owns the solid. */
function plateHoleCutter(mf: ManifoldToplevel, plateMesh: MeshArrays, holes: readonly HoleCut[]): { cutter: Manifold; loops: P[][] } | null {
  if (holes.length === 0) return null;
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  try {
    const plate = keep(solidFromArrays(mf, plateMesh));
    const box = plate.boundingBox();
    // A run long enough to cross the whole plate from any dot: the plate's diagonal past its farthest corner.
    const reach = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) + 1;
    const prisms: Manifold[] = [];
    const loops: P[][] = [];
    const cuts = planHoleCuts(holes);
    for (let i = 0; i < holes.length; i++) {
      const h = holes[i], { loop } = cuts[i];
      const far = h.normal && h.z !== undefined ? reach + Math.hypot(h.x - (box.min[0] + box.max[0]) / 2, h.y - (box.min[1] + box.max[1]) / 2, h.z - (box.min[2] + box.max[2]) / 2) : null;
      const inside = keep(plate.intersect(keep(far === null ? plateHolePrism(mf, h, loop, box.min[2] - 1, box.max[2] + 1) : plateHolePrism(mf, h, loop, -far, far))));
      if (inside.isEmpty()) continue;
      const [lo, hi] = runSpanOf(inside, h);
      // A blind bore (`HoleCut.cavity`) runs from its dot down its cavity's depth along the normal, not through the plate.
      if (h.cavity && far === null) throw new Error(`${holeNameOf(h)} is blind but carries no plate normal: its depth cannot be cut along one`);
      prisms.push(keep(h.cavity
        ? plateHolePrism(mf, h, loop, -h.cavity.depthMm, PLATE_OVERRUN_MM)
        : plateHolePrism(mf, h, loop, lo - PLATE_OVERRUN_MM, hi + PLATE_OVERRUN_MM)));
      loops.push(loop);
    }
    if (prisms.length === 0) return null;
    return { cutter: mf.Manifold.union(prisms).asOriginal(), loops };
  } finally {
    for (const m of handles) m.delete();
  }
}

/** The plate alone (`plateMesh`, a closed solid) less its plate holes; `plateMesh` itself with none that meets it. */
export function platePartLessHoles(mf: ManifoldToplevel, plateMesh: MeshArrays, holes: readonly HoleCut[]): MeshArrays {
  const cut = plateHoleCutter(mf, plateMesh, holes);
  if (!cut) return plateMesh;
  const plate = solidFromArrays(mf, plateMesh);
  const less = plate.subtract(cut.cutter);
  try {
    return arraysOfSolid(less);
  } finally {
    for (const m of [plate, less, cut.cutter]) m.delete();
  }
}

/** The welled walls less the half's holes: the closed solid and the walls' own triangles, and the genus the holes add. */
export interface WelledHoledWalls {
  mesh: MeshArrays;
  ownMesh: MeshArrays;
  genusAdded: number;
  /** The cutters subtracted (each wall hole's, and the plate holes' as one), closed solids in the walls' frame: what
   * the thin-wall check leaves the edges of alone. */
  cuts: MeshArrays[];
  log: string[];
}

/**
 * THE CUT (see the header): `walls` (the walls' solid with the plate's remainder, and the walls' own triangles) less the
 * wall holes and the plate holes of `holes`. The plate holes' faces stay out of the walls' own triangles (the plate part
 * draws its own). The genus the holes add is read off the cut itself (the cut solid's genus less the solid's): a hole
 * that tunnels through adds one, a hole at an edge or over another opening adds none, however the plate leans round it.
 */
export function welledWallsLessHoles(input: {
  mf: ManifoldToplevel;
  walls: { mesh: MeshArrays; ownMesh: MeshArrays; skins: WelledSkins; floorZ: number };
  plateMesh: MeshArrays;
  holes: readonly HoleCut[];
}): WelledHoledWalls {
  const { mf, walls } = input;
  const t0 = performance.now();
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  try {
    const placed = input.holes.filter((h) => h.surface === 'wall').flatMap((h) => welledWallHoleAt(walls.skins, walls.floorZ, h) ?? []);
    const wallCutters = placed.map((w) => keep(wallHoleSolid(mf, w.hole, w.place, w.frame)));
    const plate = plateHoleCutter(mf, input.plateMesh, input.holes.filter((h) => h.surface === 'plate'));
    if (plate) keep(plate.cutter);
    if (wallCutters.length === 0 && !plate) return { mesh: walls.mesh, ownMesh: walls.ownMesh, genusAdded: 0, cuts: [], log: ['holes: none meets the plate or the walls'] };
    const first = mf.Manifold.reserveIDs(2);
    const ids = { own: first, plate: first + 1 };
    const solid = keep(wallsSolidWithRuns(mf, walls.mesh, walls.ownMesh, ids));
    const cut = keep(mf.Manifold.difference([solid, ...wallCutters, ...(plate ? [plate.cutter] : [])]));
    const full = cut.getMesh();
    const ownMesh = ownOf(full, ids.plate, ...(plate ? [plate.cutter.originalID()] : []));
    const genusAdded = cut.genus() - solid.genus();
    const cuts = [...wallCutters, ...(plate ? [plate.cutter] : [])].map((m) => {
      return arraysOfSolid(m);
    });
    return {
      mesh: copyArrays(full),
      ownMesh,
      genusAdded,
      cuts,
      log: [`holes: ${placed.length} wall hole${placed.length === 1 ? '' : 's'} and ${plate?.loops.length ?? 0} plate hole${plate?.loops.length === 1 ? '' : 's'} cut from the walls and the plate before the sleeves and the bosses, adding ${genusAdded} to the genus; ${(performance.now() - t0).toFixed(1)} ms`],
    };
  } finally {
    for (const m of handles) m.delete();
  }
}

/** The step of the plate's top as built (`plateTopGridOf`), mm. */
const PLATE_TOP_STEP_MM = 1;

/** The least up a face of the plate takes to be its top (`plateTopGridOf`): the z of its unit normal. */
const PLATE_TOP_MIN_UP = 0.25;

/** The tops read, by the plate mesh they were read off (a plate the stage cache hands back is read once). */
const plateTops = new WeakMap<MeshArrays, PlateSurfaceGrid | null>();

/**
 * THE PLATE'S TOP AS BUILT (`PlateSurfaceGrid`, read by `plateSurfaceAlong`): over each point of a grid on the plan of
 * `mesh` (the plate with its placeholders in, before any hole), the height of the highest of its faces that faces up
 * over the point (its unit normal's z at least `PLATE_TOP_MIN_UP`), so a bore's dot lands on the web as built between
 * keys; `null` where none does. `null` for a mesh with no face.
 */
function plateTopGridOf(mesh: MeshArrays): PlateSurfaceGrid | null {
  const known = plateTops.get(mesh);
  if (known !== undefined) return known;
  const v = mesh.vertProperties, t = mesh.triVerts;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i + 2 < v.length; i += 3) {
    minX = Math.min(minX, v[i]); maxX = Math.max(maxX, v[i]);
    minY = Math.min(minY, v[i + 1]); maxY = Math.max(maxY, v[i + 1]);
  }
  if (t.length < 3 || !Number.isFinite(minX)) {
    plateTops.set(mesh, null);
    return null;
  }
  const step = PLATE_TOP_STEP_MM;
  const x0 = Math.floor(minX / step) * step, y0 = Math.floor(minY / step) * step;
  const nx = Math.floor((maxX - x0) / step) + 2, ny = Math.floor((maxY - y0) / step) + 2;
  const top = new Float64Array(nx * ny).fill(-Infinity);
  for (let f = 0; f + 2 < t.length; f += 3) {
    const a = 3 * t[f], b = 3 * t[f + 1], c = 3 * t[f + 2];
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
    const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    const nx3 = uy * wz - uz * wy, ny3 = uz * wx - ux * wz, nz3 = ux * wy - uy * wx;
    const len = Math.hypot(nx3, ny3, nz3);
    if (len < 1e-12 || nz3 / len < PLATE_TOP_MIN_UP) continue;
    // The grid points inside the face in plan, each at the face's height there.
    const i0 = Math.ceil((Math.min(v[a], v[b], v[c]) - x0) / step), i1 = Math.floor((Math.max(v[a], v[b], v[c]) - x0) / step);
    const j0 = Math.ceil((Math.min(v[a + 1], v[b + 1], v[c + 1]) - y0) / step), j1 = Math.floor((Math.max(v[a + 1], v[b + 1], v[c + 1]) - y0) / step);
    for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++) {
      for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
        const px = x0 + i * step - v[a], py = y0 + j * step - v[a + 1];
        // Barycentric in plan: p = s u + r w.
        const s = (px * wy - py * wx) / (ux * wy - uy * wx);
        const r = (ux * py - uy * px) / (ux * wy - uy * wx);
        if (s < -1e-9 || r < -1e-9 || s + r > 1 + 1e-9) continue;
        const k = j * nx + i;
        top[k] = Math.max(top[k], v[a + 2] + s * uz + r * wz);
      }
    }
  }
  const grid: PlateSurfaceGrid = {
    x0, y0, stepMm: step, nx, ny, z: Array.from(top, (z) => (Number.isFinite(z) ? Math.round(z * 1000) / 1000 : null)),
  };
  plateTops.set(mesh, grid);
  return grid;
}

/** `grid` reflected in x (`mirrorHoleFramesX`). */
function mirrorGridX(grid: PlateSurfaceGrid): PlateSurfaceGrid {
  const z = Array.from({ length: grid.nx * grid.ny }, (_, k) => grid.z[Math.floor(k / grid.nx) * grid.nx + grid.nx - 1 - (k % grid.nx)]);
  return { ...grid, x0: -(grid.x0 + (grid.nx - 1) * grid.stepMm), z };
}

/** A welled half's surfaces for the dots (`holes.frames.ts`): the plate's outline at its highest point with its top as
 * built (`plateTopGridOf`), the wall's outer loop at the floor with its outer face's columns and what the bosses keep
 * off (`keepOuts`: each part's box, each sleeve, each wall hole, in plan), and in the baseplate mode the base on the
 * lip's inner ring (the wall's inner face) at the floor, its inner face the lip's baseplate top. */
export function welledHoleFrames(
  plate: { perimeter: readonly { top: readonly number[] }[]; mesh: MeshArrays },
  walls: {
    outline: readonly (readonly number[])[]; floorZ: number; skins: WelledSkins;
    lip: { innerRing: readonly (readonly number[])[]; baseplateTopZ: number } | null;
    keepOuts: readonly { name: string; partId?: string; polygon: readonly P[] }[];
  } | null,
  thicknessMm: number,
): HalfHoleFrames {
  const tops = plate.perimeter.map((p) => p.top);
  const surface = tops.length >= 3 ? plateTopGridOf(plate.mesh) : null;
  const plateFrame = tops.length >= 3
    ? { z: Math.max(...tops.map((t) => t[2])), outline: tops.map((t) => ({ x: t[0], y: t[1] })), ...(surface ? { surface } : {}) }
    : null;
  if (!walls) return { plate: plateFrame, wall: null, base: null };
  const columnTops = walls.skins.outer.flatMap((c) => (c[0] ? [c[0][2]] : []));
  const r2 = (v: number): number => Math.round(v * 100) / 100;
  return {
    plate: plateFrame,
    wall: walls.outline.length >= 3 && columnTops.length > 0 ? {
      loop: walls.outline.map((p) => ({ x: p[0], y: p[1] })),
      floorZ: walls.floorZ,
      topZ: Math.max(...columnTops),
      wallThicknessMm: thicknessMm,
      leanMm: 0,
      columns: walls.skins.outer.map((c) => c.map((p) => [r2(p[0]), r2(p[1]), r2(p[2])])),
      keepOuts: walls.keepOuts.map((k) => ({ name: k.name, ...(k.partId ? { partId: k.partId } : {}), plan: k.polygon.map((p) => ({ x: r2(p.x), y: r2(p.y) })) })),
    } : null,
    base: walls.lip && walls.lip.innerRing.length >= 3
      ? { z: walls.floorZ, innerZ: walls.lip.baseplateTopZ, outline: walls.lip.innerRing.map((p) => ({ x: p[0], y: p[1] })) } : null,
  };
}

/** `frames` reflected in x (a right half's build frame and its own). */
export function mirrorHoleFramesX(frames: HalfHoleFrames): HalfHoleFrames {
  const mx = (points: readonly P[]): P[] => points.map(mirrorPointX);
  const { plate, wall, base } = frames;
  return {
    plate: plate && { ...plate, outline: mx(plate.outline), ...(plate.surface ? { surface: mirrorGridX(plate.surface) } : {}) },
    wall: wall && {
      ...wall, loop: mx(wall.loop),
      ...(wall.columns ? { columns: wall.columns.map((c) => c.map((p) => [-p[0], p[1], p[2]])) } : {}),
      ...(wall.keepOuts ? { keepOuts: wall.keepOuts.map((k) => ({ ...k, plan: mx(k.plan) })) } : {}),
    },
    base: base && { ...base, outline: mx(base.outline) },
  };
}
