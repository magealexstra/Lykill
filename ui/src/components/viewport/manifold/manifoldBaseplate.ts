/**
 * manifoldBaseplate.ts -- the baseplate's drill and the hardware columns' solids.
 *
 * `buildDrilledBaseplateManifold` takes the solid baseplate both engines build
 * (`enclosure/baseplateGenerator.ts`), unions on it the hardware columns the slab needs (a screw's or a
 * magnet's, `baseplateColumnFor`), and subtracts, in one difference:
 *   - per screw, the head's recess from the underside and the clearance hole on through, the column too
 *     (`shell/shellHeadRecess`, the board's head style);
 *   - per magnet, the baseplate pocket: a through hole at the seat from the underside, closed at the top by the
 *     45-degree capture lip (`shell/shellCavity/shellCavity.magnet.ts`);
 *   - per foot, the bumpon pocket in the underside. A foot at a screw (`enclosure/baseplateAccessories.ts`
 *     `feetAtScrews`) stands over its head's recess: the two cuts are coaxial, the recess running on up from the
 *     pocket's floor, so the bumpon covers the screw; at a magnet the pocket stands over the magnet's. Where the foot
 *     carries `pocketAt` (the welled baseplate's, slid in off a screw by the edge) the pocket stands there, still over
 *     the recess's mouth, and the recess and the leg stay at the screw.
 * The Cutter's holes go through the slab first, before anything joins it (`holes`); a part's blind bore
 * (`PlanHoleCut.cavity`, a heat insert's or a battery holder's insert hole) is the shared cavity solid opening on the slab's top.
 * A foot with a leg (`enclosure/baseplateGenerator.legs.ts`) stands on a column unioned under the slab, the pocket in
 * its bottom face. Under a leg the screw's interior column is off (`jointColumnFor`): the head's recess is seated
 * `FASTENER_PLASTIC_MM` under the slab's top, and a bore at the recess's mouth runs down to it through the leg, so the
 * head is hidden over the pocket; a magnet's pocket runs through the whole leg up to its lip in the slab. The mount leg
 * takes its threaded insert's bore in its bottom face in place of the pocket, on a column over the slab's top where the
 * leg and the slab are shorter than the insert (`mountInsertColumnMm`).
 * The column solid and the keyed relief a column cuts in the wall's ridge (`columnKeyReliefSolid`) are
 * built here once, for the flat engine's baseplate and ridge (a welled baseplate has no column). Under a boss (a screw's column) the
 * relief is the 45-degree cone and the column's top corner is cut back to clear it (`bossColumnRelief`); a
 * magnet's column the same under the joint's magnet boss, and plain where a per-hole magnet has no boss of its
 * own. The geometry conversions it builds on are `manifoldBufferGeometry.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { uprightHoleSolid, type PlanHoleCut } from '../holes/holes.cut';
import * as THREE from 'three';
import type { ManifoldModule, ManifoldInstance } from './manifoldInit';
import { manifoldMeshToBufferGeometry } from './manifoldToThree';
import {
  resolveScrewHardware,
  magnetJointFor,
  type MagnetJoint,
} from '@/data/hardwareCatalog';
import { headRecessProfile, placeHeadRecessCutter, type HeadRecessProfile } from '../shell/shellHeadRecess';
import { CAVITY_MOUTH_OVERSHOOT_MM, HOLE_SEGMENTS, SOLID_SEGMENTS, baseplateMagnetPocketSolid, buildCavitySolid, holeRadiusMm, magnetBossRadiusMm } from '../shell/shellCavity';
import { bufferGeometryToManifold } from './manifoldBufferGeometry';
import { bossColumnRelief, columnKeyRelief } from '../enclosure/baseplateGenerator.columns';
import { bumponPocketOf, legRadiusMmOf, mountInsertColumnMm, mountInsertColumnRadiusMm } from '../enclosure/baseplateGenerator.legs';
import type { ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import type { Foot } from '@/types/keyboardTypes.feet';
import { baseplateColumnFor, jointColumnFor, type BaseplateColumn, FASTENER_PLASTIC_MM } from '../../../data/baseplateStack';

interface DrilledBaseplateOptions {
  /** The Cutter's base holes (`holes/holes.cut.ts`): each loop cut through the slab alone, before any column or leg
   * joins it, so one standing in a hole is left whole; absent: none. */
  holes?: readonly PlanHoleCut[];
  /** The holes: a 'screw' or a 'magnet' each. */
  fasteners: Array<{ x: number; y: number; style: string }>;
  /** The baseplate joint's screw (`baseplateScrewSize`). */
  screwSize: StandoffScrewSize;
  /** Every screw's head recess. */
  headStyle: ScrewHeadStyle;
  /** The boss over each screw's column where it is not the catalog's heat-set boss for `screwSize`: a box's corner block,
   * whose square the column clears. A keyboard passes none and the catalog's boss stands. */
  wallBossRadiusMm?: number;
  /** The baseplate's thickness: the slab the hardware columns stand on. */
  baseplateThicknessMm: number;
  zDeskBottom: number;
  zDeskTop: number;
  /** The magnet joint: the magnet every 'magnet' hole's pocket is cut for, and the boss over
   * each one its column clears. `null` or absent: screws at the joint; a per-hole magnet then takes the catalog's
   * default magnet and a plain column. */
  magnetJoint?: MagnetJoint | null;
  /** The feet: a bumpon pocket at each, on its leg where it has one; the mount leg's insert. A foot at a screw
   * stands at its hole's very position (its pocket where `pocketAt` says, if set). */
  bumpons?: ReadonlyArray<Foot> | null;
  /** The legs' width, mm: every leg's but the mount leg's (its own). Read only where a foot has a leg. */
  legWidthMm?: number;
  /** The pocket's diameter and depth (the project's one bump-on cut, `bumponPocketOf`); unset: the catalog's figure. */
  bumponDiameterMm?: number;
  bumponDepthMm?: number;
}

