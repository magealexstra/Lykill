/**
 * shellScrews.types.ts -- the screw rule both engines share: its two settings, its inputs and what it returns.
 *
 * Coordinates: right-handed, Z-up, mm, per-body origin, one flat plane (`ui/src/types/lykillBoard.ts`).
 * A loop is a plan (XY) polygon, implicitly closed (the last point is not repeated), either winding.
 *
 * Engine-neutral by contract: no store, no three.js, no WASM anywhere in this family.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A plan point, mm. */
export type ScrewLoopPoint = readonly [number, number];

/**
 * THE BOSS'S BOX: a boss is a placed thing like any other, and its keep-out is its solid (the column with its draft, the
 * cap or the cone, the web; a hidden screw's stadium) offset per face, mm. A SCREW boss stands `screwFace` off on its
 * ATTACHMENT FACE, the insert face that meets the plate's screw column: the air gap the screw pulls the plate across,
 * so the plate seats tight on the wall. A MAGNET boss stands `magnetFace` off there: it sits flat on the plate, since
 * magnets hold by contact. Every other face stands `side` off (its sides and its free end); the wall side stands none,
 * as the boss unions with the wall. Everything that stands off a boss reads it: the plate's column, the floor under
 * the PCB, the PCB's outline in plan, the parts' boxes and the cutters' holes. A mount's arm is not kept off: it unions
 * with the boss.
 */
export const BOSS_BOX_MM = Object.freeze({ side: 1, screwFace: 1, magnetFace: 0 });

/** The boss's box on its attachment face, by the joint's fastener (`BOSS_BOX_MM`), mm. */
export const bossFaceGapMm = (kind: 'screw' | 'magnet'): number => (kind === 'screw' ? BOSS_BOX_MM.screwFace : BOSS_BOX_MM.magnetFace);

/** A screw stands wherever the band turns more than this, its corner's turn summed, degrees. */
export const SCREW_CORNER_MIN_DEG = 20;
/** A run of wall between two consecutive screws longer than this, measured along the wall, takes one at its centre,
 * and each half again while it is still longer, mm. */
export const SCREW_LONG_RUN_MM = 200;

/** An encoder's nearest stretch of wall is every wall point this close to the nearest distance from the wall to the
 * encoder, mm: the build tolerance, the least a printer can tell apart. */
export const SCREW_ENCODER_NEAR_MM = 0.4;

/** An encoder on the half: its key's box in plan, in the loop's frame, and its name for the logs. */
export interface ScrewEncoder {
  name: string;
  box: readonly ScrewLoopPoint[];
}

/** What the rule reads besides the loop and its taken spans. */
export interface ScrewRuleInput {
  /** The boss's own width, its outer diameter, mm: a band edge at least this long parts two corners, and an encoder's
   * stretch of wall reaches a boss's radius past its nearest wall. */
  bossWidthMm: number;
  /** The half's encoders (`ScrewEncoder`); none: an empty list. */
  encoders: readonly ScrewEncoder[];
  /** The count the user asks for (0 asks nothing): screws past the rule's own, each at the middle of the longest run;
   * a count at or under the rule's own changes nothing. */
  askedCount: number;
}

/** What the screw count's control reads of a half: the screws the rule places by itself (`ScrewRuleResult.ownCount`) and
 * the loop's perimeter, mm. */
export interface ScrewCountRead {
  ownCount: number;
  perimeterMm: number;
  /** The boss's width the rule was run with (`ScrewRuleInput.bossWidthMm`), mm. */
  bossWidthMm: number;
}

/** The most screws a loop can be asked for: one per boss width of its perimeter, so no two asked screws would need to
 * stand closer than a boss's width. Never under `ownCount`. */
export function screwCountCeiling(read: ScrewCountRead): number {
  return Math.max(read.ownCount, Math.floor(read.perimeterMm / read.bossWidthMm));
}

/** Why a screw is where it is: a corner of the band (`corner`); an encoder on the band (`encoder`); the centre of a long
 * run (`long-run`); or the middle of the longest run where the loop had fewer than the count asked (`asked`). */
type ScrewAnchorReason = 'corner' | 'encoder' | 'long-run' | 'asked';

/** One screw of the rule, a point on the loop. */
export interface ScrewAnchor {
  /** Arc length from the loop's first point, along the loop's own order, mm, in [0, perimeter). */
  arcMm: number;
  x: number;
  y: number;
  reason: ScrewAnchorReason;
  /** A short human label for logs and reports. */
  label: string;
}

/** A stretch of the loop no screw may stand on (a part's box or a cutter's hole meets the boss's box there): from
 * `fromMm` forward along the loop's own order to `toMm`, arc lengths from its first point, mm. */
export interface ScrewTakenSpan {
  fromMm: number;
  toMm: number;
}

/** One corner of the band, its turn summed, and what became of it: a screw (`screw`); under the angle (`under`); or
 * one with an encoder's screw, standing in that encoder's stretch of wall (`encoder`). */
export interface ScrewBandCorner {
  x: number;
  y: number;
  turnDeg: number;
  fate: 'screw' | 'under' | 'encoder';
}

/** One encoder as the rule read it: on the band (its stretch of wall holds a band point; it takes a screw) or off it (in
 * a bay; it takes none), and how far its box stands from its nearest wall, mm. */
export interface ScrewEncoderRead {
  name: string;
  onBand: boolean;
  wallGapMm: number;
}

/** What the rule found, and what it read on the way (for logs and reports). */
export interface ScrewRuleResult {
  anchors: ScrewAnchor[];
  perimeterMm: number;
  /** The taken spans cover the whole loop: no screw has free wall, each anchor stands where the rule put it (a
   * collision the engine names). */
  noFreeWall: boolean;
  /** How many screws the rule places by itself, before the asked count adds any. */
  ownCount: number;
  /** Every corner of the band, in order along it. */
  corners: ScrewBandCorner[];
  encoders: ScrewEncoderRead[];
}
