/**
 * sculptedWalls.web.ts -- the web that ties a wall boss to the wall, both engines.
 *
 * Every boss stands through the plain ridge (`sculptedWalls.ridge.ts`; no pad round it), which fuses its foot
 * to the wall; the web gives it the height. Per boss, never per board:
 *   - one solid fills the space between the boss and the wall across the boss's full width: in plan the band between
 *     the two tangent lines from the boss's silhouette to the wall, on the straight line to the wall (the nearest
 *     point of the wall's inner face at the foot);
 *   - its foot is buried in the ridge, just over the boss's seat, and it stands full height to the boss's top face;
 *   - from the boss's top edge one 45-degree face runs up and out until it meets the wall above the boss: on a dactyl
 *     the leaning inner skin wherever it is, on a flat board the vertical or drafted face. It is looked for
 *     `WEB_CLIMB_SEARCH_MM` over the boss's top (a search horizon, past any stock wall);
 *   - it is all added material and unions with whatever it meets, reaching `WEB_FUSE_MM` into the wall and never nearer
 *     the outer face than `BOSS_OUTER_FACE_MARGIN_MM`, so it fuses and never breaks the outer face. The plate's
 *     underside is no keep-out: a 45 that reaches it unions into it;
 *   - a boss, its web or its 45 never comes within its clearance of a switch's keep-out box (`shell/shellKeepOut`): the
 *     floor stands deep enough, solved by each engine before its walls are built for good.
 * The flat engine reads its walls sliced over the boss's height and the search (`sliceShell`, each slice cut the first
 * time it is read), the web's region cut from the slices, the web built and cut to it (`webSolid`). The welled engine
 * reads its walls' own skins (`sculptedWalls.faces.ts`): the web laid out on their faces (`layOutWallWeb`) and built as
 * one loft whose far end stands in the wall at every height (`webLoft`), so a web that meets the wall is one body with
 * it by construction.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { RIDGE_CHAMFER_TOP_MM } from '../../enclosure/baseplateGenerator';
import { disposeAll, insideLoop, signedArea, toPolygons } from '../../shell/outline2d';
import { BOSS_OUTER_FACE_MARGIN_MM } from '../../shell/shellCavity';
import { faceLevelMm, type WallFaces } from './sculptedWalls.faces';
import { bossSeatOverBaseplateMm } from '../../enclosure/baseplateGenerator.columns';
import type { BaseplateColumn } from '../../../../data/baseplateStack';

/** How far over the boss's top the web's 45-degree face is looked for the wall, mm. */
const WEB_CLIMB_SEARCH_MM = 20;
/** How far the web reaches past the wall's inner face, mm: two line widths, so it fuses; the wall is
 * 3 mm thick, so it ends well inside it. */
const WEB_FUSE_MM = 0.8;
/** The web's foot stands this far over its boss's seat, mm, inside the ridge. */
const WEB_OVER_SEAT_MM = 0.05;
/** The walls are sliced this far apart, mm; each slice is the middle of one slab. */
const SLICE_STEP_MM = 0.5;
/** Facets of the offsets the region reads. */
const SEGMENTS = 16;
/** How many slabs (slice steps) tall a block of a region is. */
const BLOCK_SLABS = 3;
/** How far each block of a region reaches into the next, mm: blocks that only touch meet on float-rounded faces
 * and can come apart. */
const BLOCK_OVERLAP_MM = 0.01;
/** How far the web's plan footprint, which its region is cut to before the blocks are built, reaches past the web on
 * every side, mm: the cut's faces never coincide with the web's own. */
const FOOTPRINT_MARGIN_MM = 0.01;

/** One block of a region, `BLOCK_SLABS` slabs tall (the last as many as are left): between `z0` and `z1` over the
 * seat, the solid may fill `outline`. */
interface WebBlock {
  z0: number;
  z1: number;
  outline: Vec2[][];
}

export interface BossWeb {
  /** Plan direction from the boss's centre to the wall, radians, and the web's width across it (the boss's). */
  dirRad: number;
  widthMm: number;
  /** The web's length before its cut to the wall, mm (past the wall at every height and across its width). */
  reachMm: number;
  /** Over the seat: the boss's top, where the web's full height ends and its 45 starts; the radius it starts at
   * (the boss's top edge), mm. */
  topMm: number;
  climbFromMm: number;
  /** The cut the web takes, bottom up. */
  region: WebBlock[];
}

