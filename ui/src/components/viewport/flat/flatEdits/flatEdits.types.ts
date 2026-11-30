/**
 * flatEdits.types.ts -- the flat engine's edit layer contract.
 *
 * Three things a user edits on a flat half, all stored as offsets from what the rules derive, never as
 * a replacement shape:
 *   - the plate's outline, through the shared dots record (`shell/shellEdits`' `LoopEdits`), one per
 *     half: `plateLoopEditsLeft` / `plateLoopEditsRight`. The dots edit the wall at its base; on a
 *     flat board that base is the plate's outer face, so a drag grows plate and walls together.
 *   - the walls' bottom outer loop, through the same record: `wallBottomEditsLeft` /
 *     `wallBottomEditsRight`. The loop is the edited plate outline carried down by the draft
 *     (`flatEdits.wallBottom.ts`), so plate edits reach the bottom and bottom edits apply on top of them.
 *   - the screw holes, two placements: the faceplate's, `fastenerPositions` (below), ONE placement for both
 *     halves, in the left half's frame: the faceplate screws are symmetric between the halves, so the right half
 *     builds the left's holes mirrored in x whatever its own outline does, and a right wall that cannot hold one
 *     names it in the collisions bar; and the baseplate's, `baseplateFastenerPositionsLeft` / `Right` (below), one
 *     per half. Each is edited from its tab. A hole slides along the line its set's holes sit on and stops at a
 *     socket, or where the builder would skip it (`flatEdits.fastenerPlacement.ts`).
 *
 * Both loops use the eased falloff (`FLAT_LOOP_EDIT_OPTIONS`): the dots are control points on
 * a `borderDotCount` grid and a dot's offset eases to zero at its neighbours; a dot moves in x and y,
 * stored as `(t, d, s)` in the loop's local frame.
 *
 * The side rule: `'left'` or `'right'` edits that half only; `'both'` writes the same
 * edit to both halves -- the same `(t, d, s)` for a dot (the halves are mirrors in x and the right half
 * is parameterised in the left's mirror, `LoopEditOptions.mirrorX`, so the tangent component flips with
 * it), the mirrored position for a baseplate screw. The faceplate's one placement takes no side.
 *
 * Coordinates: right-handed, Z-up, mm, per-body origin, one flat plane (`ui/src/types/lykillBoard.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { BossColumnSpec, BossWallModel } from './flatEdits.bossFit';
import type { HiddenScrewRun } from './flatEdits.hiddenScrews';
import type { ScrewCountRead } from '../../shell/shellScrews';
import type { PcbKeepOut } from './flatEdits.pcbClearance';
import type { LoopEditOptions, LoopPoint } from '../../shell/shellEdits';
import type { FastenerStyle } from '@/types/keyboardTypes.flatEdits';

/** How the flat engine applies its dot edits: the eased falloff, on the
 * `borderDotCount` grid. The side's `mirrorX` is added per half. */
export const FLAT_LOOP_EDIT_OPTIONS: LoopEditOptions = {};
/** Which edited loop a dot writes to: the plate outline or the walls' bottom outer loop. */
export type EditedLoopKind = 'plate' | 'wallBottom';

/**
 * What a flat half publishes to `geometryStore` as `plateOutlineLeft` / `plateOutlineRight`:
 * the edited outer loop the plate section and the walls were
 * built from, the derived loop the edits are measured against, and the key of that derivation. The
 * dots gizmo resamples `derived` and writes against `derivationKey`; the screw gizmo tests against
 * `outer`.
 */
export interface PlateOutline {
  outer: LoopPoint[];
  derived: LoopPoint[];
  derivationKey: string;
  /** True on a right half: its loop is parameterised in the mirror image (`LoopEditOptions.mirrorX`). */
  mirrorX: boolean;
}

/**
 * What a flat half publishes to `geometryStore` as `wallBottomOutlineLeft` / `wallBottomOutlineRight`
 * the same four fields for the walls' bottom outer loop: `outer` the edited
 * loop the walls, the baseplate and the bumpons are built on; `derived` the plate outline (with its
 * edits) carried down by the draft, which the wall-bottom dots resample; `derivationKey` that loop's
 * own key (the plate's key with its edits, and the draft expansion over the wall's drop).
 */
export type WallBottomOutline = PlateOutline;

/**
 * What the screw holes need from a half's plate edits:
 * the derived (unedited) outline, which decides which holes exist and roughly where, and the edits'
 * signature (`loopEditsSignature` with the dot count), which tells a right half whether its edits are
 * the left's (the `'both'` mirror). `derivedOuter` is the same array as the edited loop when nothing is
 * edited.
 */
export interface PlateEditFastenerInput {
  derivedOuter: LoopPoint[];
  signature: string;
}

/** A screw hole's plan position and its fastener style. */
export type FastenerHole = LoopPoint & { style: FastenerStyle };

