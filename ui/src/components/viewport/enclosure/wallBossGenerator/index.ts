/**
 * Wall-boss generator: the heat-set-insert boss embedded in a flat sidewall, for the two wall-embedded fastener
 * attachment types, and where its cavity, web and ledge go.
 * - Faceplate boss: the screw enters from above through the faceplate, the cavity opens up at the wall top and the
 *   boss hangs from it. The case prints floor-down, so its underside is an overhang: a cone rising at 45 degrees in
 *   every direction from one point toward the wall's inner face (`flat/flatEdits/flatEdits.bossFit.ts`,
 *   `faceplateBossContact`), `CAVITY_END_CLEARANCE_MM` under the cavity's closed end, ending at the wall or clipped
 *   flat at the floor plane (the baseplate's top plus the boss's box, `BOSS_BOX_MM.side`), whichever comes first. Where
 *   the wall stands off the column above that plane, the boss reaches out to it as a web tapering from the column.
 * - Baseplate boss: the screw enters from below through the baseplate, the cavity opens down and the boss rises from
 *   its seat on the baseplate's column, a full round from foot to top (`computeWallBossColumnHeight` tall all round).
 *   A flat case prints top-down, so its free end faces the bed: over the column it ends in a 45-degree cap to a point
 *   on its axis, clipped flat at the ceiling under the plate. Its foot stands through the plain ridge (`keyFlatRidge` cuts only the
 *   keyed relief) and the web ties it to the wall up its height and on at 45 degrees above it (`baseplateBossWebs`, the rule both
 *   engines share, `sculpted/sculptedWalls/sculptedWalls.web.ts`). A boss, its cap, its web or its 45 that would
 *   enter a switch's keep-out box lowers the floor by what that boss needs, read in plan and height before the walls
 *   are lofted (`baseplateBossKeepOutRaise`): the side is built once on that floor, nothing clipped, nothing skipped.
 * - Stadium (the hidden-screw faceplate): in a faceplate boss's place, a ledge proud of the wall's inner face that
 *   the screw comes up through from the open bottom into the plate's insert (`wallBossGenerator.stadium.ts`; the
 *   rule is `flat/flatEdits/flatEdits.hiddenScrews.ts`).
 *
 * The cavity is a `shell/shellCavity` profile (the insert's installation hole, or a magnet pocket), wound into the
 * mesh step by step. The boss stands `CAVITY_END_CLEARANCE_MM` beyond the cavity's closed end, and a clip never
 * comes closer than that; the side clearance is to the case's outer face, which the boss placement keeps
 * (`flat/flatEdits/flatEdits.bossFit.ts`: a baseplate boss the catalog's `exteriorClearanceMm` at every height).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export {
  type CaseFastenerLocation,
} from './wallBossGenerator.types';

export {
  computeWallBossColumnHeight,
  faceplateBossClipDepthMm,
  mergeNonIndexedGeometries,
  buildWallBossesGeometry,
  unionWallBosses,
} from './wallBossGenerator.build';

export {
  WALL_BOSS_SPLIT_CLEARANCE_MM,
  faceplateBossConeDepthMm,
  baseplateBossCapTopMm,
  wallBossPairsCollide,
  splitCollidingBossFasteners,
  computeWallBossPerimeterInsetMm,
  projectPointToPerimeterInset,
  insetFastenersToWallPerimeter,
  separateWallBossPairsAlongPerimeter,
} from './wallBossGenerator.placement';

export {
  WEB_KEEP_OUT_CLEARANCE_MM,
  baseplateBossWebs,
} from './wallBossGenerator.webs';

export { baseplateBossKeepOutRaise } from './wallBossGenerator.keepOutRaise';

export { cutCaseMagnetPockets } from './wallBossGenerator.magnet';

export { buildHiddenScrewStadiums } from './wallBossGenerator.stadium';