/** How far a column reaches down into the slab it stands on, so the union fuses, mm (inside the slab: a
 * column stands inside the slab's edge). */
const COLUMN_FUSE_MM = 0.2;

/** A leg's facets: as many as keep its sag under a tenth of a millimetre (the print's, `SOLID_SEGMENTS` at the least). */
const legSegments = (radiusMm: number): number =>
  Math.max(SOLID_SEGMENTS, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - 0.1 / radiusMm))));

/** A plain upright cylinder of `radiusMm` from `z0` to `z1` at (x, y); `hole`: circumscribed (a cut), else a leg's
 * facets. Caller owns it. */
function uprightCylinder(mf: ManifoldModule, x: number, y: number, z0: number, z1: number, radiusMm: number, hole: boolean): ManifoldInstance {
  const r = hole ? holeRadiusMm(radiusMm) : radiusMm;
  const bare = mf.Manifold.cylinder(z1 - z0, r, r, hole ? HOLE_SEGMENTS : legSegments(radiusMm));
  const placed = bare.translate([x, y, z0]);
  bare.delete();
  return placed;
}

/** A column standing on the slab's top `slabTopZ` at (x, y), its top corner cut to clear the cone relief of a
 * boss of radius `bossRadiusMm` over it (none: a plain cylinder); `null` where the slab gives enough. The cut is
 * above the slab's top only. Caller owns it. */
function baseplateColumnSolid(mf: ManifoldModule, column: BaseplateColumn, x: number, y: number, slabTopZ: number, bossRadiusMm?: number): ManifoldInstance | null {
  if (column.heightMm <= 0) return null;
  const cut = bossRadiusMm === undefined ? null : bossColumnRelief(column, bossRadiusMm);
  if (!cut || cut.cutTopMm <= 0) {
    const bare = mf.Manifold.cylinder(column.heightMm + COLUMN_FUSE_MM, column.radiusMm, column.radiusMm, SOLID_SEGMENTS);
    const placed = bare.translate([x, y, slabTopZ - COLUMN_FUSE_MM]);
    bare.delete();
    return placed;
  }
  const R = column.radiusMm, h = column.heightMm;
  const profile: [number, number][] = [[0, -COLUMN_FUSE_MM], [R, -COLUMN_FUSE_MM], [R, 0], [cut.columnTopRadiusMm, cut.cutTopMm]];
  if (cut.cutTopMm < h - 1e-9) profile.push([cut.columnTopRadiusMm, h]);
  profile.push([0, h]);
  const solid = mf.Manifold.revolve([profile], SOLID_SEGMENTS);
  const placed = solid.translate([x, y, slabTopZ]);
  solid.delete();
  return placed;
}

