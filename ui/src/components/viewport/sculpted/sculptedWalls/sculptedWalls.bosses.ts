/**
 * sculptedWalls.bosses.ts -- the baseplate mode's screw bosses on the inner wall: where they go, whether each one is
 * valid, and fusing them into the shell.
 *
 * The rules, per boss, never per board:
 *   - the boss is a full round at its full diameter from foot to top, never cut or flattened (the insert needs
 *     its plastic all round): the catalog's heat-set boss (`resolveScrewHardware(size)`), a plain
 *     column as tall as the insert hole plus `CAVITY_END_CLEARANCE_MM`, flat on top, no draft. Its length never
 *     changes; it stands over the baseplate's slab, its seat the boss's box on its attachment face over the slab's top
 *     (`bossSeatOverBaseplateMm`): the baseplate has no column, the walls refuse a slab that would need one
 *     (`sculptedWalls.ridge.ts`);
 *   - it stands through the plain ridge: its disc cuts across the ridge's inner face and
 *     unions with the ridge and the wall behind it; nothing is cut from the ridge under it;
 *   - the web ties it to the wall (`sculptedWalls.web.ts`): one loft across its width (the column's across its flats)
 *     from its seat to its top face, and from its top edge a 45-degree face up to the wall above it, its far
 *     end in the wall at every height. All added material, one body with the wall by construction. A boss whose 45
 *     meets no wall is not placed there.
 * THE PLACE is the screw rule's anchor taken in to the head rule (`headRuleAxisMm`: the head's edge
 * `HEAD_TO_BASEPLATE_EDGE_MM` from the baseplate's edge, which stands `BASEPLATE_SLIP_MM` in from the wall's inner face;
 * M2 counterbored 4.11 mm from the inner face, 2.11 inside the ridge's face), decided by plan numbers alone. It stands
 * at the wall, never in the well (its centre inside the ridge ring, its circle plus `RIDGE_OUT_MM` reaching past the
 * ridge's face by `BOSS_WALL_MIN_OVERLAP_MM`), its box off every part's parent box and every sleeve (`BossKeepOut`; a
 * mount's arms may meet it), and FOUR COMPARISONS decide it, each read off the walls' own skins and the plate's mesh,
 * never a sliced mesh or a solid built to find out (`sculptedWalls.faces.ts`):
 *   1. THE EXTERIOR CLEARANCE: the catalog's (`exteriorClearanceMm`, M2 2.5, M3 3.5) from the insert hole to the
 *      wall's outer face at every height of the boss (`FACE_STEP_MM` apart; on a leaning wall the boss's top governs,
 *      so it never comes through the wall);
 *   2. THE PLATE: its underside over the column's footprint grown by `PLATE_CLEARANCE_MM` stands that much over the
 *      column's top (a boss touching the plate as well as the wall would close a loop);
 *   3. THE KEYS: the boss, its web and its 45 keep `KEEP_OUT_CLEARANCE_MM` under every key's keep-out on the floor these
 *      walls stand on (the plan gate and the height subtraction, `sculptedShell.storedHeight.ts`, which solved the floor
 *      before the walls from the same places);
 *   4. no other boss within a boss diameter.
 * The web's 45 meeting the wall is the layout's own answer (`layOutWallWeb`). THE SLIDE is the fallback only, run where
 * a comparison fails: inward at the place's own arc (`DEPTH_STEP_MM` steps to the overlap's guard), then along the ring
 * in `SLIDE_STEP_MM` steps both ways, up to half the spacing between bosses, the same depths at each place; the first
 * valid position wins. Each kept boss is built once, its column and its web's loft.
 *   - THE BOSS'S BOX (`BOSS_BOX_MM`): its column offset by the box's side in plan and in height over its top, and by its
 *     attachment face's under its seat (a screw boss's 1, a magnet boss's 0); it keeps that box off every part's
 *     parent box and every cutter's hole and moves in plan only.
 * Screw size: `baseplateScrewSize`, the baseplate joint's. Positions: the screw rule both engines share
 * (`shell/shellScrews/`, the band rule: a screw at every corner of the band, no long run without one), read off the ridge ring with
 * the taken spans out (`wallBossTakenSpans`: where a boss at the head rule's depth would put its box in a keep-out),
 * so every screw lands in free wall from the start; each anchor is taken in to the head rule at its own place on the
 * ring (the inset rings pair with it index for index). Each half solves its own set from its own walls; the halves'
 * sets may differ. The count: every anchor the rule gives, the count asked included (`minCount`). A seed
 * with no place within its walk is skipped with its reason, and a replacement is sought at the nearest clear place
 * past that walk, each way out to the even spacing (the ring over the count), the same steps and depths; a half
 * that still ends under that count says so (`WallBossPlan.minCount`, named in the collisions bar).
 *
 * THE FUSE, each boss unioned once: the bosses (column and web, no bore) are unioned on the shell that
 * carries whatever stands before them (the sleeves, a mount's arms); whatever joins them after (an arm's loop filled)
 * joins; then the insert holes are drilled through all of it (`drillWallBosses`: the holes reach into the ridge, and
 * through any arm a boss stands in). So nothing (a leaning wall, the web, an arm) enters a hole. A boss is never
 * unioned onto a solid that already holds it: every face of the second copy would lie on the first's, and the kernel
 * can leave a fin of no thickness where they lie (a web's side, at one floor depth). The holes are blind, and each
 * boss adds no loop: its web fills the space to the wall.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { resolveInsertHardware, type MagnetJoint, type ScrewHardwareSpec } from '@/data/hardwareCatalog';
import {
  RIDGE_OUT_MM,
  headRuleAxisMm,
  screwHeadDiameterMm
} from '../../enclosure/baseplateGenerator';
import { headRecessProfile } from '../../shell/shellHeadRecess';
import { offsetRingUnfolded } from '../../enclosure/baseplatePolygonUtils';
import { BOSS_WALL_MIN_OVERLAP_MM } from '../../flat/flatEdits/flatEdits.fasteners';
import { disposeAll, distanceToLoop, insideLoop } from '../../shell/outline2d';
import {
  cavityClearanceEnvelope,
  caseMagnetPocketProfile,
  insertHoleProfile,
  magnetBossSpec,
  placeCavitySolid,
  SOLID_SEGMENTS,
  type CavityProfile,
} from '../../shell/shellCavity';
import { BOSS_BOX_MM, bossFaceGapMm, takenSpansOnLoop, type ScrewAnchor, type ScrewCountRead, type ScrewTakenSpan } from '../../shell/shellScrews';
import { cumLen } from './sculptedWalls.geom';
import type { SculptedLipResult, SculptedWallsResult } from './sculptedWalls.types';
import type { PlacedBody } from '../../mountToWall/mountToWall.box';
import { layOutWallWeb, webLoft, webSpanOverSeat, type WallBossWeb, type WebLoftLevel } from './sculptedWalls.web';
import { FACE_STEP_MM, faceLevelMm, wallFacesOver } from './sculptedWalls.faces';
import { bossSeatOverBaseplateMm } from '../../enclosure/baseplateGenerator.columns';
import type { InsertBoreTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import { jointColumnFor, type BaseplateColumn } from '../../../../data/baseplateStack';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';

/** How finely the taken spans are read along the ridge ring, mm. */
const TAKEN_STEP_MM = 0.25;

