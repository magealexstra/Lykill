/**
 * sculptedWalls/ -- the sculpted engine's walls, built as ribbons: the
 * plate's perimeter band removed and the opening walked, then one rule per stage (`sculptedWalls.build.ts`): the
 * stations at the plate edge's vertices (`sculptedWalls.rimStations.ts`), the rim at each (`sculptedWalls.rim.ts`), the
 * reach of a round and a glide (`sculptedWalls.skins.ts`), the footer line every floor end stands on
 * (`sculptedWalls.footer.ts`), the profile of both skins' columns (`sculptedWalls.profile.ts`), the outer skin's relax
 * (`sculptedWalls.relax.ts`) and plan-only miter (`sculptedWalls.miter.ts`), the inner skin held under the finished
 * outer one (`sculptedWalls.skins.ts`) and the stitch (`sculptedWalls.stitch.ts`),
 * an optional flange, one Manifold constructor call. The baseplate mode adds the lip, the ridge the baseplate bears on
 * (`sculptedWalls.ridge.ts`), and the screw bosses fused to the inner wall (`sculptedWalls.bosses.ts`), placed by the
 * screw rule both engines share (`shell/shellScrews/`), each tied to the wall by its web (`sculptedWalls.web.ts`).
 * The walls never throw to the shell: a defect is named on the result's `issues`, and a wall that
 * cannot be built is named by the shell's walls stage. Pure: no store, no React.
 *
 * Exports only what has a reader outside the family; a module that reads one file of the family imports it directly.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { buildSculptedWalls } from './sculptedWalls.build';
export {
  DEFAULT_SCULPTED_FLANGE_PARAMS,
  DEFAULT_SCULPTED_WALLS_PARAMS,
  type SculptedFlangeParams,
  type SculptedLipResult,
  type SculptedWallsResult,
} from './sculptedWalls.types';
export { BASEPLATE_SLIP_MM, boreSolid, drillWallBosses, headRuleBossPlaces, KEEP_OUT_CLEARANCE_MM, planWallBosses, wallBossTakenSpans, type BossKeepOut, type HeadRuleBossPlace, type WallBossPlan } from './sculptedWalls.bosses';