/** How far the cone relief runs on into the boss past where it meets its side, mm, so it ends inside the boss's
 * facets and not on its skin (the boss fills its own disc). */
const CONE_INTO_BOSS_MM = 0.12;

/**
 * The keyed reliefs a column cuts in the flat engine's ridge at each of `centres`, from under the ridge's underside
 * (`baseplateTopZ`, the slab's top) up, each start overshot by `CAVITY_MOUTH_OVERSHOOT_MM` (the welled ridge takes
 * none: its baseplate has no column, `sculpted/sculptedWalls/sculptedWalls.ridge.ts`). With no
 * boss: the column grown by `COLUMN_KEY_CLEARANCE_MM` round its side and over its top. Under a boss of radius
 * `bossRadiusMm`: the 45-degree cone from the rim at the slab's top to the boss's side, and on up at
 * the boss's radius to its seat where that stands higher. `null` with no column. Caller owns it.
 */
export function columnKeyReliefSolid(mf: ManifoldModule, column: BaseplateColumn, centres: readonly { x: number; y: number }[], baseplateTopZ: number, bossRadiusMm?: number): ManifoldInstance | null {
  const relief = columnKeyRelief(column);
  if (!relief || centres.length === 0) return null;
  // A cut, so a hole: circumscribed (`holeRadiusMm`), its flats stand at its radius, so the column's corners keep the
  // whole clearance.
  const k = holeRadiusMm(1);
  const o = CAVITY_MOUTH_OVERSHOOT_MM;
  let one: ManifoldInstance;
  const cone = bossRadiusMm === undefined ? null : bossColumnRelief(column, bossRadiusMm);
  if (cone) {
    const rim = cone.rimRadiusMm * k, b = cone.bossRadiusMm;
    const profile: [number, number][] = [[0, -o], [rim, -o], [rim, 0]];
    if (cone.topOverBaseplateMm > cone.coneTopMm + 1e-9) {
      profile.push([b * k, cone.coneTopMm], [b * k, cone.topOverBaseplateMm], [0, cone.topOverBaseplateMm]);
    } else {
      const end = cone.coneTopMm + CONE_INTO_BOSS_MM;
      profile.push([(cone.rimRadiusMm - end) * k, end], [0, end]);
    }
    one = mf.Manifold.revolve([profile], HOLE_SEGMENTS);
  } else {
    const r = relief.radiusMm * k;
    const cyl = mf.Manifold.cylinder(relief.topOverBaseplateMm + o, r, r, HOLE_SEGMENTS);
    one = cyl.translate([0, 0, -o]);
    cyl.delete();
  }
  const placed = centres.map((c) => one.translate([c.x, c.y, baseplateTopZ]));
  one.delete();
  if (placed.length === 1) return placed[0];
  const all = mf.Manifold.union(placed);
  placed.forEach((m) => m.delete());
  return all;
}

/** The column each fastener style stands on: the screw's by its head recess, the magnet's by its size. */
function columnsByStyle(recess: HeadRecessProfile, magnet: { diameterMm: number; thicknessMm: number; seatClearanceMm: number }, slabMm: number): Record<string, BaseplateColumn> {
  return {
    screw: baseplateColumnFor({ kind: 'screw', recess }, slabMm),
    magnet: baseplateColumnFor({ kind: 'magnet', ...magnet }, slabMm),
  };
}

/**
 * The solid baseplate `solidGeometry` (a closed mesh: the Manifold conversion throws on one that is not) with the
 * hardware columns unioned on and every hole, recess, pocket and foot pocket cut, as a new geometry. Throws on an
 * empty solid, on a hole of a style it does not know, and where the cutters leave nothing.
 */