/** Sideways clearance between the baseplate's edge and the wall's inner face, all round, mm: 0.2 mm, aimed at 0.21 so
 * the drill's 0.01 mm rounding never measures it under 0.2. The baseplate build (`sculptedBaseplate/`) sets its generator to it; the head rule reads it. */
export const BASEPLATE_SLIP_MM = 0.21;
/** Least gap between a boss (its column, web and 45) and any key's box, mm; nearer is a deeper floor. */
export const KEEP_OUT_CLEARANCE_MM = 0.2;
/** Least gap between a boss and the plate (sockets, lofts, webs), mm. */
const PLATE_CLEARANCE_MM = BUILD_TOLERANCE_MM;
/** Step along the ring while a boss looks for a valid place, mm. The walk samples the places a boss may take every
 * 0.5 mm: finer finds a place nearer the seed (the boss moves less) at one solid check per place, each a column and
 * a web; coarser skips past a narrow valid gap and moves the boss further than it need. */
const SLIDE_STEP_MM = 0.5;
/** Step inward from the head rule's depth while a boss looks for a valid place, mm: the same trade as the walk's. */
const DEPTH_STEP_MM = 0.25;
/** A seed this close to the head rule passes: the flat re-projection's own tolerance
 * (`enclosure/wallBossGenerator/wallBossGenerator.placement.ts`, 0.02 mm), so a seed on the head rule's ring passes
 * where the inset ring and the ridge ring differ by float noise. */
const DEPTH_TOLERANCE_MM = 0.02;
interface WallBossParams {
  screwSize: StandoffScrewSize;
  /** The board's head style (the baseplate's recess under each boss). */
  headStyle: ScrewHeadStyle;
  /** The baseplate's thickness: its column under each boss. */
  baseplateThicknessMm: number;
  /** A leg stands under every baseplate screw (`screwsOnLegs`): no column under a boss, the leg supplying the depth
   * (`jointColumnFor`), and each boss seats over the slab. */
  onLegs: boolean;
  /** The rule's anchors (`screwAnchorsOnLoop` run on the ridge ring), in order along it. */
  anchors: ScrewAnchor[];
  /** The least bosses the half keeps: every anchor the rule gave, the count asked
   * (`SculptedShellBaseplateInput.askedScrewCount`) included; a skipped seed seeks a replacement; a half under it is named. */
  minCount: number;
  /** What the rule placed by itself and the ring's perimeter, carried to the plan. */
  screwCount: ScrewCountRead;
  /** The taken spans cover the whole ridge ring, so no anchor has free wall (`ScrewRuleResult.noFreeWall`): named in
   * the collisions bar. */
  noFreeWall: boolean;
  /** Magnets at the joint. The same bosses at the same places (the screw's
   * head rule and slide) with the magnet boss's dimensions (`magnetBossSpec`), on the
   * magnet's column, the case pocket and its glue chamber cut up into each from its bottom face. `null`: screws. */
  magnet: MagnetJoint | null;
  /** The Export tab's insert bore tolerances, per screw size: each boss's insert hole. */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
}

interface WallBoss {
  x: number;
  y: number;
  /** The anchor it stands for. */
  label: string;
  /** How far it moved along the ring from its seed, mm, and how deep inside the ridge's face it sits. */
  slidMm: number;
  depthMm: number;
  /** How far it slid inward past the head rule, mm. */
  inwardMm: number;
  /** How far its circle plus `RIDGE_OUT_MM` reaches past the ridge's face at the foot, mm: at least
   * `BOSS_WALL_MIN_OVERLAP_MM`. */
  overlapMm: number;
  /** The web tying it to the wall. */
  web: WallBossWeb;
}