/** One slice of a shell: the region inside its outer face (every outer contour filled, so the cavity and
 * anything hanging in it count as inside), and the cavity (the filled region less the material) with its boundary,
 * the inner face. `z` is over the seat. */
interface ShellSlice {
  z: number;
  filled: CrossSection | null;
  cavity: CrossSection | null;
  cavityLoops: Vec2[][];
}

/** A shell to be sliced over a boss's height from its seat: slab `k` is `[k, k + 1]` steps over the seat, its slice in
 * the middle. A slice is cut, with its polygons, the first time it is read (`sliceAt`) and kept until the caller
 * disposes the whole (`disposeSlices`); the shell stays alive until then. */
interface ShellSlices {
  heightMm: number;
  /** How many slices the height holds. */
  count: number;
  /** How many have been cut so far, and what the cuts have cost, ms. */
  cut: number;
  cutMs: number;
  mf: ManifoldToplevel;
  shell: Manifold;
  seatZ: number;
  made: Array<ShellSlice | undefined>;
}

/** Over a boss's seat on `column`: where its web's foot stands (just over the seat, inside the ridge) and where the
 * ridge's chamfer meets the wall (its top), mm. */
export function webSpanOverSeat(column: BaseplateColumn): { fromMm: number; chamferTopMm: number } {
  return { fromMm: WEB_OVER_SEAT_MM, chamferTopMm: RIDGE_CHAMFER_TOP_MM - bossSeatOverBaseplateMm(column) };
}

/** How high over the seat a boss of height `bossHeightMm` has its shell sliced: its top and the 45's search. */
export const webSliceHeightMm = (bossHeightMm: number): number => bossHeightMm + WEB_CLIMB_SEARCH_MM;

/** `shell` to be sliced from `seatZ` over `heightMm` (see `ShellSlices`); nothing is cut yet. */
export function sliceShell(mf: ManifoldToplevel, shell: Manifold, seatZ: number, heightMm: number): ShellSlices {
  const count = Math.max(0, Math.ceil(heightMm / SLICE_STEP_MM));
  return { heightMm, count, cut: 0, cutMs: 0, mf, shell, seatZ, made: new Array<ShellSlice | undefined>(count).fill(undefined) };
}

/** Slice `k`'s height over the seat, mm. */
const sliceZ = (k: number): number => (k + 0.5) * SLICE_STEP_MM;

/** Slice `k` of `s`, cut the first time it is asked for. */
function sliceAt(s: ShellSlices, k: number): ShellSlice {
  const made = s.made[k];
  if (made) return made;
  const t0 = performance.now();
  const z = sliceZ(k);
  const cs = s.shell.slice(s.seatZ + z);
  try {
    const outers = toPolygons(cs).filter((p) => signedArea(p) > 0);
    const filled = outers.length ? s.mf.CrossSection.ofPolygons(outers, 'Positive') : null;
    const cavity = filled ? filled.subtract(cs) : null;
    const slice: ShellSlice = { z, filled, cavity, cavityLoops: cavity ? toPolygons(cavity) : [] };
    s.made[k] = slice;
    s.cut++;
    s.cutMs += performance.now() - t0;
    return slice;
  } finally {
    cs.delete();
  }
}

export function disposeSlices(s: ShellSlices): void {
  disposeAll(...s.made.flatMap((sl) => (sl ? [sl.filled, sl.cavity] : [])));
}

/** For the slabs `k0` to `k1`, the slices they read: each slab's own and its two neighbours' (the faces lean within a
 * slab). */
const nearOf = (s: ShellSlices, k0: number, k1: number): number[] =>
  Array.from({ length: k1 - k0 + 3 }, (_, i) => k0 - 1 + i).filter((j) => j >= 0 && j < s.count);
const slabTop = (s: ShellSlices, k: number): number =>
  (k === s.count - 1 ? Math.max((k + 1) * SLICE_STEP_MM, s.heightMm + 0.01) : (k + 1) * SLICE_STEP_MM);

/** A square window of half-side `half` round `c`. Caller owns it. */
function windowAt(mf: ManifoldToplevel, c: Vec2, half: number): CrossSection {
  const square = mf.CrossSection.square(2 * half, true);
  const win = square.translate([c[0], c[1]]);
  square.delete();
  return win;
}

