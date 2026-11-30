/**
 * shellChecks.types.ts -- the verdict shapes of the checks on a built solid: one result per check, so
 * each check module (`shellChecks.topology.ts`, `.aperture.ts`, `.intersect.ts`, `.thickness.ts`) is
 * self-contained, and the combined `ShellVerdict` a caller composes from them (the hardware gauge,
 * `hardwareGauge/hardwareGauge.checks.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** One failed reading, as a line. */
export interface ShellCheckIssue {
  message: string;
}

/** Components, genus against expected and volume; with the pre-constructor edge check (`checkSoupEdges` in
 * `shellChecks.topology.ts`) handed in, its unmatched edges are an issue too. */
export interface TopologyCheckResult {
  pass: boolean;
  components: number;
  genus: number;
  expectedGenus: number;
  volumeMm3: number;
  issues: ShellCheckIssue[];
}

/** Per-socket switch envelope obstruction (the switch's envelope intersected with the solid), max
 * 1e-3 mm3 (`OBSTRUCTION_TOLERANCE_MM3`). */
export interface ApertureCheckResult {
  pass: boolean;
  maxObstructionMm3: number;
  issues: ShellCheckIssue[];
}

/** Self-intersecting triangle pairs, the 0.05 mm seam-sliver straddle rule. Pairs whose straddle runs under
 * 1e-3 mm (a numerical graze) never count. */
export interface IntersectCheckResult {
  pass: boolean;
  hits: number;
  issues: ShellCheckIssue[];
}

/** One tier's minimum and where it is. */
export interface ThicknessTier {
  minMm: number;
  minAtDescription: string;
  /** Where the minimum is, `[x, y, z]` (the plate check names the socket nearest it); `null` with no sample. */
  minAt?: [number, number, number] | null;
}

/** The two-tier thin-wall sampler's result. FAIL tier (exit face within 15 degrees of opposed, a
 * slab's far side) is asserted at `minWallMm` (2 x the line width); REPORT tier (within 45 degrees, a ridge) is its
 * minimum alone and never fails the check. */
export interface ThicknessCheckResult {
  pass: boolean;
  minWallMm: number;
  fail: ThicknessTier;
  report: ThicknessTier;
  issues: ShellCheckIssue[];
}

/** One key's cap striking the case: the depth of the strike (mm, over the swept box's floor) and its highest point
 * in the socket's own frame. */
export interface CapStrike {
  keyId: string;
  depthMm: number;
  point: [number, number, number];
}

/** Keycaps striking the case: a `strikes` entry per key. */
export interface CapStrikeCheckResult {
  pass: boolean;
  strikes: CapStrike[];
}

/** What the welled export reads of its one solid beyond the tripwire: the thin-wall sampler, the socket nearest its
 * minimum (`nearestSocketOf`, named and lit on the bar's line; `null` with no minimum placed) and the cap sweep. */
export interface ExportShellChecks {
  thin: ThicknessCheckResult;
  thinNearest: { keyId: string; distanceMm: number } | null;
  capStrike: CapStrikeCheckResult;
}

/** The combined verdict of every check on one solid. `thickness` is `null` where the caller did not run
 * the sampler (0.5 to 2.4 s per plate or shell); a `null` thickness result never fails `pass` by itself. */
export interface ShellVerdict {
  pass: boolean;
  topology: TopologyCheckResult;
  aperture: ApertureCheckResult;
  intersect: IntersectCheckResult;
  thickness: ThicknessCheckResult | null;
}