/** Why a place cannot take a boss, and the part instance the reason is about (`partId`; absent on a reason that names no
 * one part), so the collisions bar's line for a skipped boss selects it. */
interface BossRefusal {
  why: string;
  partId?: string;
}

/** A seed whose boss was not built: its place, its label, and why (`BossRefusal`). */
interface SkippedBoss extends BossRefusal {
  x: number;
  y: number;
  label: string;
}

export interface WallBossPlan {
  /** The boss's spec: the screw's heat-set boss, or with magnets the magnet boss. */
  spec: ScrewHardwareSpec;
  /** The cavity the bosses cut (`shell/shellCavity`): the insert hole, or with magnets the case pocket. */
  cavity: CavityProfile;
  /** The baseplate's top (the ridge's underside), the column each boss stands on over it, and the bosses'
   * seat (`bossSeatOverBaseplateMm` over the baseplate's top). */
  baseplateTopZ: number;
  column: BaseplateColumn;
  seatZ: number;
  bosses: WallBoss[];
  /** Each kept boss's solid (its column and its web's loft, no bore), index for index with `bosses`. The plan owns
   * them until its caller takes them out of the list (the mounting stage reads each one's mesh and frees it). */
  solids: Manifold[];
  skipped: SkippedBoss[];
  /** The least bosses the half should keep; fewer kept is named in the collisions bar. */
  minCount: number;
  /** What the rule placed by itself and the ring's perimeter (the Attachment card's count). */
  screwCount: ScrewCountRead;
  /** The screw rule found no free wall on the ridge ring (`WallBossParams.noFreeWall`); named in the collisions bar. */
  noFreeWall: boolean;
  /** How far the placement read the plate and the walls: nothing over `topZ` (the highest face it read, a boss's
   * top), and inside the ridge ring nothing further in from it than `inwardMm` (the deepest a column stands, its
   * radius and its clearances). Outside that ring stands the wall, which it reads. */
  reads: { topZ: number; inwardMm: number };
  log: string[];
}

/** Signed distance from `c` to the outer face `loop` at one height: positive inside. */
function toOuterFace(c: Vec2, loop: Vec2[]): number {
  const d = distanceToLoop(loop, c);
  return insideLoop(loop, c) ? d : -d;
}

/** The disc's polygon the plate is read over has this many sides, circumscribed about the disc. */
const PLATE_DISC_SIDES = 16;

/**
 * The plate's lowest point over the disc of `radiusMm` round `c` in plan (`plate`, the plate's mesh), or `null` where
 * none of it stands over the disc: each triangle clipped in plan to the disc's polygon, its plane read at the clip's
 * corners. Exact for the polygon; a triangle on its edge in plan is read by its neighbours.
 */
function plateLowOver(plate: { vertProperties: ArrayLike<number>; triVerts: ArrayLike<number> }, c: Vec2, radiusMm: number): number | null {
  const R = radiusMm / Math.cos(Math.PI / PLATE_DISC_SIDES);
  const disc: Vec2[] = Array.from({ length: PLATE_DISC_SIDES }, (_, i) => {
    const a = (2 * Math.PI * i) / PLATE_DISC_SIDES;
    return [c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)];
  });
  const v = plate.vertProperties, tv = plate.triVerts;
  let low = Infinity;
  for (let i = 0; i + 2 < tv.length; i += 3) {
    const tri: [number, number, number][] = [0, 1, 2].map((k) => [v[3 * tv[i + k]], v[3 * tv[i + k] + 1], v[3 * tv[i + k] + 2]]);
    if (Math.min(...tri.map((p) => p[2])) >= low) continue;
    if (Math.max(...tri.map((p) => p[0])) < c[0] - R || Math.min(...tri.map((p) => p[0])) > c[0] + R) continue;
    if (Math.max(...tri.map((p) => p[1])) < c[1] - R || Math.min(...tri.map((p) => p[1])) > c[1] + R) continue;
    // Sutherland-Hodgman against the disc's sides (counter-clockwise), z carried along each edge: the plane's own.
    let poly = tri;
    for (let s = 0; s < PLATE_DISC_SIDES && poly.length; s++) {
      const a = disc[s], b = disc[(s + 1) % PLATE_DISC_SIDES];
      const side = (p: readonly number[]): number => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      const out: [number, number, number][] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length];
        const sp = side(p), sq = side(q);
        if (sp >= 0) out.push(p);
        if ((sp >= 0) !== (sq >= 0)) {
          const f = sp / (sp - sq);
          out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]);
        }
      });
      poly = out;
    }
    for (const p of poly) low = Math.min(low, p[2]);
  }
  return Number.isFinite(low) ? low : null;
}

/** The boss's height over its seat, mm: its cavity (the insert hole, or the magnet's case pocket) and the end
 * clearance over it. */
function bossHeightMm(cavity: CavityProfile): number {
  return cavityClearanceEnvelope(cavity).floorDepthMm;
}

/** The whole column, its polygon `radiusMm` round (a solid: `SOLID_SEGMENTS`, vertices on the radius), `heightMm` tall,
 * seated at `seatZ`. Caller owns it. */
function columnSolid(mf: ManifoldToplevel, radiusMm: number, heightMm: number, x: number, y: number, seatZ: number): Manifold {
  const col = mf.Manifold.cylinder(heightMm, radiusMm, radiusMm, SOLID_SEGMENTS);
  const boss = col.translate([x, y, seatZ]);
  col.delete();
  return boss;
}

