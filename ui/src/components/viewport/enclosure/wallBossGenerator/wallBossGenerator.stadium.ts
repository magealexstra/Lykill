/**
 * wallBossGenerator.stadium.ts -- the hidden-screw faceplate's stadiums (flat engine): in place
 * of a faceplate boss, a stadium standing proud of the wall's inner face, the screw coming up through it from the
 * case's open bottom into the insert in the plate's underside. The rule and its numbers are
 * `flat/flatEdits/flatEdits.hiddenScrews.ts`.
 *
 * One stadium, built the subtractive way (whole blocks, then cuts):
 *   - in plan, the hull of the round end (`stadiumRadiusMm` round the screw's axis) and the same circle carried
 *     out through the wall along the direction to its nearest point, cut back to the middle of the wall (the top
 *     outer loop inset by half the wall), so it fuses with the wall and never reaches its outer face;
 *   - extruded from its top (`flatZ`: the boss's box's air gap under the plate's flat, where the insert column ends) down to the lowest its underside
 *     reaches, never under the baseplate's top;
 *   - its underside cut flat `thicknessMm` under the flat over the run (the head's side of the line through the run's
 *     edge nearest the wall, across the wall's direction), and toward the wall falling at 45 degrees from that line,
 *     so no part of it is flatter than 45 degrees but the flat the head bears on, and none enters the run;
 *   - the screw's clearance hole through it;
 *   - where the flat stands under the wall's top (a hanging column in the plate), the chamfer
 *     (`hiddenStadiumChamfer`): a solid wedge on the stadium's top, in plan the stadium less the plate's column disc,
 *     from the flat up to the wall's top. It is `baseMm` (2 mm, or the gap if less) thick at the stadium's far edge
 *     and rises at 45 degrees toward the wall to the wall's top, so the top-down print needs no support.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Vec2, Vec3 } from 'manifold-3d';
import { manifoldMeshToBufferGeometry } from '../../manifold/manifoldToThree';
import { DEFAULT_ROUND_SEGMENTS, normalizeCcw } from '../../shell/outline2d';
import { HOLE_SEGMENTS, SOLID_SEGMENTS, holeRadiusMm } from '../../shell/shellCavity';
import { hiddenStadiumChamfer, type HiddenScrewRule } from '../../flat/flatEdits/flatEdits.hiddenScrews';

/** How far the 45-degree cut's block reaches each way, mm: past any stadium. */
const CUT_REACH_MM = 20;

/** What one half's stadiums are built from. */
export interface HiddenScrewStadiumInput {
  /** The wall's top outer loop (the plate outline the wall stands on), CCW. */
  topOuter: readonly { x: number; y: number }[];
  wallThicknessMm: number;
  /** The flat the stadium's top meets (`hiddenScrewFlatZ`). */
  flatZ: number;
  /** The wall's top (z): the flat's own height or above it; the chamfer fills between the two. */
  wallTopZ: number;
  /** The baseplate's top: nothing of a stadium goes under it. */
  baseplateTopZ: number;
  rule: HiddenScrewRule;
}

/** The unit direction from `c` to the nearest point of `loop`. */
function towardLoop(loop: readonly { x: number; y: number }[], c: { x: number; y: number }): { x: number; y: number } {
  let best = { x: c.x + 1, y: c.y, d: Infinity };
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * ex + (c.y - a.y) * ey) / l2)) : 0;
    const x = a.x + ex * u;
    const y = a.y + ey * u;
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < best.d) best = { x, y, d };
  }
  const d = best.d > 1e-9 && Number.isFinite(best.d) ? best.d : 1;
  return { x: (best.x - c.x) / d, y: (best.y - c.y) / d };
}

/** One stadium at `c` (see the file header), `null` where the flat stands at or under the baseplate's top. The
 * caller owns the result. */