export function buildDrilledBaseplateManifold(
  solidGeometry: THREE.BufferGeometry,
  mf: ManifoldModule,
  options: DrilledBaseplateOptions
): THREE.BufferGeometry {
  const toDelete: ManifoldInstance[] = [];
  const track = <T extends ManifoldInstance>(m: T): T => {
    toDelete.push(m);
    return m;
  };

  try {
    const slabSolid = track(bufferGeometryToManifold(solidGeometry, mf));
    if (slabSolid.isEmpty()) throw new Error('baseplate drill: the solid baseplate is empty');
    // The Cutter's holes through the slab alone, first; a blind bore from the slab's top, down its insert hole.
    const holeSolids = (options.holes ?? []).map((h) => track(h.cavity
      ? track(buildCavitySolid(mf, h.cavity.profile)).translate([h.cavity.at.x, h.cavity.at.y, options.zDeskTop])
      : uprightHoleSolid(mf, h.loop, options.zDeskBottom - 1, options.zDeskTop + 1)));
    const baseplateSolid = holeSolids.length > 0 ? track(slabSolid.subtract(track(mf.Manifold.union(holeSolids)))) : slabSolid;

    solidGeometry.computeBoundingBox();
    const bBox = solidGeometry.boundingBox!;
    const zBottom = Math.min(bBox.min.z, options.zDeskBottom, options.zDeskTop);
    const zTop = Math.max(bBox.max.z, options.zDeskBottom, options.zDeskTop);

    // How far a foot's pocket starts under the bottom face, so it opens cleanly, mm.
    const overshoot = 0.5;

    const screwProfile = headRecessProfile(resolveScrewHardware(options.screwSize), options.headStyle);

    // The magnet pocket: the joint's magnet, or the catalog's default for a per-hole magnet.
    const magnet: MagnetJoint = options.magnetJoint ?? magnetJointFor('magnets', undefined, undefined)!;

    const { radiusMm: bumpRadius, depthMm: bumpDepth } = bumponPocketOf(options);
    const feet = options.bumpons ?? [];
    // The leg under each hole's foot, by the hole's position (a foot at a screw stands at its hole's very place); 0 where
    // none stands.
    const legUnder = (x: number, y: number): number =>
      feet.find((foot) => foot.at === 'screw' && foot.x === x && foot.y === y)?.legHeightMm ?? 0;

    const cutters: ManifoldInstance[] = [];
    const columnSolids: ManifoldInstance[] = [];

    // The hardware columns, per style, on the slab's top; every cutter runs
    // through the tallest.
    const columns = columnsByStyle(screwProfile, { diameterMm: magnet.spec.diameterMm, thicknessMm: magnet.spec.thicknessMm, seatClearanceMm: magnet.seatClearanceMm }, options.baseplateThicknessMm);
    const mountColumnMm = Math.max(0, ...feet.map((foot) => (foot.at === 'mount' ? mountInsertColumnMm(foot.bore, foot.legHeightMm, options.baseplateThicknessMm) : 0)));
    const columnMaxMm = Math.max(0, mountColumnMm, ...Object.values(columns).map((c) => c.heightMm));
    // The boss over each screw's column, a box's corner block where given, else the catalog's heat-set boss for the screw: the
    // column's corner is cut to clear its cone relief.
    const wallBossRadiusMm = options.wallBossRadiusMm ?? resolveScrewHardware(options.screwSize).bossOuterDiameter / 2;
    const lowestLegMm = Math.max(0, ...feet.map((foot) => foot.legHeightMm));
    const totalThickness = Math.max(0.1, zTop - zBottom) + columnMaxMm + lowestLegMm;
    const addColumn = (column: BaseplateColumn, style: string, x: number, y: number): void => {
      const bossOver = style === 'screw' ? wallBossRadiusMm : style === 'magnet' && options.magnetJoint ? magnetBossRadiusMm(options.magnetJoint) : undefined;
      const solid = baseplateColumnSolid(mf, column, x, y, options.zDeskTop, bossOver);
      if (solid) columnSolids.push(track(solid));
    };

    // Each hole, on its column, or on its foot's leg with no column.
    for (const f of options.fasteners) {
      const legMm = legUnder(f.x, f.y);
      const legBottomZ = zBottom - legMm;
      if (f.style === 'screw') {
        addColumn(jointColumnFor({ kind: 'screw', recess: screwProfile }, options.baseplateThicknessMm, legMm > 0), f.style, f.x, f.y);
        if (legMm > 0) {
          // On a leg: the head seats under the slab's top by the plastic over it, its recess under that, and the bore at
          // the recess's mouth runs down through the leg to it.
          const faceZ = options.zDeskTop - FASTENER_PLASTIC_MM - screwProfile.depthMm;
          cutters.push(track(placeHeadRecessCutter(mf, screwProfile, f.x, f.y, faceZ, 'up', totalThickness)));
          if (faceZ > legBottomZ - overshoot) cutters.push(track(uprightCylinder(mf, f.x, f.y, legBottomZ - overshoot, faceZ, screwProfile.mouthRadiusMm, true)));
        } else {
          // The head enters the underside: the recess runs up from the bottom face, the clearance hole
          // on through the top and the column.
          cutters.push(track(placeHeadRecessCutter(mf, screwProfile, f.x, f.y, zBottom, 'up', totalThickness)));
        }
      } else if (f.style === 'magnet') {
        const column = jointColumnFor({ kind: 'magnet', diameterMm: magnet.spec.diameterMm, thicknessMm: magnet.spec.thicknessMm, seatClearanceMm: magnet.seatClearanceMm }, options.baseplateThicknessMm, legMm > 0);
        addColumn(column, f.style, f.x, f.y);
        // From the underside (a leg's bottom face) up through the slab (and its column), the lip's top on the column's top.
        cutters.push(track(baseplateMagnetPocketSolid(mf, magnet, f.x, f.y, legBottomZ, options.zDeskTop + column.heightMm)));
      } else {
        throw new Error(`baseplate drill: a hole at (${f.x.toFixed(2)}, ${f.y.toFixed(2)}) has the style '${f.style}', neither a screw nor a magnet`);
      }
    }

    // The feet: each leg unioned under the slab, reaching `COLUMN_FUSE_MM` up into it; in its bottom face (the slab's
    // underside with no leg) the bumpon pocket, from under that face up `bumpDepth`, or the mount leg's insert bore, on
    // its column over the slab's top where the leg and the slab are too short for the insert.
    for (const foot of feet) {
      const bottomZ = zBottom - foot.legHeightMm;
      if (foot.legHeightMm > 0) columnSolids.push(track(uprightCylinder(mf, foot.x, foot.y, bottomZ, zBottom + COLUMN_FUSE_MM, legRadiusMmOf(foot, options.legWidthMm), false)));
      if (foot.at === 'mount') {
        const { bore } = foot;
        const columnMm = mountInsertColumnMm(bore, foot.legHeightMm, options.baseplateThicknessMm);
        if (columnMm > 0) {
          columnSolids.push(track(uprightCylinder(mf, foot.x, foot.y, options.zDeskTop - COLUMN_FUSE_MM, options.zDeskTop + columnMm, mountInsertColumnRadiusMm(bore), false)));
        }
        cutters.push(track(uprightCylinder(mf, foot.x, foot.y, bottomZ - overshoot, bottomZ + bore.depthMm, bore.diameterMm / 2, true)));
      } else {
        const pocket = foot.at === 'screw' && foot.pocketAt ? foot.pocketAt : foot;
        cutters.push(track(uprightCylinder(mf, pocket.x, pocket.y, bottomZ - overshoot, bottomZ + bumpDepth, bumpRadius, true)));
      }
    }

    // The columns on, then one difference; with nothing to cut, the solid as it is, as a new geometry.
    const body = columnSolids.length > 0 ? track(mf.Manifold.union([baseplateSolid, ...columnSolids])) : baseplateSolid;
    if (cutters.length === 0) return manifoldMeshToBufferGeometry(body.getMesh());
    const combinedCutters = track(cutters.length === 1 ? cutters[0] : mf.Manifold.union(cutters));
    const drilledSolid = track(mf.Manifold.difference(body, combinedCutters));

    if (drilledSolid.isEmpty()) throw new Error('baseplate drill: the cutters left no solid');

    return manifoldMeshToBufferGeometry(drilledSolid.getMesh());
  } finally {
    // A lone cutter is tracked twice (itself and as the combined cutter): each handle is freed once.
    for (const m of new Set(toDelete)) m.delete();
  }
}
