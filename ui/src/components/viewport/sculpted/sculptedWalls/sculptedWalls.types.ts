/**
 * sculptedWalls.types.ts -- the sculpted walls' data: parameters and their defaults, the flange's and the lip's
 * parameters, the working soup the band removal and the stitch edit, and what the build returns, the defects it was
 * built with named among it (`SculptedWallsResult.issues`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2, Vec3 } from 'manifold-3d';
import type { StandoffScrewSize } from '@/data/hardwareCatalog';
import type { CTri } from '../sculptedPlate/sculptedPlate.types';
import type { BaseplateColumn } from '../../../../data/baseplateStack';

export type { CTri };

// =============================================================================
// Parameters
// =============================================================================

/** One screw hole of the flange, in plan. */
interface FlangeHolePosition {
  x: number;
  y: number;
}

/** The flange: one extra row in the wall grid at the flange height, offset outward by the flange
 * width, extruded by the flange thickness, screw holes as 2D holes in its annulus. Off by default. */
export interface SculptedFlangeParams {
  enabled: boolean;
  /** Height of the flange's underside above the floor plane, mm (0: the flange sits on the desk). */
  heightMm: number;
  /** Outward offset of the flange's outer edge from the wall's outer face, mm. */
  widthMm: number;
  /** Flange thickness, mm. */
  thicknessMm: number;
  /** The catalog screw size; the hole is the catalog's panel clearance diameter
   * (`resolveScrewHardware(size).plateDiameter`, `data/hardwareCatalog.ts`). */
  screwSize: StandoffScrewSize;
  /** Hole centres in plan (the same `{x, y}` positions the flat faceplate's fasteners carry). When
   * empty, `holeCount` holes are placed by the flange's own rule (`sculptedWalls.flange.ts`). */
  holes: FlangeHolePosition[];
  /** How many holes the placement rule spreads along the flange when `holes` is empty (default 4). */
  holeCount: number;
  /** Least material between a hole's edge and either edge of the annulus, mm; a hole closer than
   * this is skipped and named in the log. */
  holeMarginMm: number;
}

/** The baseplate mode's lip (the flange and the baseplate are two mounting modes). Off by default, so the module
 * builds the plain walls; the shell turns it on whenever the flange is off. With it on, the foot of the wall is vertical, its
 * full thickness, from `WALL_DESK_GAP_MM` over the floor up to `baseTopZ`, and a ridge on its inner face bears
 * on the baseplate's top, floor + `baseplateThicknessMm` (`sculptedWalls.ridge.ts`). */
export interface SculptedLipParams {
  enabled: boolean;
  /** The baseplate's thickness (the store's `baseplateThicknessMm`): the ridge's underside and the
   * bosses' seat stand this far over the floor. */
  baseplateThicknessMm: number;
  /** The baseplate joint's column on this thickness (`jointColumnFor`: a screw's or a magnet's, and how far it would
   * stand over the slab's top, mm): the walls refuse any (`refuseColumnsThroughRidge`, `sculptedWalls.ridge.ts`). */
  jointColumn: Pick<BaseplateColumn, 'kind' | 'heightMm'>;
}

