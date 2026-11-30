/**
 * wallBossGenerator.webs.ts -- the flat baseplate bosses' webs to the wall (the rule both engines share,
 * `sculpted/sculptedWalls/sculptedWalls.web.ts`). Where a boss or its web would come near a switch's keep-out box the
 * floor is already lower: the pre-build read measured it (`wallBossGenerator.keepOutRaise.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { closestPointOnPolygon2D } from '../baseplatePolygonUtils';
import type { Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { manifoldMeshToBufferGeometry } from '../../manifold/manifoldToThree';
import { disposeSlices, layOutWeb, webSliceHeightMm, webSpanOverSeat, webSolid, sliceShell, type BossWeb } from '../../sculpted/sculptedWalls/sculptedWalls.web';
import { SOLID_SEGMENTS } from '../../shell/shellCavity';
import type { CaseFastenerLocation } from './wallBossGenerator.types';
import { bufferGeometryToManifold } from '../../manifold/manifoldBufferGeometry';
import { bossColumnRelief, bossSeatOverBaseplateMm } from '../baseplateGenerator.columns';
import type { BaseplateColumn } from '../../../../data/baseplateStack';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';

/** A flat boss carries its own bore, so its web is cut back to its side, reaching this far into it, mm. */
const WEB_INTO_BOSS_MM = 0.1;

/** Least gap between a boss (its column, cap and web) and a switch's keep-out box, mm; nearer lowers the floor. */
export const WEB_KEEP_OUT_CLEARANCE_MM = BUILD_TOLERANCE_MM;

/** The baseplate bosses' webs, each boss's own (`sculpted/sculptedWalls/sculptedWalls.web.ts`). */
export interface BaseplateBossWebsResult {
  /** One solid per boss that has a web, for `unionWallBosses`. */
  parts: THREE.BufferGeometry[];
  /** Per boss, its web; `null` where none is built (named in `warnings`). */
  webs: Array<BossWeb | null>;
  warnings: string[];
}

/**
 * The webs of the flat baseplate bosses at `bosses`, read on the walls `walls` before any boss: one solid across the
 * column's full width (its top's, the column widening with the draft) from over the column's cone relief
 * (`bossColumnRelief`) to the column's top, and from its top edge a 45-degree face up to the wall; cut back to the boss's
 * side (the boss carries its own bore). A boss whose web finds no wall stands through the ridge alone and is named.
 * `innerRing` is the wall's inner face at the foot (CCW).
 */
export function baseplateBossWebs(mf: ManifoldToplevel, walls: THREE.BufferGeometry, bosses: readonly CaseFastenerLocation[], p: {
  /** The baseplate's top and the column each boss is seated over (`bossSeatOverBaseplateMm`). */
  baseplateTopZ: number;
  column: BaseplateColumn;
  columnHeightMm: number;
  bossRadiusMm: number;
  tanDraft: number;
  innerRing: readonly Vec2[];
}): BaseplateBossWebsResult {
  const out: BaseplateBossWebsResult = { parts: [], webs: [], warnings: [] };
  if (!bosses.length) return out;
  const seatZ = p.baseplateTopZ + bossSeatOverBaseplateMm(p.column);
  const span = webSpanOverSeat(p.column);
  // A flat column's cone relief can stand higher than the boss's seat; the web's foot clears it, so it never refills it.
  const reliefOverSeatMm = Math.max(0, (bossColumnRelief(p.column, p.bossRadiusMm)?.topOverBaseplateMm ?? 0) - bossSeatOverBaseplateMm(p.column));
  const footMm = reliefOverSeatMm + span.fromMm;
  const topRadiusMm = p.bossRadiusMm + p.columnHeightMm * p.tanDraft;
  const shell = bufferGeometryToManifold(walls, mf);
  const sliced = sliceShell(mf, shell, seatZ, webSliceHeightMm(p.columnHeightMm));
  const inner: Vec2[] = p.innerRing.map((q) => [q[0], q[1]]);
  const innerV = inner.map((q) => new THREE.Vector2(q[0], q[1]));
  const handles: Manifold[] = [shell];
  try {
    bosses.forEach((f, i) => {
      const c: Vec2 = [f.x, f.y];
      const near = closestPointOnPolygon2D(new THREE.Vector2(f.x, f.y), innerV);
      const toWallRad = Math.atan2(near.point.y - f.y, near.point.x - f.x);
      const web = layOutWeb(mf, sliced, {
        c, toWallRad, footLoops: [inner], widthMm: 2 * topRadiusMm, chamferTopMm: span.chamferTopMm, topMm: p.columnHeightMm, climbFromMm: topRadiusMm,
      });
      out.webs.push(typeof web === 'string' ? null : web);
      if (typeof web === 'string') { out.warnings.push(`baseplate screw ${i} at (${f.x.toFixed(2)}, ${f.y.toFixed(2)}) has no web: ${web}; it stands through the ridge alone`); return; }
      // The web's cut-back core: a solid-rule polygon (inscribed, the boss column's own 12-gon on the same angles), so
      // it stays inside the boss and the web keeps its reach into it; never circumscribed.
      const coreCol = mf.Manifold.cylinder(p.columnHeightMm + 2, p.bossRadiusMm - WEB_INTO_BOSS_MM, p.bossRadiusMm - WEB_INTO_BOSS_MM, SOLID_SEGMENTS);
      const core = coreCol.translate([f.x, f.y, seatZ - 1]);
      coreCol.delete();
      const whole = webSolid(mf, web, c, seatZ, footMm);
      const solid = mf.Manifold.difference(whole, core);
      handles.push(core, whole, solid);
      out.parts.push(manifoldMeshToBufferGeometry(solid.getMesh()));
    });
    return out;
  } finally {
    disposeSlices(sliced);
    handles.forEach((m) => m.delete());
  }
}