/** The boss solid as it is fused: the whole column seated at `seatZ` and its web's loft over `levels`. Caller owns it. */
function bossSolid(mf: ManifoldToplevel, radiusMm: number, heightMm: number, x: number, y: number, seatZ: number, web: WallBossWeb, levels: readonly WebLoftLevel[]): Manifold {
  const boss = columnSolid(mf, radiusMm, heightMm, x, y, seatZ);
  const loft = webLoft(mf, levels, [x, y], web.dirRad, web.widthMm, seatZ);
  try {
    return mf.Manifold.union(boss, loft);
  } finally {
    disposeAll(boss, loft);
  }
}

/** The blind insert hole at a boss: the shared cavity, opening down at the seat. Caller owns it. */
export function boreSolid(mf: ManifoldToplevel, cavity: CavityProfile, x: number, y: number, seatZ: number): Manifold {
  return placeCavitySolid(mf, cavity, x, y, seatZ, 'up');
}

/** A body a boss keeps its box off, in the build frame: a part's parent box or a cutter's hole, named, with the part
 * instance it is about (`partId`; absent on a hole's). */
export type BossKeepOut = PlacedBody & { name: string; partId?: string };

/** What the boss's own numbers are made from: the joint's screw, head style, baseplate thickness and magnet. */
type BossNumbersInput = Pick<WallBossParams, 'screwSize' | 'headStyle' | 'baseplateThicknessMm' | 'onLegs' | 'magnet' | 'insertBoreToleranceMm'>;

/** The boss's own numbers both the placement and the taken spans read: the spec and cavity (the screw's heat-set boss,
 * or with magnets the magnet boss and its case pocket), the column's radius and height, the baseplate column, the
 * seat, and the head rule's depth inside the ridge's face. */
function wallBossNumbers(lip: SculptedLipResult, params: BossNumbersInput) {
  const screwSpec = resolveInsertHardware(params.screwSize, params.insertBoreToleranceMm);
  const { magnet } = params;
  const spec = magnet ? magnetBossSpec(magnet, screwSpec) : screwSpec;
  const cavity = magnet ? caseMagnetPocketProfile(magnet) : insertHoleProfile(spec);
  const r = spec.bossOuterDiameter / 2;
  // A magnet boss's polygon is circumscribed: its flats stand at the ring round the seat.
  const columnR = magnet ? r / Math.cos(Math.PI / SOLID_SEGMENTS) : r;
  const rp = cavity.outerRadiusMm;
  const height = bossHeightMm(cavity);
  const { headStyle } = params;
  const column = magnet
    ? jointColumnFor({ kind: 'magnet', diameterMm: magnet.spec.diameterMm, thicknessMm: magnet.spec.thicknessMm, seatClearanceMm: magnet.seatClearanceMm }, params.baseplateThicknessMm, params.onLegs)
    : jointColumnFor({ kind: 'screw', recess: headRecessProfile(spec, headStyle) }, params.baseplateThicknessMm, params.onLegs);
  const seatOverMm = bossSeatOverBaseplateMm(column);
  const seatZ = lip.baseplateTopZ + seatOverMm;
  const depth0 = Math.max(headRuleAxisMm(screwHeadDiameterMm(screwSpec, headStyle), BASEPLATE_SLIP_MM) - RIDGE_OUT_MM, rp + 0.05);
  // THE BOSS'S BOX in height: from its seat less its attachment face's to its top plus its side.
  const boxZ = { lo: seatZ - bossFaceGapMm(magnet ? 'magnet' : 'screw'), hi: seatZ + height + BOSS_BOX_MM.side };
  return { screwSpec, magnet, spec, cavity, r, columnR, rp, height, column, seatOverMm, seatZ, depth0, boxZ };
}

/** The keep-out a boss at `c` (its column `columnR` round it) puts its box in, its box `BOSS_BOX_MM.side` past the
 * column in plan over `boxZ` in height; `null` where none. */
function keepOutHitBy(avoid: readonly BossKeepOut[], c: Vec2, columnR: number, boxZ: { lo: number; hi: number }): BossKeepOut | null {
  return avoid.find((body) => {
    if (body.zMax < boxZ.lo || body.zMin > boxZ.hi) return false;
    const loop = body.polygon.map((p): Vec2 => [p.x, p.y]);
    return insideLoop(loop, c) || distanceToLoop(loop, c) < columnR + BOSS_BOX_MM.side;
  }) ?? null;
}

/**
 * THE TAKEN SPANS on the ridge ring the screw rule runs without (`screwAnchorsOnLoop`): where a boss at the head rule's
 * depth would put its box in a part's box or a cutter's hole (`avoid`). Empty with nothing to keep off.
 * Each reading also says how far along the ring it holds: the boss's centre runs along the inset ring by its own path,
 * so it is sure to stay clear of every body (or in one) until that path is as long as its clearance (or as deep as the
 * box stands in it), at a corner too (`arcWithinPath`); the scan jumps that far.
 */