export interface SculptedWallsParams {
  /** The shoulder: a column's path leaves the plate's edge along the plate
   * top and turns through a true round of this one radius until it heads down at the glide angle, then runs straight
   * to the floor; the floor end stands where that lands, or the largest round that fits a shorter drop
   * (`sculptedWalls.skins.ts` `shoulderReachMm`, `sculptedWalls.profile.ts`), mm. Raw: no cap. */
  shoulderRadiusMm: number;
  /** The glide: the straight run from the round to the floor leans out by this off plumb,
   * degrees; 0 is plumb below the round. Raw: no cap. */
  glideDeg: number;
  /** The departure disparity, 0 to 100: at a station whose plate top departs off the desk's horizontal, up or down, the
   * round leaves at that angle times (1 - this / 100) (`sculptedWalls.rim.ts` `departed`); 0 leaves along the plate top,
   * 100 level from the plate's edge. A station departing level is never touched. The same share drives the plumb
   * rule: over a face that leans out the stations' top is pushed that share of
   * the way to standing over the face's bottom (`sculptedWalls.plumbTops.ts`). */
  departureDisparity: number;
  /** The surface relax: how many passes the outer skin's interior samples move toward their four
   * neighbours' mean, and by what share (`sculptedWalls.relax.ts`); 0 passes relaxes nothing. Raw. */
  relaxPasses: number;
  relaxLambda: number;
  /** The rows over which the relax's share ramps up from the pinned foot row; it is full down to the floor row. Raw. */
  relaxRampRows: number;
  /** The footer loop's smoothing radius: the plate outline is pushed out by the
   * base distance plus this and pulled in by this, round joins, so its inside corners come back rounded at this
   * (`sculptedWalls.footer.ts`), mm. 26 by eye on the 4x5. Raw. */
  footerSmoothingMm: number;
  /** The facet rule (the viewport shows what the printer makes): a plate edge
   * segment whose stretch of the footer line bows from the chord between its two floor ends by more than this gets
   * stations along it, as many as bring every piece's bow under it (`sculptedWalls.footer.ts` `runPieces`), mm. */
  facetSagMm: number;
  /** Outer face to inner face at the floor: the inner end is the outer's moved in by this, mm. */
  thicknessMm: number;
  /** The flange's sampling, and the floor ends' spacing round a convex corner's fan: a fan steps by the angle this spans
   * at the furthest a column's end can stand from its foot (the shoulder's widest reach, twice its radius); and how
   * far apart along the footer line a reflex corner's two faces' places must be for the corner to
   * keep its fan (`reflexCorners`); and the rise rule's step (`riseStepMm` in
   * `sculptedWalls.build.ts`): a plate edge run gets a station for every this much its top edge rises, mm. */
  dotSpacingMm: number;
  /** Samples per column on the profile, spaced by arc length. */
  curveRows: number;
  /** The floor plane (the desk), z in mm relative to Z0. `null`: the plate's
   * lowest vertex minus `floorRaiseMm`. */
  floorZ: number | null;
  /** Used when `floorZ` is `null`. */
  floorRaiseMm: number;
  /** Clipper2 Round joins: segments per 360 degrees (the flange and the footer loop). */
  roundSegments: number;
  /** A face is on the perimeter band when its vertices lie within this of a loop edge's quad. */
  bandTolMm: number;
  /** ... and its normal is not within this of the local up (top and bottom faces stay). */
  bandUpDeg: number;
  /** Consecutive rim vertices within this of each other are closed by their own fan. */
  clusterMm: number;
  flange: SculptedFlangeParams;
  lip: SculptedLipParams;
}

export const DEFAULT_SCULPTED_FLANGE_PARAMS: Readonly<SculptedFlangeParams> = Object.freeze({
  enabled: false,
  heightMm: 0,
  widthMm: 8,
  thicknessMm: 3,
  screwSize: 'M2' as StandoffScrewSize,
  holes: [] as FlangeHolePosition[],
  holeCount: 4,
  holeMarginMm: 1.2,
});

export const DEFAULT_SCULPTED_LIP_PARAMS: Readonly<SculptedLipParams> = Object.freeze({
  enabled: false,
  baseplateThicknessMm: 2.5,
  jointColumn: { kind: 'screw' as const, heightMm: 0 },
});

export const DEFAULT_SCULPTED_WALLS_PARAMS: Readonly<SculptedWallsParams> = Object.freeze({
  shoulderRadiusMm: 12,
  glideDeg: 10,
  departureDisparity: 50,
  relaxPasses: 6,
  relaxLambda: 0.5,
  relaxRampRows: 5,
  footerSmoothingMm: 26,
  facetSagMm: 0.1,
  thicknessMm: 3,
  dotSpacingMm: 2,
  curveRows: 32,
  floorZ: null,
  floorRaiseMm: 8,
  roundSegments: 32,
  bandTolMm: 0.15,
  bandUpDeg: 45,
  clusterMm: 0.2,
  flange: DEFAULT_SCULPTED_FLANGE_PARAMS,
  lip: DEFAULT_SCULPTED_LIP_PARAMS,
});

// =============================================================================
// The working soup: the plate mesh the band removal and the stitch edit
// =============================================================================

/** The plate as the wall build edits it: flat xyz (the plate's float32 values widened, new
 * vertices appended in double), triangles, which are live, and the opening's directed boundary. */