/** The outer face at the slices `near`, intersected, within `win`, inset by the margin. Caller owns it. */
function insideOuter(s: ShellSlices, near: number[], win: CrossSection): CrossSection {
  let region: CrossSection = win.translate([0, 0]);
  for (const j of near) {
    const f = sliceAt(s, j).filled;
    const next: CrossSection = f ? region.intersect(f) : region.subtract(region);
    region.delete();
    region = next;
  }
  const inset = region.offset(-BOSS_OUTER_FACE_MARGIN_MM, 'Round', 2, SEGMENTS);
  region.delete();
  return inset;
}

/** The web's region at `c` up to `toMm` over the seat, in blocks of `BLOCK_SLABS` slabs (the last as many as are left).
 * A block's outline reads every slice its slabs read: the cavity of all of them united (the inner face leans within a
 * block) grown `WEB_FUSE_MM` into the wall, inside the outer face of all of them inset by the margin, within a window
 * that holds a web of length `reachMm`. */
function webRegion(mf: ManifoldToplevel, s: ShellSlices, c: Vec2, reachMm: number, toMm: number): WebBlock[] {
  const win = windowAt(mf, c, reachMm + 1);
  try {
    const slabCount = Math.min(s.count, Math.ceil(toMm / SLICE_STEP_MM));
    const blocks: WebBlock[] = [];
    for (let k0 = 0; k0 < slabCount; k0 += BLOCK_SLABS) {
      const k1 = Math.min(k0 + BLOCK_SLABS, slabCount) - 1;
      const z0 = k0 * SLICE_STEP_MM, z1 = slabTop(s, k1);
      const near = nearOf(s, k0, k1);
      const parts = near.flatMap((j) => {
        const cavity = sliceAt(s, j).cavity;
        return cavity ? [cavity.intersect(win)] : [];
      });
      if (!parts.length) { blocks.push({ z0, z1, outline: [] }); continue; }
      const cav = mf.CrossSection.union(parts);
      disposeAll(...parts);
      const grown = cav.offset(WEB_FUSE_MM, 'Round', 2, SEGMENTS);
      const inside = insideOuter(s, near, win);
      const region = grown.intersect(inside);
      const outline = toPolygons(region);
      disposeAll(cav, grown, inside, region);
      blocks.push({ z0, z1, outline });
    }
    return blocks;
  } finally {
    win.delete();
  }
}

/** A region's blocks as one solid, seated at `seatZ`, each block's outline cut to `within` first (the web's plan
 * footprint: what the web is cut to anyway, so the solid is the same at a fraction of the outline). Each block reaches
 * `BLOCK_OVERLAP_MM` into the next (blocks that only touch come apart). Caller owns it. */
function blocksSolid(mf: ManifoldToplevel, blocks: WebBlock[], seatZ: number, within: CrossSection): Manifold {
  const parts: Manifold[] = [];
  try {
    blocks.forEach((sl, k) => {
      if (!sl.outline.length) return;
      const whole = mf.CrossSection.ofPolygons(sl.outline, 'Positive');
      const cs = whole.intersect(within);
      whole.delete();
      if (cs.isEmpty()) { cs.delete(); return; }
      const ex = cs.extrude(sl.z1 - sl.z0 + (k < blocks.length - 1 ? BLOCK_OVERLAP_MM : 0));
      cs.delete();
      parts.push(ex.translate([0, 0, seatZ + sl.z0]));
      ex.delete();
    });
    return mf.Manifold.union(parts);
  } finally {
    disposeAll(...parts);
  }
}

/** Distance along the ray from `c` in direction `u` to the first crossing of any of `loops`, or Infinity. */
function rayToLoops(c: Vec2, u: Vec2, loops: Vec2[][]): number {
  let best = Infinity;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const den = u[0] * ey - u[1] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = a[0] - c[0], wy = a[1] - c[1];
      const t = (wx * ey - wy * ex) / den;
      const v = (wx * u[1] - wy * u[0]) / den;
      if (t > 1e-9 && v >= 0 && v <= 1 && t < best) best = t;
    }
  }
  return best;
}

/**
 * The web at a boss centre `c`, with its region. `toWallRad` is the plan angle of the straight line to the wall;
 * `footLoops` the wall's inner face at the foot, where the web meets it; `widthMm` the boss's width. `sliced` is the
 * walls' shell sliced from the seat (`webSliceHeightMm`): the slices from `chamferTopMm` to the boss's top `topMm` are
 * where the web's full height meets the wall, the ones over it where its 45 (leaving the boss's top edge at radius
 * `climbFromMm`) meets it, read on the line to the wall. Returns why there is none where the line finds no wall.
 */