export function wallBossTakenSpans(lip: SculptedLipResult, params: BossNumbersInput, avoid: readonly BossKeepOut[]): ScrewTakenSpan[] {
  if (avoid.length === 0) return [];
  const { columnR, depth0, boxZ } = wallBossNumbers(lip, params);
  const ring = lip.ridgeRing;
  const cum = cumLen(ring);
  const inset = offsetRingUnfolded(ring.map((p) => new THREE.Vector2(p[0], p[1])), -depth0).map((v) => [v.x, v.y] as Vec2);
  // The bodies a boss's box meets in height (`keepOutHitBy`'s), and how far the box reaches past the centre in plan.
  const bodies = avoid
    .filter((body) => !(body.zMax < boxZ.lo || body.zMin > boxZ.hi))
    .map((body) => body.polygon.map((p): Vec2 => [p.x, p.y]));
  const boxMm = columnR + BOSS_BOX_MM.side;
  return takenSpansOnLoop(ring, (_x, _y, s) => {
    const c = pointAt(ring, cum, inset, s);
    // Free: by the least of each body's distance past the box. Taken: by the most a body holds the box in.
    let taken = false;
    let freeByMm = Infinity;
    let takenByMm = 0;
    for (const loop of bodies) {
      const d = distanceToLoop(loop, c);
      if (insideLoop(loop, c)) { taken = true; takenByMm = Math.max(takenByMm, d + boxMm); }
      else if (d < boxMm) { taken = true; takenByMm = Math.max(takenByMm, boxMm - d); }
      else freeByMm = Math.min(freeByMm, d - boxMm);
    }
    return { taken, holdsMm: arcWithinPath(cum, inset, s, taken ? takenByMm : freeByMm) };
  }, TAKEN_STEP_MM);
}

/**
 * How far along the ridge ring from its arc `s` the point `pointAt` reads on `ring` travels a path shorter than
 * `pathMm`, mm: each segment of the ridge ring carries the point along its paired segment of `ring` at that segment's
 * length over the ridge's, and a ridge segment of no length carries it the whole of its paired one at once.
 */
function arcWithinPath(cum: number[], ring: Vec2[], s: number, pathMm: number): number {
  const n = ring.length;
  if (!(pathMm > 0)) return 0;
  let i = 0;
  while (i < n - 1 && cum[i + 1] < s) i++;
  let left = pathMm;
  let from = s;
  for (; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const ridgeMm = cum[i + 1] - cum[i];
    const pairedMm = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const runMm = cum[i + 1] - Math.max(from, cum[i]);
    const pathOnMm = ridgeMm > 0 ? (pairedMm * runMm) / ridgeMm : pairedMm;
    if (pathOnMm >= left) return Math.max(from, cum[i]) + (ridgeMm > 0 ? (left * ridgeMm) / pairedMm : 0) - s;
    left -= pathOnMm;
    from = cum[i + 1];
  }
  return cum[n] - s;
}

/** A point on `ring` at arc `s` of the ridge ring `ridgeRing` (the rings pair by index). */
function pointAt(ridgeRing: Vec2[], cum: number[], ring: Vec2[], s: number): Vec2 {
  const n = ridgeRing.length;
  const L = cum[n];
  const w = ((s % L) + L) % L;
  let i = 0;
  while (i < n - 1 && cum[i + 1] < w) i++;
  const len = cum[i + 1] - cum[i];
  const u = len > 0 ? (w - cum[i]) / len : 0;
  const a = ring[i], b = ring[(i + 1) % n];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

/** The point of a closed loop nearest p, and its arc position. */
function nearestOn(loop: Vec2[], cum: number[], p: Vec2): { at: Vec2; s: number } {
  let best = Infinity, s0 = 0;
  let at: Vec2 = loop[0];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const l2 = ex * ex + ey * ey;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
    const q: Vec2 = [a[0] + ex * u, a[1] + ey * u];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < best) { best = d; s0 = cum[i] + (cum[i + 1] - cum[i]) * u; at = q; }
  }
  return { at, s: s0 };
}

/** The seeds the placement starts from: the rule's anchors (points on the ring, by arc) taken in to the head rule at
 * the same arc. */
function seedsOf(lip: SculptedLipResult, params: WallBossParams, headRuleRing: Vec2[]): Vec2[] {
  const cum = cumLen(lip.ridgeRing);
  return params.anchors.map((a) => pointAt(lip.ridgeRing, cum, headRuleRing, a.arcMm));
}

/** Whether a boss of radius `r` at `c` stands at the wall of ridge ring `ring` (never in the well): inside the ring,
 * with its circle plus `RIDGE_OUT_MM` reaching past the ridge's face by `BOSS_WALL_MIN_OVERLAP_MM`; why not, or '' with
 * the measures. */
function atWallOf(c: Vec2, ring: Vec2[], r: number): { why: string; toRidge: number; overlapMm: number } {
  const toRidge = distanceToLoop(ring, c);
  const overlapMm = r + RIDGE_OUT_MM - toRidge;
  if (!insideLoop(ring, c)) return { why: 'inside the wall at the seat', toRidge, overlapMm };
  if (overlapMm < BOSS_WALL_MIN_OVERLAP_MM - 1e-6) return { why: `in the well: its circle plus the ridge's reach passes the ridge's face by ${overlapMm.toFixed(2)} mm, under ${BOSS_WALL_MIN_OVERLAP_MM}`, toRidge, overlapMm };
  return { why: '', toRidge, overlapMm };
}

/** Why a boss at `c` fails THE PLAN TEST (at the wall, `atWallOf`, and no nearer the ridge's face than the head rule's
 * `depth0`), or '' with its measures: the numbers alone, before any comparison reads a face. */
function planTestOf(c: Vec2, ring: Vec2[], r: number, depth0: number): { why: string; toRidge: number; overlapMm: number } {
  const wall = atWallOf(c, ring, r);
  if (wall.why) return wall;
  if (wall.toRidge < depth0 - DEPTH_TOLERANCE_MM) return { ...wall, why: `${wall.toRidge.toFixed(2)} mm inside the ridge's face, nearer the wall than the head rule's ${depth0.toFixed(2)}` };
  return wall;
}