export interface WallSoup {
  V: number[];
  T: CTri[];
  live: boolean[];
  /** The plate's input kind per original triangle (appended split halves inherit it). */
  kind: string[];
  /** Directed boundary edges `a>b` of the live plate with the band taken out. */
  bd: Set<string>;
  /** The live triangle on each boundary edge (undirected key). */
  bdTriOf: Map<string, number>;
}

/** What a perimeter edge is: a side of one socket, a side of the loft between sockets, a side between two owners of
 * the plan (a thumb web), or the edge a notch fill leaves. */
export const PERIMETER_EDGE_KINDS = ['socket side', 'loft side', 'thumb web side', 'fill'] as const;
export type PerimeterEdgeKind = (typeof PERIMETER_EDGE_KINDS)[number];

/** The perimeter the band is measured against: the plan's boundary walk after the notch fill, as
 * the plan holds it (the socket bodies' own vertices). */
export interface WallPerimeter {
  top: Vec3[];
  bot: Vec3[];
  kinds: PerimeterEdgeKind[];
}

// =============================================================================
// Output
// =============================================================================

/** One skin as stitched, for the walls' log. */
export interface WallSkinReport {
  columns: number;
  snapped: number;
  inserted: number;
  cells: number;
  quads: number;
  clusterTris: number;
  tris: number;
  dropMm: [number, number];
}

export interface SculptedWallsResult {
  /** Flat xyz, numProp 3: the shell Manifold's `getMesh()`, the bare walls (the walls read no part). */
  mesh: { vertProperties: Float32Array; triVerts: Uint32Array };
  /** The walls' own triangles, apart from the plate's (`mesh` is these and the plate's remainder in one solid): the two
   * skins and the floor, the flange or the lip, as stitched. An open surface: its two rims are the plate's opening. */
  ownMesh: { vertProperties: Float32Array; triVerts: Uint32Array };
  floorZ: number;
  /** The walls' bottom outer loop in plan: the outer skin's ends, or the flange's outer edge with the flange on. What
   * stands in front of the case (the wrist rest) is built from it. */
  outline: Vec2[];
  /** The genus the shell must have: the plate's (0, its placeholders are plain boxes), plus one per flange screw hole. */
  expectedGenus: number;
  /** The baseplate mode's foot and ridge; `null` without the lip. */
  lip: SculptedLipResult | null;
  /** Each skin's columns as built (relaxed and mitered), in station order round the opening, each from its foot at the
   * plate's edge down to its end on the floor or the plinth's top: the walls' own surfaces, which the bosses read. */
  skins: { outer: Vec3[][]; inner: Vec3[][] };
  /** The defects the walls were built with, each named with where it is and its number (the walls never
   * throw; the shell's verdict and the plate check carry them): a perimeter edge the band
   * found no face on, footer stations that ran back, a ridge that folds, a flange screw hole
   * not cut. Empty on a clean build. A wall that cannot be built at all throws
   * here and the shell's walls stage names it instead (`sculptedShell.build.ts`). */
  issues: string[];
  /** The keys each issue names, one list per issue in order (empty when it names none). */
  issueKeyIds: string[][];
  /** Per issue in order, true for an error: the walls are drawn as built but are no solid there (the inner skin come
   * back through the outer), and the bar's line stops an export; false for a defect that does not. */
  issueErrors: boolean[];
  /** The rim, the miter, the skins, the profile, the floor and the soup, as built: one line each. */
  log: string[];
}

/** What the lip mode (`sculptedWalls.ridge.ts`) hands on: the baseplate's top and the two rings (CCW, index for
 * index). */
export interface SculptedLipResult {
  /** The baseplate's top, floor + its thickness: the ridge's underside, where the bosses sit. */
  baseplateTopZ: number;
  /** The ridge's inner face from the baseplate's top to the ridge's top (the inner ring pulled in by
   * `RIDGE_OUT_MM`; the baseplate generator's footprint, and what the bosses stand against). */
  ridgeRing: Vec2[];
  /** The inner skin's floor ends: the wall's inner face, straight down to the wall's bottom. */
  innerRing: Vec2[];
}

/** The plate edge: its soup vertices and their points, counter-clockwise in plan, no two in a row at one point, and
 * each segment's surface (`surface[k]`, from vertex `k` to `k + 1`: the unit normal of the live plate triangle on it). */
export interface PlateEdge { ids: number[]; points: Vec3[]; surface: Vec3[] }