export function layOutWeb(mf: ManifoldToplevel, sliced: ShellSlices, input: {
  c: Vec2;
  toWallRad: number;
  footLoops: Vec2[][];
  widthMm: number;
  chamferTopMm: number;
  topMm: number;
  climbFromMm: number;
}): BossWeb | string {
  const { c, toWallRad, topMm, climbFromMm, widthMm } = input;
  const u: Vec2 = [Math.cos(toWallRad), Math.sin(toWallRad)];
  const n: Vec2 = [-u[1], u[0]];
  const toWallMm = rayToLoops(c, u, input.footLoops);
  if (!Number.isFinite(toWallMm)) return 'its web finds no wall along the line to the wall';
  // The farthest the wall stands along the band, over the web's full height, on the line and its two edges.
  const lines: Vec2[] = [0, widthMm / 2, -widthMm / 2].map((off) => [c[0] + n[0] * off, c[1] + n[1] * off] as Vec2);
  let far = toWallMm;
  for (let k = 0; k < sliced.count; k++) {
    const z = sliceZ(k);
    if (z < input.chamferTopMm || z > topMm) continue;
    const sl = sliceAt(sliced, k);
    for (const p of lines) {
      const d = rayToLoops(p, u, sl.cavityLoops);
      if (Number.isFinite(d)) far = Math.max(far, d);
    }
  }
  // The 45 meets the wall at the first slice over the top where it has reached the inner face on the line, or
  // where its start at the boss's top edge already stands in the wall (a skin leaning over the boss).
  let climbMeetMm: number | null = null;
  const p0: Vec2 = [c[0] + u[0] * climbFromMm, c[1] + u[1] * climbFromMm];
  for (let k = 0; k < sliced.count; k++) {
    if (sliceZ(k) <= topMm) continue;
    const sl = sliceAt(sliced, k);
    const inCavity = sl.cavityLoops.reduce((acc, l) => (insideLoop(l, p0) ? !acc : acc), false);
    const d = inCavity ? climbFromMm + rayToLoops(p0, u, sl.cavityLoops) : climbFromMm;
    if (Number.isFinite(d) && d <= climbFromMm + (sl.z - topMm)) { climbMeetMm = sl.z; far = Math.max(far, d); break; }
  }
  if (climbMeetMm === null) far = Math.max(far, climbFromMm + WEB_CLIMB_SEARCH_MM);
  const reachMm = far + WEB_FUSE_MM + 1;
  const region = webRegion(mf, sliced, c, Math.hypot(reachMm, widthMm / 2), topMm + reachMm - climbFromMm + SLICE_STEP_MM);
  return { dirRad: toWallRad, widthMm, reachMm, topMm, climbFromMm, region };
}

/** The web, uncut, as a solid: in its vertical plane (s along the line from the boss's centre, z over the seat) the
 * full height from `fromMm` to the boss's top, and over it the 45 from the boss's top edge out to the reach;
 * `widthMm` across. Caller owns it. */
function webPrism(mf: ManifoldToplevel, web: BossWeb, c: Vec2, seatZ: number, fromMm: number): Manifold {
  const { topMm: H, climbFromMm: s0, reachMm: R } = web;
  const profile: Vec2[] = R > s0
    ? [[0, fromMm], [R, fromMm], [R, H + R - s0], [s0, H], [0, H]]
    : [[0, fromMm], [R, fromMm], [R, H], [0, H]];
  const cs = mf.CrossSection.ofPolygons([profile], 'Positive');
  const ex = cs.extrude(web.widthMm);
  cs.delete();
  const centred = ex.translate([0, 0, -web.widthMm / 2]);
  ex.delete();
  const upright = centred.rotate([90, 0, 0]);
  centred.delete();
  const turned = upright.rotate([0, 0, (web.dirRad * 180) / Math.PI]);
  upright.delete();
  const placed = turned.translate([c[0], c[1], seatZ]);
  turned.delete();
  return placed;
}

/** The web's plan footprint (the prism's: `reachMm` along the line from the boss's centre, `widthMm` across), grown
 * `FOOTPRINT_MARGIN_MM` all round. Caller owns it. */