/** A boss where the placement starts it, as plan data: its centre, its column's radius and top (z), and its web's
 * direction to the wall and its length there at the foot. */
export interface HeadRuleBossPlace {
  x: number;
  y: number;
  radiusMm: number;
  topZ: number;
  dirRad: number;
  toWallMm: number;
}

/**
 * Each boss where the placement first tries it on THIS half's walls (`planWallBosses`), with its web laid toward the
 * nearest point of the wall's inner face, as plain data, no solid and no slice: its seed where that passes the plan test
 * (`planTestOf`), else the slide's first place (the head rule's ring at the seed's nearest arc), so a seed that misses
 * the ridge ring stands where the placement fits it. The placement keeps that place unless
 * a comparison there fails. The height solve reads them on walls built at the board height
 * (`sculptedShell.storedHeight.ts`).
 */
export function headRuleBossPlaces(lip: SculptedLipResult, params: WallBossParams): HeadRuleBossPlace[] {
  const { r, columnR, height, seatZ, depth0 } = wallBossNumbers(lip, params);
  const ridge = lip.ridgeRing;
  const ridgeCum = cumLen(ridge);
  const ring = offsetRingUnfolded(ridge.map((p) => new THREE.Vector2(p[0], p[1])), -depth0).map((v) => [v.x, v.y] as Vec2);
  const inner = lip.innerRing;
  const innerCum = cumLen(inner);
  return seedsOf(lip, params, ring).map((seed) => {
    const c = planTestOf(seed, ridge, r, depth0).why ? pointAt(ridge, ridgeCum, ring, nearestOn(ridge, ridgeCum, seed).s) : seed;
    const at = nearestOn(inner, innerCum, c).at;
    return {
      x: c[0], y: c[1], radiusMm: columnR, topZ: seatZ + height,
      dirRad: Math.atan2(at[1] - c[1], at[0] - c[0]), toWallMm: Math.hypot(at[0] - c[0], at[1] - c[1]),
    };
  });
}

/**
 * Where the bosses go, on walls whose skins are `skins` (their faces at every height the placement reads) under the
 * plate `plate` (its mesh: its underside over each boss), and each kept boss's solid (see the header).
 */