/**
 * What a flat half publishes to `geometryStore` as `fastenerLayoutLeft` / `fastenerLayoutRight`
 * in the half's own frame. The screw gizmo draws each set where the half builds it (`builtFaceplate`;
 * `baseplateDefaults`, or `placedBaseplate` where the baseplate is placed); the dots gizmo reads the rest
 * to refuse an edit that would put two holes the half builds within a boss diameter, or leave a boss out of the
 * wall (`flatEdits.fastenerFollow.ts`).
 */
export interface HalfFastenerLayout {
  /** The faceplate holes as chosen on the derived (unedited) outline, after the socket slide. */
  anchors: FastenerHole[];
  /** What the screw rule placed by itself and the outline's perimeter (the Attachment card's count); `null` on a half
   * that takes the left's set. */
  screwCount: ScrewCountRead | null;
  /** The baseplate holes before any wall-bottom edit (inset from the wall's derived bottom loop). */
  baseplate: FastenerHole[];
  /** The boss centre's inset from the wall's outer face (`computeWallBossPerimeterInsetMm`). */
  insetMm: number;
  /** The baseplate holes' inset from the wall's bottom outer loop (`baseplateHoleInsetMm`): the boss
   * inset, or deeper so the countersink stays under the baseplate's tongue. */
  baseplateInsetMm: number;
  bossDiameterMm: number;
  /** The radius a faceplate boss keeps clear of the socket footprints with, and the one where it can meet a
   * socket body (widened by the draft): the builder's follow and the dots gizmo's acceptor both read them
   * (`followHalfFasteners`). */
  bossRadiusMm: number;
  socketClearRadiusMm: number;
  /** The wall and the two boss columns the bosses are fitted to (`flatEdits.bossFit.ts`); the
   * wall's top ring is paired with the published bottom loop the wall-bottom dots edit. */
  bossWall: {
    wall: BossWallModel;
    base: BossColumnSpec;
    face: BossColumnSpec;
    twinSeparationMm: number;
    /** With hidden screws, the faceplate screws' run, read in place of the faceplate column. */
    faceRun?: HiddenScrewRun | null;
  };
  /** The baseplate holes the half builds when the baseplate is not placed: `baseplate` followed to the
   * wall-bottom edits and fitted to the wall; the screw gizmo's default dots on the Base tab. */
  baseplateDefaults: FastenerHole[];
  /** The faceplate holes the half builds. On the left (and a one-body board): the anchors followed to the edited
   * wall, or the user's placement on its line (`placedHolesOnLine`) followed to the wall steps. On a right half: the
   * left's, mirrored in x. */
  builtFaceplate: FastenerHole[];
  /** The user's baseplate placement as the half builds it (`settlePlacedBaseplate`; a wall-bottom edit does not move
   * it), `null` where the baseplate holes are the defaults. */
  placedBaseplate: FastenerHole[] | null;
  /** The user's placements the half was built from in its own frame (the faceplate's `fastenerPositions`, mirrored on
   * a right half; `baseplateFastenerPositions{Side}`), `null` for a set at its defaults: the screw gizmo draws `builtFaceplate` and `placedBaseplate` only for the
   * placement it reads in the store, never a build of an earlier one. */
  placement: { faceplate: LoopPoint[] | null; baseplate: LoopPoint[] | null };
  /** In Bump at Screws, the outline the screws are chosen on and the placed holes keep to whatever the plate's edits
   * (`placedHolesOnLine`); `null` in Grow Outline, where that line is the plate outline itself. */
  screwLine: LoopPoint[] | null;
  /** Where a boss's box meets a part's box or a cutter's hole (`bossTakenBy`): the dots gizmo's acceptor judges the holes
   * a drag would give against it. `undefined` where no part or PCB part has a box. */
  taken: ((p: LoopPoint) => boolean) | undefined;
  /** The keep-outs `taken` reads, as data: they carry the layout's identity (the store compares its JSON), so a part that
   * moves publishes a new `taken`. */
  takenKeepOuts: { name: string; plan: LoopPoint[] }[];
  /** The lines a slid hole keeps to (`flatEdits.fastenerPlacement.ts`), on the outline before any wall
   * step round a boss (`flatEdits.pcbClearance.ts`): the plate outline inset by `insetMm` (the faceplate's) and
   * the walls' bottom loop inset by `baseplateInsetMm` (the baseplate's). */
  slideLoci: {
    faceplate: LoopPoint[];
    baseplate: LoopPoint[];
  };
  /** The PCB a faceplate boss reaching into it is skipped by (`checkHalfBosses`), so the screw gizmo's slide stops
   * short of it and a placed screw over it is named in the collisions bar: published in Grow Outline only, where a PCB
   * is rendered. In Bump at Screws the wall steps round such a boss, placed or default, and this is `null`. */
  pcb: PcbKeepOut | null;
}