function webFootprint(mf: ManifoldToplevel, web: BossWeb, c: Vec2): CrossSection {
  const u: Vec2 = [Math.cos(web.dirRad), Math.sin(web.dirRad)];
  const n: Vec2 = [-u[1], u[0]];
  const w = web.widthMm / 2 + FOOTPRINT_MARGIN_MM;
  const at = (s: number, t: number): Vec2 => [c[0] + u[0] * s + n[0] * t, c[1] + u[1] * s + n[1] * t];
  const s0 = -FOOTPRINT_MARGIN_MM, s1 = web.reachMm + FOOTPRINT_MARGIN_MM;
  return mf.CrossSection.ofPolygons([[at(s0, -w), at(s1, -w), at(s1, w), at(s0, w)]], 'Positive');
}

/** A boss's web cut to its region, as one solid, from `fromMm` over the seat `seatZ`. Caller owns it. */
export function webSolid(mf: ManifoldToplevel, web: BossWeb, c: Vec2, seatZ: number, fromMm: number): Manifold {
  const footprint = webFootprint(mf, web, c);
  const prism = webPrism(mf, web, c, seatZ, fromMm);
  const region = blocksSolid(mf, web.region, seatZ, footprint);
  try {
    return mf.Manifold.intersection(prism, region);
  } finally {
    disposeAll(footprint, prism, region);
  }
}

/** The loft's least run along the line at any height, mm: where the wall already stands at the web's near end. */
const LOFT_LEAST_MM = 0.05;
/** The web's flat top over the column (from the boss's centre to its top edge) stands this tall before its 45 starts,
 * mm: a face of the loft, never a zero-height one. */
const LOFT_TOP_STEP_MM = 0.05;

/** A welled boss's web as laid out on the walls' faces (`layOutWallWeb`), in plan numbers. */
export interface WallBossWeb {
  /** Plan direction from the boss's centre to the wall, radians, and the web's width across it (the boss's). */
  dirRad: number;
  widthMm: number;
  /** From the boss's centre to the wall's inner face along the line, at the foot, mm. */
  toWallMm: number;
  /** Over the seat: where the 45 meets the wall's inner face on the line, mm. */
  climbMeetMm: number;
}

/** One height of a web's loft: over the seat, where the web starts along the line from the boss's centre (the centre
 * under its top, the 45 over it), and where it ends on the line's two edges and on the line itself, in that order
 * across, mm. */
export interface WebLoftLevel {
  z: number;
  near: number;
  far: [number, number, number];
}

/**
 * The web of a welled boss at `c`, laid out on `faces` (the walls' faces over the boss's seat, `sculptedWalls.faces.ts`).
 * `toWallRad` is the plan angle of the straight line to the wall, `footLoop` the wall's inner face at the foot, where
 * the web meets it; `widthMm` the boss's width; `fromMm` the web's foot over the seat; `topMm` the boss's top over the
 * seat, where the 45 leaves the boss's top edge at radius `climbFromMm`.
 *
 * At each height the web runs from its near end to the inner face on the line and on its two edges, `WEB_FUSE_MM` into
 * the wall and never nearer the outer face than `BOSS_OUTER_FACE_MARGIN_MM`; over the boss's top it climbs at 45
 * degrees until it meets the inner face on the line, read at every `FACE_STEP_MM` over the top within
 * `WEB_CLIMB_SEARCH_MM`. Its levels are the loft's (`webLoft`). Returns why there is none where the line finds no
 * wall at the foot, or the 45 meets none.
 */