export function planWallBosses(input: {
  mf: ManifoldToplevel;
  lip: SculptedLipResult;
  skins: SculptedWallsResult['skins'];
  plate: { vertProperties: ArrayLike<number>; triVerts: ArrayLike<number> };
  params: WallBossParams;
  /** What a boss keeps its box off (each part's parent box and its sleeve; a boss may meet a mount's arms), in the
   * build frame: a place whose box meets one is not taken. */
  avoid: readonly BossKeepOut[];
  /** THE KEYS (comparison 3): why a boss at a place, its web toward the wall, comes within its clearance of a key's
   * keep-out on the floor these walls stand on; '' where it keeps clear. */
  keysClear: (place: HeadRuleBossPlace) => string;
}): WallBossPlan {
  const { mf, lip, params } = input;
  // Heat-set inserts only: the bore is the insert's installation hole. With magnets the magnet boss and its case
  // pocket, on the magnet's column; the places stay the screw's.
  const { magnet, spec, cavity, r, columnR, rp, height, column, seatOverMm, seatZ, depth0, boxZ } = wallBossNumbers(lip, params);
  const holeDepth = cavity.depthMm;
  const { fromMm: webFromMm } = webSpanOverSeat(column);
  // The web's width is the column's across its flats (the polygon's least width): its sides never stand proud of the
  // column, where a side tangent to the polygon would leave a sliver along it.
  const webWidthMm = 2 * columnR * Math.cos(Math.PI / SOLID_SEGMENTS);
  // Inside the ridge's face: the head rule (`depth0`), and the guard (the circle plus the ridge's reach past the ridge's
  // face by the overlap).
  const depthMax = r + RIDGE_OUT_MM - BOSS_WALL_MIN_OVERLAP_MM;
  const ext = spec.exteriorClearanceMm;
  const ring = lip.ridgeRing;
  const inner = lip.innerRing;
  const ringV = ring.map((p) => new THREE.Vector2(p[0], p[1]));
  const cum = cumLen(ring);
  const innerCum = cumLen(inner);
  const log: string[] = [];

  const t0 = performance.now();
  const faces = wallFacesOver(input.skins, seatZ);
  // The boss's own heights, at which the outer-face clearance is read.
  const bossLevels: number[] = [];
  for (let k = 0; faceLevelMm(k) <= height; k++) bossLevels.push(faceLevelMm(k));

  // ---- the rings a boss may sit on, one per depth inside the ridge's face (index for index with it)
  const depths: number[] = [];
  for (let d = depth0; d <= depthMax + 1e-9; d += DEPTH_STEP_MM) depths.push(d);
  const rings = new Map<number, Vec2[]>();
  const ringAt = (d: number): Vec2[] => {
    let rg = rings.get(d);
    if (!rg) { rg = offsetRingUnfolded(ringV, -d).map((v) => [v.x, v.y] as Vec2); rings.set(d, rg); }
    return rg;
  };

  const kept: WallBoss[] = [];
  /** The kept bosses' lofts' levels, index for index with `kept`. */
  const lofts: WebLoftLevel[][] = [];
  const skipped: SkippedBoss[] = [];

  /** Why `c` cannot take a boss by the plan test and comparisons 1, 2 and 4, or '' and its measures; `partId` the part
   * whose keep-out the reason names. */
  const check = (c: Vec2): BossRefusal & { overlapMm: number } => {
    const plan = planTestOf(c, ring, r, depth0);
    const { overlapMm } = plan;
    if (plan.why) return { why: plan.why, overlapMm };
    // 4. No other boss within a diameter.
    if (kept.some((b) => Math.hypot(b.x - c[0], b.y - c[1]) < 2 * r)) return { why: 'within a boss diameter of another boss', overlapMm };
    // Never with its box in a part's box or a sleeve (a mount's arms may be met).
    const hit = keepOutHitBy(input.avoid, c, columnR, boxZ);
    if (hit) return { why: `its box in the ${hit.name}`, ...(hit.partId ? { partId: hit.partId } : {}), overlapMm };
    // 1. The exterior clearance, off the outer skin at every height of the boss.
    for (const z of bossLevels) {
      const d = toOuterFace(c, faces.outer(z)) - rp;
      if (d < ext) return { why: `${d.toFixed(2)} mm from the insert hole to the outer face ${z.toFixed(2)} mm above the seat, under ${ext}`, overlapMm };
    }
    // 2. The plate's underside over the column, the clearance over its top.
    const under = plateLowOver(input.plate, c, columnR + PLATE_CLEARANCE_MM);
    if (under !== null && under - (seatZ + height) < PLATE_CLEARANCE_MM) return { why: `${(under - seatZ - height).toFixed(2)} mm under the plate, under ${PLATE_CLEARANCE_MM}`, overlapMm };
    return { why: '', overlapMm };
  };
  const tally = { places: 0 };
  /** A valid place: the boss and its loft's levels. */
  type Trial = { boss: WallBoss; levels: WebLoftLevel[] };
  const tryAt = (c: Vec2, slidMm: number, label: string): Trial | BossRefusal => {
    tally.places++;
    const a = check(c);
    if (a.why) return { why: a.why, ...(a.partId ? { partId: a.partId } : {}) };
    const toWall = nearestOn(inner, innerCum, c).at;
    const toWallRad = Math.atan2(toWall[1] - c[1], toWall[0] - c[0]);
    const laid = layOutWallWeb(faces, { c, toWallRad, footLoop: inner, widthMm: webWidthMm, fromMm: webFromMm, topMm: height, climbFromMm: r });
    if (typeof laid === 'string') return { why: laid };
    // 3. The keys, on the floor these walls stand on.
    const keys = input.keysClear({ x: c[0], y: c[1], radiusMm: columnR, topZ: seatZ + height, dirRad: toWallRad, toWallMm: laid.web.toWallMm });
    if (keys) return { why: keys };
    const depthMm = r + RIDGE_OUT_MM - a.overlapMm;
    return {
      boss: { x: c[0], y: c[1], label, slidMm, depthMm, inwardMm: Math.max(0, depthMm - depth0), overlapMm: a.overlapMm, web: laid.web },
      levels: laid.levels,
    };
  };
  const keep = (t: Trial): WallBoss => {
    kept.push(t.boss);
    lofts.push(t.levels);
    return t.boss;
  };

  const seeds = seedsOf(lip, params, ringAt(depths[0]));
  const L = cum[ring.length];
  const maxSlide = L / (2 * Math.max(1, seeds.length));
  const { minCount } = params;
  const labels = params.anchors.map((a) => a.label);
  /** The walk along the ring from arc `s0`: from `fromMm` out, forward to `fwdMm` and back to `backMm` (nearest
   * first, forward before back at each distance), inward at each place; the first valid position. */
  const walk = (s0: number, label: string, fromMm: number, fwdMm: number, backMm: number): Trial | null => {
    for (let step = Math.ceil(fromMm / SLIDE_STEP_MM - 1e-9); step * SLIDE_STEP_MM <= Math.max(fwdMm, backMm); step++) {
      const dist = step * SLIDE_STEP_MM;
      for (const sign of step === 0 ? [1] : [1, -1]) {
        if (dist > (sign > 0 ? fwdMm : backMm)) continue;
        for (const d of depths) {
          const t = tryAt(pointAt(ring, cum, ringAt(d), s0 + sign * dist), dist, label);
          if ('boss' in t) return t;
        }
      }
    }
    return null;
  };
  const lost: (BossRefusal & { seed: Vec2; s0: number; label: string })[] = [];
  seeds.forEach((seed, si) => {
    const label = labels[si];
    const first = tryAt(seed, 0, label);
    if ('boss' in first) { keep(first); return; }
    // THE SLIDE, the fallback: inward first, at the seed's own place (step 0), then along the ring both ways, inward
    // at each.
    const s0 = nearestOn(ring, cum, seed).s;
    const trial = walk(s0, label, 0, maxSlide, maxSlide);
    if (trial) {
      const found = keep(trial);
      log.push(`boss ${label} at (${seed[0].toFixed(2)}, ${seed[1].toFixed(2)}) failed (${first.why}); moved ${found.inwardMm.toFixed(2)} mm inward and ${found.slidMm.toFixed(1)} mm along the ring, ${found.depthMm.toFixed(2)} mm inside it, (${found.x.toFixed(2)}, ${found.y.toFixed(2)})`);
    } else {
      lost.push({ seed, s0, label, ...first });
    }
  });
  // A skipped seed's replacement, at the nearest clear place past its walk, each way out to the even
  // spacing (no two within a boss diameter still holds at every place, `check`).
  const spacing = L / Math.max(1, seeds.length, minCount);
  lost.forEach(({ seed, s0, label, why, partId }) => {
    const trial = walk(s0, `${label}, replacement`, (Math.floor(maxSlide / SLIDE_STEP_MM) + 1) * SLIDE_STEP_MM, spacing, spacing);
    if (trial) {
      const found = keep(trial);
      log.push(`boss ${label} at (${seed[0].toFixed(2)}, ${seed[1].toFixed(2)}) failed (${why}) with no place inward or within ${maxSlide.toFixed(1)} mm along the wall; replaced ${found.slidMm.toFixed(1)} mm along the ring, ${found.depthMm.toFixed(2)} mm inside it, (${found.x.toFixed(2)}, ${found.y.toFixed(2)})`);
    } else {
      skipped.push({ x: seed[0], y: seed[1], label, why, ...(partId ? { partId } : {}) });
      log.push(`boss ${label} at (${seed[0].toFixed(2)}, ${seed[1].toFixed(2)}) SKIPPED: ${why}, and no place inward or within ${spacing.toFixed(1)} mm along the wall passes; no replacement`);
    }
  });
  if (kept.length < minCount) log.push(`bosses: ${kept.length} kept, under the ${minCount} the screw rule gave`);
  log.push(`bosses at: ${kept.map((b) => `(${b.x.toFixed(2)}, ${b.y.toFixed(2)})${b.label.includes(', placed') ? ` (${b.label.slice(b.label.indexOf(', placed') + 2)})` : ''}${b.slidMm > 0 ? ` slid ${b.slidMm.toFixed(1)} mm` : ''}`).join(' ')}${skipped.length ? `; skipped ${skipped.map((b) => `(${b.x.toFixed(2)}, ${b.y.toFixed(2)}): ${b.why}`).join('; ')}` : ''}`);
  const placeMs = performance.now() - t0;
  // Each kept boss built once: its column and its web's loft.
  const ts = performance.now();
  const solids: Manifold[] = [];
  try {
    kept.forEach((b, i) => solids.push(bossSolid(mf, columnR, height, b.x, b.y, seatZ, b.web, lofts[i])));
  } catch (err) {
    disposeAll(...solids);
    throw err;
  }
  const solidsMs = performance.now() - ts;
  const webNote = kept.map((b) => b.web.climbMeetMm.toFixed(2)).join(' / ');
  const kindNote = magnet
    ? `${magnet.spec.size} magnet (boss ${spec.bossOuterDiameter.toFixed(2)} x ${height.toFixed(2)} mm, case pocket ${(2 * rp).toFixed(2)} mm seat with its glue chamber, ${holeDepth.toFixed(2)} mm deep; ${ext} mm from the pocket to the outer face; at the ${params.screwSize} screw's places)`
    : `${params.screwSize} heat-set (boss ${spec.bossOuterDiameter} x ${height.toFixed(1)} mm, insert hole ${spec.pilotDiameter} x ${holeDepth.toFixed(1)} mm blind; ${ext} mm from the hole to the outer face)`;
  log.push(`bosses: ${kindNote}, ${column.heightMm > 0 ? `on a ${(2 * column.radiusMm).toFixed(1)} x ${column.heightMm.toFixed(2)} mm baseplate column keyed into the ridge` : 'on the slab (no column)'}, seat z ${seatZ.toFixed(2)} (${seatOverMm.toFixed(2)} over the baseplate), each through the ridge with its web; ${depth0.toFixed(2)} (the head rule) to ${depthMax.toFixed(2)} mm inside the ridge's face, ${seeds.length} from the screw rule; ${kept.length} kept, ${skipped.length} skipped; the webs' 45s meet the wall ${webNote} mm over the seat; circle plus the ridge's reach past the ridge's face ${kept.map((b) => b.overlapMm.toFixed(2)).join(' / ')} mm; the walls' faces read off their skins at ${faces.made} heights, ${faces.ms.toFixed(1)} ms; the placement ${placeMs.toFixed(1)} ms (${tally.places} places tried); ${solids.length} boss solids, a column and one loft each, ${solidsMs.toFixed(1)} ms`);
  return {
    spec, cavity, baseplateTopZ: lip.baseplateTopZ, column, seatZ,
    bosses: kept, solids, skipped, minCount, screwCount: params.screwCount, noFreeWall: params.noFreeWall,
    // Nothing over the highest face any place read, or over a boss's top.
    reads: {
      topZ: seatZ + Math.max(height, faces.highestMm + FACE_STEP_MM) + 1,
      inwardMm: depthMax + Math.max(columnR, rp + ext) + 1,
    },
    log,
  };
}

/** `solid` (the keyed walls with the bosses and whatever joined them) with every boss's insert hole drilled through
 * it, last (see THE FUSE in the header). Caller owns the result. */
export function drillWallBosses(mf: ManifoldToplevel, solid: Manifold, plan: WallBossPlan): Manifold {
  if (plan.bosses.length === 0) return solid.translate([0, 0, 0]);
  const bores = plan.bosses.map((b) => boreSolid(mf, plan.cavity, b.x, b.y, plan.seatZ));
  let boreUnion: Manifold | null = null;
  try {
    boreUnion = mf.Manifold.union(bores);
    return mf.Manifold.difference(solid, boreUnion);
  } finally {
    disposeAll(...bores, boreUnion);
  }
}