function stadiumSolid(mf: ManifoldToplevel, c: { x: number; y: number }, midWall: CrossSection, p: HiddenScrewStadiumInput): Manifold | null {
  const { rule, flatZ } = p;
  const n = towardLoop(p.topOuter, c);
  const handles: Array<Manifold | CrossSection> = [];
  const keep = <T extends Manifold | CrossSection>(h: T): T => {
    handles.push(h);
    return h;
  };
  try {
    const reach = rule.axisOffWallMm + p.wallThicknessMm + rule.stadiumRadiusMm;
    // The stadium's two round ends are solids: `SOLID_SEGMENTS`, vertices on the radius.
    const end = keep(keep(mf.CrossSection.circle(rule.stadiumRadiusMm, SOLID_SEGMENTS)).translate([c.x, c.y]));
    const far = keep(keep(mf.CrossSection.circle(rule.stadiumRadiusMm, SOLID_SEGMENTS)).translate([c.x + n.x * reach, c.y + n.y * reach]));
    const plan = keep(keep(mf.CrossSection.hull([end, far])).intersect(midWall));
    // The underside under the head; toward the wall it falls 1 mm per mm from the run's edge, as far as the plan reaches.
    const underZ = flatZ - rule.thicknessMm;
    const fallMm = reach - rule.runRadiusMm + rule.stadiumRadiusMm;
    const bottomZ = Math.max(p.baseplateTopZ, underZ - fallMm);
    if (!(flatZ - bottomZ > 1e-6)) return null;
    const block = keep(keep(plan.extrude(flatZ - bottomZ)).translate([0, 0, bottomZ]));
    // The cut: below the underside on the head's side of the run's edge, below the 45-degree face on the wall's.
    const t = { x: -n.y, y: n.x };
    const o = { x: c.x + n.x * rule.runRadiusMm, y: c.y + n.y * rule.runRadiusMm };
    const lowZ = Math.min(bottomZ, underZ - CUT_REACH_MM) - 1;
    const at = (u: number, s: number, z: number): Vec3 => [o.x + n.x * u + t.x * s, o.y + n.y * u + t.y * s, z];
    const cutPoints: Vec3[] = [];
    for (const s of [-CUT_REACH_MM, CUT_REACH_MM]) {
      cutPoints.push(
        at(-CUT_REACH_MM, s, underZ), at(0, s, underZ), at(CUT_REACH_MM, s, underZ - CUT_REACH_MM),
        at(-CUT_REACH_MM, s, lowZ), at(CUT_REACH_MM, s, lowZ),
      );
    }
    const cut = keep(mf.Manifold.hull(cutPoints));
    // The screw's clearance hole: a hole, circumscribed so its flats stand at the clearance radius.
    const holeR = holeRadiusMm(rule.clearanceRadiusMm);
    const hole = keep(keep(mf.Manifold.cylinder(flatZ - lowZ + 2, holeR, holeR, HOLE_SEGMENTS)).translate([c.x, c.y, lowZ - 1]));
    const shaped = keep(block.subtract(cut));
    const drilled = keep(shaped.subtract(hole));
    const chamfer = hiddenStadiumChamfer(flatZ, p.wallTopZ);
    if (!(chamfer.gapMm > 1e-6)) return drilled.translate(0, 0, 0);
    // The chamfer wedge: the stadium's plan less the plate's column disc (the plate fills that, insert hole and all),
    // from the flat up the gap, under the 45-degree plane that is `baseMm` over the flat at the far edge (`-stadiumRadiusMm`
    // from the axis) and rises toward the wall.
    // The plate's column disc, the solid polygon the plate makes (`flatPlate.insertColumns.ts`, `SOLID_SEGMENTS`).
    const column = keep(keep(mf.CrossSection.circle(rule.columnRadiusMm, SOLID_SEGMENTS)).translate([c.x, c.y]));
    const wedgePlan = keep(plan.subtract(column));
    const wedgeBlock = keep(keep(wedgePlan.extrude(chamfer.gapMm)).translate([0, 0, flatZ]));
    const slopeZ = (u: number): number => flatZ + chamfer.baseMm + (u + rule.stadiumRadiusMm);
    const atAxis = (u: number, s: number, z: number): Vec3 => [c.x + n.x * u + t.x * s, c.y + n.y * u + t.y * s, z];
    const aboveZ = Math.max(p.wallTopZ, slopeZ(CUT_REACH_MM)) + 1;
    const abovePoints: Vec3[] = [];
    for (const s of [-CUT_REACH_MM, CUT_REACH_MM]) {
      abovePoints.push(
        atAxis(-CUT_REACH_MM, s, slopeZ(-CUT_REACH_MM)), atAxis(CUT_REACH_MM, s, slopeZ(CUT_REACH_MM)),
        atAxis(-CUT_REACH_MM, s, aboveZ), atAxis(CUT_REACH_MM, s, aboveZ),
      );
    }
    const aboveSlope = keep(mf.Manifold.hull(abovePoints));
    const wedge = keep(wedgeBlock.subtract(aboveSlope));
    return mf.Manifold.union([drilled, wedge]);
  } finally {
    handles.forEach((h) => h.delete());
  }
}

/** The stadiums of a half, and the holes whose stadium was left out. */
export interface HiddenScrewStadiums {
  /** One flat-shaded non-indexed mesh per stadium built. */
  parts: THREE.BufferGeometry[];
  /** The places in `holes` of the screws left with no stadium: the flat they bear on stands at or under the baseplate's
   * top, so there is no room under it. */
  skipped: number[];
}

/**
 * One stadium per hole of `holes`, each as a flat-shaded non-indexed mesh, for the half's union with its bosses
 * (`unionWallBosses`); a hole whose stadium cannot stand is named in `skipped`, never dropped without a word. It
 * deletes every WASM handle it makes.
 */
export function buildHiddenScrewStadiums(
  mf: ManifoldToplevel,
  holes: readonly { x: number; y: number }[],
  p: HiddenScrewStadiumInput,
): HiddenScrewStadiums {
  const result: HiddenScrewStadiums = { parts: [], skipped: [] };
  if (holes.length === 0 || p.topOuter.length < 3) return result;
  const outer = new mf.CrossSection([normalizeCcw(p.topOuter.map((q) => [q.x, q.y] as Vec2))], 'Positive');
  const midWall = outer.offset(-p.wallThicknessMm / 2, 'Round', 2, DEFAULT_ROUND_SEGMENTS);
  try {
    holes.forEach((c, i) => {
      const solid = stadiumSolid(mf, c, midWall, p);
      if (!solid) {
        result.skipped.push(i);
        return;
      }
      try {
        const indexed = manifoldMeshToBufferGeometry(solid.getMesh());
        const flat = indexed.index ? indexed.toNonIndexed() : indexed; // already flat, as it is
        if (flat !== indexed) indexed.dispose();
        flat.computeVertexNormals();
        result.parts.push(flat);
      } finally {
        solid.delete();
      }
    });
    return result;
  } finally {
    outer.delete();
    midWall.delete();
  }
}