export function layOutWallWeb(faces: WallFaces, input: {
  c: Vec2;
  toWallRad: number;
  footLoop: Vec2[];
  widthMm: number;
  fromMm: number;
  topMm: number;
  climbFromMm: number;
}): { web: WallBossWeb; levels: WebLoftLevel[] } | string {
  const { c, toWallRad, widthMm, fromMm, topMm, climbFromMm } = input;
  const u: Vec2 = [Math.cos(toWallRad), Math.sin(toWallRad)];
  const n: Vec2 = [-u[1], u[0]];
  const toWallMm = rayToLoops(c, u, [input.footLoop]);
  if (!Number.isFinite(toWallMm)) return 'its web finds no wall along the line to the wall';
  const half = widthMm / 2;
  const origins: Vec2[] = [-half, 0, half].map((t) => [c[0] + n[0] * t, c[1] + n[1] * t] as Vec2);
  /** Along the line from `p` at height `z`: to the inner face (0 where `p` already stands in the wall) and to the outer. */
  const along = (p: Vec2, z: number): { inner: number; outer: number } => {
    const inner = faces.inner(z), outer = faces.outer(z);
    return {
      inner: insideLoop(inner, p) ? rayToLoops(p, u, [inner]) : 0,
      outer: insideLoop(outer, p) ? rayToLoops(p, u, [outer]) : 0,
    };
  };
  const levelAt = (z: number, near: number): WebLoftLevel => {
    const reads = origins.map((p) => along(p, z));
    const onLine = reads[1].inner;
    const ends = reads.map((r) => {
      const inner = Number.isFinite(r.inner) ? r.inner : onLine;
      const cap = Number.isFinite(r.outer) ? r.outer - BOSS_OUTER_FACE_MARGIN_MM : Infinity;
      return Math.max(near + LOFT_LEAST_MM, Math.min(inner + WEB_FUSE_MM, cap));
    });
    return { z, near, far: [ends[0], ends[1], ends[2]] };
  };
  const levels: WebLoftLevel[] = [levelAt(fromMm, 0)];
  for (let k = 0; faceLevelMm(k) < topMm; k++) if (faceLevelMm(k) > fromMm) levels.push(levelAt(faceLevelMm(k), 0));
  levels.push(levelAt(topMm, 0));
  // The 45 meets the wall at the first height over the top where it has reached the inner face on the line, or where
  // its start at the boss's top edge already stands in the wall (a skin leaning over the boss).
  const p0: Vec2 = [c[0] + u[0] * climbFromMm, c[1] + u[1] * climbFromMm];
  const meets = (z: number): boolean => {
    const inner = faces.inner(z);
    const d = insideLoop(inner, p0) ? climbFromMm + rayToLoops(p0, u, [inner]) : climbFromMm;
    return Number.isFinite(d) && d <= climbFromMm + (z - topMm);
  };
  const climbAt = (z: number): WebLoftLevel => levelAt(z, climbFromMm + (z - topMm));
  let climbMeetMm: number | null = null;
  const first = topMm + LOFT_TOP_STEP_MM;
  levels.push(climbAt(first));
  if (meets(first)) climbMeetMm = first;
  for (let k = 0; climbMeetMm === null && faceLevelMm(k) <= topMm + WEB_CLIMB_SEARCH_MM; k++) {
    const z = faceLevelMm(k);
    if (z <= first) continue;
    levels.push(climbAt(z));
    if (meets(z)) climbMeetMm = z;
  }
  if (climbMeetMm === null) return 'its web finds no wall over the boss';
  return { web: { dirRad: toWallRad, widthMm, toWallMm, climbMeetMm }, levels };
}

/** The web as one loft over `levels` (`layOutWallWeb`), the boss's centre at `c` and its seat at `seatZ`: at each level
 * a pentagon across the web's width, from its near end to its far ends on the line's two edges and on the line, each
 * level joined to the next by its sides, the lowest and the highest capped. A closed solid by construction; the caller
 * owns it. */
export function webLoft(mf: ManifoldToplevel, levels: readonly WebLoftLevel[], c: Vec2, dirRad: number, widthMm: number, seatZ: number): Manifold {
  const u: Vec2 = [Math.cos(dirRad), Math.sin(dirRad)];
  const n: Vec2 = [-u[1], u[0]];
  const half = widthMm / 2;
  const verts: number[] = [];
  for (const l of levels) {
    // Counter-clockwise from above: the near end's edge, out along it, across the far end, back along the other edge.
    const ring: Vec2[] = [[l.near, -half], [l.far[0], -half], [l.far[1], 0], [l.far[2], half], [l.near, half]];
    for (const [s, t] of ring) verts.push(c[0] + u[0] * s + n[0] * t, c[1] + u[1] * s + n[1] * t, seatZ + l.z);
  }
  const tris: number[] = [];
  const RING = 5;
  for (let i = 0; i + 1 < levels.length; i++) {
    for (let j = 0; j < RING; j++) {
      const a = RING * i + j, b = RING * i + ((j + 1) % RING);
      tris.push(a, b, b + RING, a, b + RING, a + RING);
    }
  }
  // The caps, fanned from the far end on the line: every triangle of the fan is counter-clockwise whatever the far
  // ends' depths, since each stands past the near end.
  const top = RING * (levels.length - 1);
  tris.push(2, 1, 0, 2, 0, 4, 2, 4, 3);
  tris.push(top + 2, top + 3, top + 4, top + 2, top + 4, top, top + 2, top, top + 1);
  return new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(tris) }));
}
