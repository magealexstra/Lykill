/**
 * useEnclosureGeometries.sideBuilder.fasteners.ts -- one flat half's screw solve, shared by the build and by the
 * outline's growth for the screws:
 *   - `resolveHalfScrewFrame`: what sizes and places the half's bosses (the boss and standoff specs, the wall,
 *     the two anchor planes, the insets, the columns and the drafted radius the sockets are cleared with; with the
 *     hidden-screw faceplate the faceplate's are the stadium's and the plate column's);
 *   - `solveHalfAnchors`: the band rule's screws on an outline, split where the two bosses cannot stack, and
 *     re-projected to their insets (the SOLVED pair before any socket rule);
 *   - `settleHalfAnchors`: the socket rule on the solved pair, and `halfPcbKeepOut` / `halfPcbOutlines`, the
 *     PCB it and the build keep the bosses clear of;
 *   - `outlineGrowthNeedFor`: how far this half's outline must grow for every boss to stand the wall raise's
 *     clearance off the switches' keep-out boxes (`flat/flatEdits/flatEdits.outlineGrowth.ts`), solving and
 *     settling at each trial growth exactly as the build does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { wallHoleKeepOuts } from '../../../holes/holes.walls';
import * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import {
  cleanPolygon2D,
  computeWallBossColumnHeight,
  computeWallBossPerimeterInsetMm,
  insetFastenersToWallPerimeter,
  offsetPolygon2D,
  draftPushedBottomRing,
  separateWallBossPairsAlongPerimeter,
  splitCollidingBossFasteners,
  WALL_BOSS_SPLIT_CLEARANCE_MM,
  WEB_KEEP_OUT_CLEARANCE_MM,
  baseplateBossCapTopMm,
  faceplateBossConeDepthMm,
  wallBossPairsCollide,
  type CaseFastenerLocation,
  type RenderedPcbDatum,
} from '../../../enclosure';
import { flatDraftDropMm, magnetRingAxisMm, RIDGE_OUT_MM, screwHeadDiameterMm } from '../../../enclosure/baseplateGenerator';
import {
  hiddenScrewFlatZ, hiddenScrewRule, hiddenScrewRunTopZ,
} from '../../../flat/flatEdits/flatEdits.hiddenScrews';
import { caseMagnetPocketProfile, insertHoleProfile, magnetBossSpec } from '../../../shell/shellCavity';
import { headRecessProfile } from '../../../shell/shellHeadRecess';
import type { LoopPoint } from '../../../shell/shellEdits';
import { DEFAULT_SCREW_HEAD_STYLE, magnetSeatRadiusMm, resolveInsertHardware } from '@/data/hardwareCatalog';
import type { BossColumnSpec } from '../../../flat/flatEdits/flatEdits.bossFit';
import { baseplateHoleInsetMm, distanceToLoop, socketHitBy, wallThicknessMinFor } from '../../../flat/flatEdits/flatEdits.fasteners';
import { insideLoop } from '../../../shell/outline2d';
import { settleSolvedHoles } from '../../../flat/flatEdits/flatEdits.fastenerFollow';
import { bossPcbReachMm, bossPlanPcbReachMm, type PcbKeepOut } from '../../../flat/flatEdits/flatEdits.pcbClearance';
import { BOSS_BOX_MM, type ScrewCountRead, type ScrewEncoder } from '../../../shell/shellScrews';
import { flatScrewAnchors, type FlatTakenRead } from '../../../flat/flatEdits/flatEdits.screwAnchors';
import { resolveWallBottomRings } from '../../../flat/flatEdits/flatEdits.wallBottom';
import { findOutlineGrowth, growOutlineLoop, nearestOnLoop, OUTLINE_GROWTH_CLEAR_TOL_MM, OUTLINE_GROWTH_MAX_MM, type OutlineGrowth } from '../../../flat/flatEdits/flatEdits.outlineGrowth';
import { flatInnerFootRing, flatRidgeHeights } from '../useEnclosureGeometries.sidewallLoft';
import { splitProfilesOn } from './useEnclosureGeometries.sideBuilder.helpers';
import { bossTakenBy, flatPartKeepOuts, flatPartSeats, seatedOf, type FlatKeepOut } from './useEnclosureGeometries.sideBuilder.mount';
import type { HalfScrewFrame, HiddenScrewFrame, SideEnclosureInput } from './useEnclosureGeometries.sideBuilder.types';
import { bossSeatOverBaseplateMm } from '../../../enclosure/baseplateGenerator.columns';
import { LoopSegmentIndex } from '../../../enclosure/loopSegmentIndex';
import { jointColumnFor, BASEPLATE_EDGE_SLIP_MM } from '../../../../../data/baseplateStack';

/** The half's screw frame from its build input (the same numbers `buildSideEnclosure` builds with). */
export function resolveHalfScrewFrame(input: SideEnclosureInput): HalfScrewFrame {
  const {
    draftAngleDeg, floorDatumZ, socketMountZ,
    faceplateBottomZ, faceplateTopZ, baseplateThicknessMm,
    faceplateScrewSize, baseplateScrewSize, baseplateRecessMouthRadiusMm, baseplateHeadDiameterMm, baseplateRecessDepthMm,
  } = input;
  // Each plate's bosses are its own joint's screw, the catalog's boss and pilot for its size, the pilot at the user's
  // bore tolerance: the baseplate's reach its wall bosses and the PCB columns on the baseplate alike.
  const bossSpec = resolveInsertHardware(faceplateScrewSize, input.insertBoreToleranceMm);
  const baseScrewSpec = resolveInsertHardware(baseplateScrewSize, input.insertBoreToleranceMm);
  const topZ = faceplateBottomZ;
  // The wall floor follows the screws that size the bosses (`wallThicknessMinFor`); the store already
  // clamps to it, this is the builder's own guard.
  const wallThicknessMm = Math.max(wallThicknessMinFor({
    faceplateScrewSize, baseplateScrewSize,
    baseplateFastenerMode: input.magnetJoint ? 'magnets' : 'screws', pcbMountDestination: input.pcbMountDestination,
  }), input.wallThicknessMm);
  const tanDraft = Math.tan((draftAngleDeg * Math.PI) / 180);

  // The baseplate is its full thickness out to the wall's inner face less the slip, under the wall's ridge, which
  // bears on its top. A baseplate boss sits on its screw's column (`bossSeatOverBaseplateMm`), as the sculpted boss does
  // (`sculptedWalls.bosses.ts`), and fuses to the ridge's face over the column's keyed relief.
  const baseplateRecess = headRecessProfile(baseScrewSpec, DEFAULT_SCREW_HEAD_STYLE);
  const baseplateThickness = baseplateThicknessMm;
  // With magnets at the joint, the magnet's column (its lip on it where the slab is too thin).
  const joint = input.magnetJoint ?? null;
  // On legs no column: the leg supplies the depth.
  const baseplateScrewColumn = joint
    ? jointColumnFor({ kind: 'magnet', diameterMm: joint.spec.diameterMm, thicknessMm: joint.spec.thicknessMm, seatClearanceMm: joint.seatClearanceMm }, baseplateThickness, input.baseplateScrewsOnLegs)
    : jointColumnFor({
      kind: 'screw',
      recess: { mouthRadiusMm: baseplateRecessMouthRadiusMm ?? baseplateRecess.mouthRadiusMm, depthMm: baseplateRecessDepthMm ?? baseplateRecess.depthMm },
    }, baseplateThickness, input.baseplateScrewsOnLegs);
  const baseplateSeatMm = bossSeatOverBaseplateMm(baseplateScrewColumn);
  const ridge = flatRidgeHeights(floorDatumZ, baseplateThickness);
  // The baseplate's top: over the floor by its thickness, inside the ledge.
  const baseplateTopZ = ridge.baseplateTopZ;
  const draftDropMm = flatDraftDropMm(topZ - baseplateTopZ);
  const draftExpansionMm = draftDropMm * tanDraft;
  const baseplateBossAnchorZ = baseplateTopZ + baseplateSeatMm;

  const columnHeightMm = computeWallBossColumnHeight(bossSpec);
  // The faceplate boss opens the boss's box on its attachment face under the wall top, or under the pad's underside
  // where the plate grows a head pad. Hidden screws grow none.
  const headPad = input.hiddenFaceplateScrews === true ? null : input.faceplateHeadPad ?? null;
  const faceBossTopZ = topZ - (headPad?.dropMm ?? 0) - BOSS_BOX_MM.screwFace;
  const availableBossSpanMm = Math.abs(faceBossTopZ - baseplateBossAnchorZ);
  const catalogInsetMm = computeWallBossPerimeterInsetMm(bossSpec);
  // The hidden-screw faceplate's numbers, on the plate's top and the wall's top.
  const hidden: HiddenScrewFrame | null = (() => {
    if (input.hiddenFaceplateScrews !== true) return null;
    const rule = hiddenScrewRule(bossSpec, wallThicknessMm);
    const flatZ = hiddenScrewFlatZ(faceplateTopZ, topZ, rule.pocketDepthMm);
    return { rule, flatZ, run: { topZ: hiddenScrewRunTopZ(flatZ, rule), radiusMm: rule.runRadiusMm, ridgeOutMm: RIDGE_OUT_MM } };
  })();
  // The faceplate holes' inset from the top loop: the boss's, or the hidden screw's axis off the wall by its run.
  const bossInsetMm = hidden ? hidden.rule.insetMm : catalogInsetMm;
  // The two boss columns; the baseplate's the magnet boss with magnets.
  const cavity = insertHoleProfile(bossSpec);
  const baseBossSpec = joint ? magnetBossSpec(joint, baseScrewSpec) : baseScrewSpec;
  const baseCavity = joint ? caseMagnetPocketProfile(joint) : insertHoleProfile(baseScrewSpec);
  const baseColumnHeightMm = computeWallBossColumnHeight(baseBossSpec, baseCavity);
  const baseBossRadiusMm = baseBossSpec.bossOuterDiameter / 2;
  const baseplateInsetMm = baseplateHoleInsetMm({
    bossInsetMm: computeWallBossPerimeterInsetMm(baseScrewSpec),
    wallThicknessMm,
    bossDiameterMm: baseBossSpec.bossOuterDiameter,
    headDiameterMm: baseplateHeadDiameterMm ?? screwHeadDiameterMm(baseScrewSpec, DEFAULT_SCREW_HEAD_STYLE),
    // A magnet's place is its pocket plus the ring from the baseplate's edge, not the head rule.
    ...(joint ? { axisMm: magnetRingAxisMm(magnetSeatRadiusMm(joint), BASEPLATE_EDGE_SLIP_MM) } : {}),
  });
  const bossRadiusMm = hidden ? hidden.rule.planRadiusMm : bossSpec.bossOuterDiameter / 2;
  // Where the wall is too short for the two bosses to stack, a faceplate hole and its baseplate twin
  // stand at least the collision split's spacing apart, slid or not (`placeBaseplateTwin`: twins
  // 0.48 mm apart close a loop through the wall).
  // A hidden screw's twin always stands apart, clear of its stadium and of its run, the
  // ridge's reach at the foot (`ridgeOutMm`) included.
  const twinSpanMm = hidden
    ? Math.max(bossRadiusMm + baseBossRadiusMm, hidden.rule.runRadiusMm + baseBossRadiusMm + hidden.run.ridgeOutMm)
    : bossRadiusMm + baseBossRadiusMm;
  const twinReachMm = faceplateBossConeDepthMm(cavity) + baseplateBossCapTopMm(baseColumnHeightMm, baseBossRadiusMm, tanDraft);
  const twinSeparationMm = hidden || wallBossPairsCollide(twinReachMm, availableBossSpanMm)
    ? twinSpanMm + WALL_BOSS_SPLIT_CLEARANCE_MM
    : 0;
  // A hidden screw's column is its plan disc from the wall's top down to its run: the plate's column, the stadium.
  const faceColumn: BossColumnSpec = hidden
    ? {
      openZ: topZ, dir: -1, heightMm: Math.max(0, topZ - hidden.run.topZ), radiusMm: bossRadiusMm, tanDraft: 0,
      cavityRadiusMm: hidden.rule.cavity.outerRadiusMm, cavityDepthMm: 0, exteriorClearanceMm: bossSpec.exteriorClearanceMm,
    }
    : {
      openZ: faceBossTopZ, dir: -1, heightMm: columnHeightMm, radiusMm: bossRadiusMm, tanDraft,
      cavityRadiusMm: cavity.outerRadiusMm, cavityDepthMm: cavity.depthMm, exteriorClearanceMm: bossSpec.exteriorClearanceMm,
    };
  // The baseplate boss's silhouette carries its cap (clipped under the plate, as the build clips it) and, with a
  // ledge, its web (`flatEdits.pcbClearance.ts` `bossPartsAt`).
  const baseColumn: BossColumnSpec = {
    ...faceColumn, openZ: baseplateBossAnchorZ, dir: 1,
    heightMm: baseColumnHeightMm, radiusMm: baseBossRadiusMm,
    cavityRadiusMm: baseCavity.outerRadiusMm, cavityDepthMm: baseCavity.depthMm, exteriorClearanceMm: baseBossSpec.exteriorClearanceMm,
    flare: { capCeilingZ: topZ - BOSS_BOX_MM.side },
  };
  // A faceplate boss opens at the wall top and widens by the draft below it, where the socket bodies hang: it keeps
  // clear of their footprints with its radius at their bottom. The bodies' hang under the wall top is the body's
  // depth under the plate's top less the wall top's (the rim): with a PCB the solder gap (`socketReachUnderSlabMm`),
  // without one none for a body the slab holds. A hidden screw's stadium and column stand straight: their plan disc
  // is the radius.
  const socketHangMm = Math.max(0, input.socketDepthMm - (socketMountZ - faceBossTopZ));
  // Under a head pad the pad's disc stands off the footprints too, so no socket's hole clips it.
  const socketClearRadiusMm = hidden ? bossRadiusMm : Math.max(bossRadiusMm + socketHangMm * tanDraft, headPad?.radiusMm ?? 0);
  return {
    bossSpec, baseScrewSpec, topZ, faceBossTopZ, askedScrewCount: input.fastenerMinCount ?? 0, wallThicknessMm, draftDropMm, draftExpansionMm, tanDraft,
    baseplateThicknessMm: baseplateThickness, baseplateScrewColumn, baseplateSeatMm, ridge, baseplateTopZ,
    baseplateBossAnchorZ, columnHeightMm, availableBossSpanMm, bossInsetMm, baseplateInsetMm, bossRadiusMm,
    twinSeparationMm, twinSpanMm, twinReachMm, cavity, baseBossSpec, baseCavity, baseBossRadiusMm, baseColumnHeightMm, baseColumn, faceColumn, socketClearRadiusMm,
    hidden,
  };
}

/** The wall's paired rings on the top outer ring `outerContour` and its draft-pushed `derivedBottomContour`: the bottom
 * carries the half's wall-bottom edits (`resolveWallBottomRings`). The one place the rings are made, so the seats, the
 * bosses and the loft read the same ones. */
export function wallRingsFor(
  input: SideEnclosureInput, frame: HalfScrewFrame, outerContour: THREE.Vector2[], derivedBottomContour: THREE.Vector2[],
): ReturnType<typeof resolveWallBottomRings> {
  return resolveWallBottomRings(
    outerContour,
    derivedBottomContour,
    input.wallBottom?.edits,
    input.side,
    `${input.wallBottom?.plateDerivationKey ?? 'plate'}|wb:${frame.draftExpansionMm.toFixed(4)}`,
    input.wallBottom?.dotCount ?? 0
  );
}

/** THE TAKEN TEST for a half's bosses: whether a boss standing at a point would put its box in a keep-out, read with
 * the wider boss's radius. The settle, the follows and the baseplate fit read it at each boss's own place; the screw
 * rule reads it at the places a screw's twins take along the wall (`solveHalfAnchors`). `undefined` with no keep-out. */
export function halfBossTaken(frame: HalfScrewFrame, keepOuts: readonly FlatKeepOut[]): ((c: LoopPoint) => boolean) | undefined {
  return keepOuts.length > 0 ? bossTakenBy(keepOuts, Math.max(frame.bossRadiusMm, frame.baseBossRadiusMm)) : undefined;
}

/** The solve's pair with its screw count and the index of the bottom loop it was solved on. */
export type SolvedHalfAnchors = HalfAnchors & { noFreeWall: boolean; count: ScrewCountRead | null; bottomIndex: LoopSegmentIndex };

/** A half's hole pair: the faceplate holes and their baseplate twins, index for index. */
export interface HalfAnchors {
  baseplate: CaseFastenerLocation[];
  faceplate: CaseFastenerLocation[];
}

/**
 * How far from a point of the boss-inset locus the two bosses its screw builds can stand, mm, at most (`pairAtLocus`):
 * the collision split and the separation along the wall (the twins' span and its clearance), the baseplate twin's push
 * by the draft and the two insets' difference, each once. Read on every solve of six flat boards at 0.05 mm along the
 * wall, corners included: no boss stood more than 6.9 mm from its locus point, against 9.9 mm on those boards. The pair's
 * re-projections are iterative, so this is measured, not proven.
 */
const pairReachMm = (frame: HalfScrewFrame): number =>
  frame.twinSpanMm + WALL_BOSS_SPLIT_CLEARANCE_MM + Math.abs(frame.baseplateInsetMm - frame.bossInsetMm) + frame.draftExpansionMm;

/** How far a point stands clear of the nearest keep-out's plan, mm: negative inside one, `Infinity` with none. */
function keepOutClearanceMm(keepOuts: readonly FlatKeepOut[], p: LoopPoint): number {
  let clear = Infinity;
  for (const k of keepOuts) {
    if (k.plan.length < 3) continue;
    const d = distanceToLoop(k.plan, p);
    clear = Math.min(clear, insideLoop(k.plan, p) ? -d : d);
  }
  return clear;
}

/**
 * The SOLVED pair on an outline (`outer`, the top loop, and `bottom`, the loop carried down from it by the
 * draft), before any socket rule: the band rule on the outline (`flatEdits.screwAnchors.ts`), each screw on the faceplate boss's
 * inset locus, then `pairAtLocus`: the collision split and the re-projection.
 * `encoders`: the half's encoders' boxes in plan (`SideEnclosureInput.screwEncoders`): an encoder on the band takes its
 * screw from the part.
 * `keepOuts`: the parts' boxes and the cutters' holes a boss's box keeps off (`halfBossTaken`). The rule reads them at
 * the bosses a locus point becomes, the faceplate boss and its baseplate twin where they are built, so it places every
 * screw clear of them (`noFreeWall` where it leaves none). Building the pair is the solve's cost, so it is built only
 * where a boss of it can reach a keep-out:
 *   - an outline point clear of every keep-out by more than its locus point's offset, the pair's reach
 *     (`pairReachMm`) and the boss's box is free, and the scan jumps half that margin along the wall (`FlatTakenRead`:
 *     the locus point moves at most twice the step), past every corner, never over a keep-out;
 *   - a locus point farther than the reach and the box from every keep-out is free;
 *   - anywhere else the pair is built and read, and the scan takes the next sample: the pair jumps where it is
 *     re-projected at a corner (the locus point by over 10 mm in 0.05 mm of wall at an inside corner), so a
 *     clearance read on the bosses promises nothing past them.
 * The result carries the solve's index of `bottom` (`bottomIndex`), which the settle reads for the same loop.
 */
export function solveHalfAnchors(
  frame: HalfScrewFrame, outer: THREE.Vector2[], bottom: THREE.Vector2[], side: 'left' | 'right', keepOuts: readonly FlatKeepOut[],
  encoders: readonly ScrewEncoder[],
): SolvedHalfAnchors {
  // The split picks each pair's wall normal by the nearest profile's `bo`; it reads the derived
  // bottom, so a wall-bottom edit cannot tilt a split and move a plate hole.
  const profiles = splitProfilesOn(outer, bottom, frame.wallThicknessMm);
  // Every pair re-projects onto the same two loops: each is indexed once for the whole solve.
  const outerIndex = new LoopSegmentIndex(outer);
  const bottomIndex = new LoopSegmentIndex(bottom);
  const pairOf = (points: readonly LoopPoint[]): HalfAnchors => pairAtLocus(frame, outerIndex, bottomIndex, profiles, points);
  const taken = halfBossTaken(frame, keepOuts);
  const reachMm = pairReachMm(frame) + Math.max(frame.bossRadiusMm, frame.baseBossRadiusMm) + BOSS_BOX_MM.side;
  const pairTaken: FlatTakenRead | undefined = taken
    ? (q, p, offLocusMm) => {
      const marginMm = keepOutClearanceMm(keepOuts, p) - offLocusMm - reachMm;
      if (marginMm > 0) return { taken: false, holdsMm: marginMm / 2 };
      if (keepOutClearanceMm(keepOuts, q) > reachMm) return { taken: false, holdsMm: 0 };
      const pair = pairOf([q]);
      return { taken: taken(pair.faceplate[0]) || taken(pair.baseplate[0]), holdsMm: 0 };
    }
    : undefined;
  // The band rule's boss width is the wider of the pair's bosses.
  const bossWidthMm = 2 * Math.max(frame.bossRadiusMm, frame.baseBossRadiusMm);
  const rule = flatScrewAnchors(outer, frame.bossInsetMm, side, pairTaken, { bossWidthMm, encoders, askedCount: frame.askedScrewCount });
  return { ...pairOf(rule.anchors), noFreeWall: rule.noFreeWall, count: rule.count, bottomIndex };
}

/**
 * The faceplate holes and baseplate twins the screws at `points` (on the boss-inset locus) build: the collision split,
 * then every boss centre goes to exactly the spec inset from the wall's exterior face at its own anchor plane -- the
 * baseplate boss against the bottom loop, the faceplate boss against the top loop, which differ by the draft taper.
 * When the split was applied, the pair's lateral spacing is then restored along the inset locus, since projecting both
 * points inward at a corner draws them together. The baseplate holes then go to their own inset
 * (`baseplateHoleInsetMm`).
 */
function pairAtLocus(
  frame: HalfScrewFrame, outer: LoopSegmentIndex, bottom: LoopSegmentIndex,
  profiles: ReturnType<typeof splitProfilesOn>, points: readonly LoopPoint[],
): HalfAnchors {
  const solved: CaseFastenerLocation[] = points.map((h) => ({ x: h.x, y: h.y, style: 'screw' }));
  const split = splitCollidingBossFasteners(
    solved, frame.twinReachMm, frame.availableBossSpanMm, frame.twinSpanMm, profiles, frame.hidden !== null,
  );
  const anchors: HalfAnchors = {
    baseplate: insetFastenersToWallPerimeter(split.baseplateFasteners, bottom, frame.bossInsetMm),
    faceplate: insetFastenersToWallPerimeter(split.faceplateFasteners, outer, frame.bossInsetMm),
  };
  if (split.splitApplied) {
    ({ baseplateFasteners: anchors.baseplate, faceplateFasteners: anchors.faceplate } =
      separateWallBossPairsAlongPerimeter(
        anchors.baseplate,
        anchors.faceplate,
        bottom,
        outer,
        frame.bossInsetMm,
        frame.twinSpanMm + WALL_BOSS_SPLIT_CLEARANCE_MM
      ));
  }
  if (frame.baseplateInsetMm !== frame.bossInsetMm) {
    anchors.baseplate = insetFastenersToWallPerimeter(anchors.baseplate, bottom, frame.baseplateInsetMm);
  }
  return anchors;
}

interface SettleHalfAnchorsInput {
  frame: HalfScrewFrame;
  anchors: HalfAnchors;
  /** The unedited outline the anchors were chosen on, and its bottom loop. */
  anchorOuter: THREE.Vector2[];
  anchorBottom: THREE.Vector2[];
  /** The solve's index of `anchorBottom`, when the anchors came from a solve on it. */
  anchorBottomIndex?: LoopSegmentIndex;
  socketFootprints?: readonly (readonly LoopPoint[])[] | null;
  /** Whether holes within a boss diameter share one screw: on a solve, never on a carried set. */
  mergeClose: boolean;
  pcb: { keepOut: PcbKeepOut; column: BossColumnSpec } | null;
  /** Where a boss's box meets a part's box or a cutter's hole: the PCB slide and the twins keep off it. */
  taken?: (p: LoopPoint) => boolean;
}

/**
 * The socket rule on the solved pair, measured on the finished faceplate position -- the one the plate's hole
 * is cut at. A boss exists only fused to the wall and never on a switch or socket body. The pair is solved on Grow
 * Outline's line in both screw modes (Bump at Screws bumps the wall round the same screws): the outline grew until
 * every boss clears (`outlineGrowthNeedFor`), so no hole slides for a socket and none merges. The PCB slide and
 * the twins run (`settleSolvedHoles`); the merge stays as a guard and is named if it ever fires, as is a boss the
 * capped growth left on a socket; both go to `warnings`, which the collisions bar lists with the half named, like a skip.
 * Nothing runs until the socket footprints are known.
 */
export function settleHalfAnchors(p: SettleHalfAnchorsInput): { anchors: HalfAnchors; anySlid: boolean; warnings: string[] } {
  const footprints = p.socketFootprints;
  if (!footprints || footprints.length === 0) return { anchors: p.anchors, anySlid: false, warnings: [] };
  const { frame } = p;
  const holes = {
    anchors: p.anchors,
    faceLocus: offsetPolygon2D(p.anchorOuter, -frame.bossInsetMm).map((v) => ({ x: v.x, y: v.y })),
    bottom: p.anchorBottom,
    bottomIndex: p.anchorBottomIndex,
    baseplateInsetMm: frame.baseplateInsetMm,
    bossDiameterMm: frame.bossSpec.bossOuterDiameter,
    socketFootprints: footprints,
    twinSeparationMm: frame.twinSeparationMm,
    mergeClose: p.mergeClose,
    pcb: p.pcb,
    taken: p.taken,
  };
  const settled = settleSolvedHoles(holes);
  const at = (q: LoopPoint): string => `(${q.x.toFixed(1)}, ${q.y.toFixed(1)})`;
  const warnings = [
    ...settled.dropped.map((i) => `faceplate screw ${i + 1} at ${at(p.anchors.faceplate[i])} merged -- within a boss diameter of another screw`),
    ...settled.faceplate
      .filter((face) => socketHitBy(face, frame.socketClearRadiusMm - OUTLINE_GROWTH_CLEAR_TOL_MM, footprints) >= 0)
      .map((face) => `faceplate screw at ${at(face)} left on a socket -- no outline growth up to ${OUTLINE_GROWTH_MAX_MM} mm clears it`),
  ];
  return { anchors: { faceplate: settled.faceplate, baseplate: settled.baseplate }, anySlid: settled.anySlid, warnings };
}

/** The PCB the half's bosses keep clear of when one is rendered: this half's outline and the
 * other half's mirrored, between the datum's top and underside. */
export function halfPcbKeepOut(input: SideEnclosureInput, datum: RenderedPcbDatum | null): PcbKeepOut | null {
  const outlines = halfPcbOutlines(input);
  if (!datum || !outlines) return null;
  return { outlines, topZ: datum.topZ, undersideZ: datum.undersideZ };
}

/** The PCB outlines a half's bosses keep clear of in plan, read only where a PCB is rendered (the Bump step
 * and the Grow Outline's need both gate on `halfPcbKeepOut`): the contour the half's outline
 * is derived around, and on a split board the other half's mirrored, so the left's steps suit the right. `null` with
 * no contour. */
export function halfPcbOutlines(input: SideEnclosureInput): LoopPoint[][] | null {
  const { pcbBoundary, boardMetadata, side } = input;
  if (!pcbBoundary || pcbBoundary.centeredContour2D.length < 3) return null;
  const otherContour = boardMetadata?.geometry.contours?.[side === 'left' ? 'right' : 'left'] ?? [];
  return [pcbBoundary.centeredContour2D, ...(otherContour.length >= 3 ? [otherContour.map(([x, y]) => ({ x: -x, y }))] : [])];
}

/**
 * How far this half's derived outline must grow, by one round offset, for every boss of the solve to stand the wall
 * raise's clearance off the switches' keep-out boxes in plan (`findOutlineGrowth`), so the pre-build read's keep-out raise (`baseplateBossKeepOutRaise`) finds nothing to lift. Each trial growth is solved as the
 * build solves and settles it (`solveHalfAnchors`, then `settleHalfAnchors`: the PCB slide and the
 * twins), with the parts' boxes taken out of the wall as the build takes them, each part seated on that trial's own
 * walls (`flatPartSeats`, on that trial's own rings with the half's wall-bottom edits, at the asked floor the solve's
 * frame stands on): the need reads nothing a build publishes, so
 * it is one value for its inputs, never fed back by the growth it asks. The bosses measured, each at its widest in plan:
 *   - a faceplate boss: its column's radius where the socket bodies hang (`socketClearRadiusMm`);
 *   - a baseplate boss: its drafted column's top radius, which its cap stays within; with an alignment ledge its
 *     web too, the band of that width from the boss to the wall's inner face at the foot (`flatInnerFootRing`), on
 *     the straight line the web takes (`baseplateBossWebs`).
 * The footprints are the sockets' bodies' (`socketFootprints`: the keep-out's socket tier in plan, `socketKeepOutBox`;
 * an encoder key's the union of its socket's, part's and board's outlines, `encoderKeepOutPlan`). The raise itself
 * reads each key's tiers (`halfKeepOutPrisms`), whose switch-body tier is narrower than the socket's: the growth
 * stands every boss off the wider plan. Zero with no footprints yet.
 * Each boss is also held its box's side (`BOSS_BOX_MM.side`) off the PCB outlines (`halfPcbOutlines`):
 * its plan disc (the boss's outer radius) anywhere, and with a PCB rendered its silhouette at the slab's heights
 * (`bossPcbReachMm`, the wall step's 3D reach). The larger need grows the whole loop, so no wall step is left to do.
 */
export function outlineGrowthNeedFor(
  mf: ManifoldToplevel, input: SideEnclosureInput, derivedOuter: readonly LoopPoint[],
): OutlineGrowth {
  const footprints = input.socketFootprints;
  if (!footprints || footprints.length === 0 || derivedOuter.length < 3) return { growthMm: 0 };
  const frame = resolveHalfScrewFrame(input);
  const pcbKeepOut = halfPcbKeepOut(input, input.pcbColumnDatum);
  // Only a rendered PCB's outline is grown for: a handwired board's contour is made up (the key hull plus 4 mm), and
  // `pcbKeepOut` is non-null only where the PCB datum is (`pcbColumnDatum`).
  const pcbOutlines = pcbKeepOut ? halfPcbOutlines(input) : null;
  const baseRadiusMm = frame.baseBossRadiusMm + frame.baseColumnHeightMm * frame.tanDraft;
  // The PCB's need joins the growth. A boss reaches the PCB with its plan disc anywhere
  // and, with a PCB rendered, with its silhouette at the slab's heights (the wall step's two reaches).
  const pcbReach = (column: BossColumnSpec, webRing: readonly LoopPoint[] | null) => (pcbOutlines
    ? (at: LoopPoint): number => Math.max(
      bossPlanPcbReachMm(at, column.radiusMm, pcbOutlines),
      pcbKeepOut ? bossPcbReachMm(at, column, pcbKeepOut, webRing) : -Infinity,
    )
    : undefined);
  return findOutlineGrowth({
    solveAt: (growthMm) => {
      // A growth that gives no polygon is named where the case's outline is grown (`growFlatOutline`).
      const { loop } = growOutlineLoop(mf, derivedOuter, growthMm);
      const outer = cleanPolygon2D(loop.map((p) => new THREE.Vector2(p.x, p.y)));
      const bottom = draftPushedBottomRing(outer, frame.draftExpansionMm);
      // What the screws keep their boxes off at this growth: the parts seated on this outline's walls in plan at the
      // asked floor (`flatPartSeats`), the PCB parts' boxes and their ports' cutter runs (`flatPartKeepOuts`).
      const rings = wallRingsFor(input, frame, outer, bottom);
      const seated = seatedOf(flatPartSeats({ frame, rings, floorDatumZ: input.floorDatumZ }, input.mounts, input.faceplateBottomZ).mounts);
      const keepOuts = [
        ...flatPartKeepOuts(seated, frame.baseplateTopZ, input.pcbCuts ?? []),
        ...wallHoleKeepOuts(input.wallHoles, outer, { wallThicknessMm: frame.wallThicknessMm, leanMm: frame.draftExpansionMm }),
      ];
      const taken = halfBossTaken(frame, keepOuts);
      const solved = solveHalfAnchors(frame, outer, bottom, input.side, keepOuts, input.screwEncoders);
      const { anchors } = settleHalfAnchors({
        frame, anchors: solved, anchorOuter: outer, anchorBottom: bottom, anchorBottomIndex: solved.bottomIndex,
        socketFootprints: footprints, mergeClose: true, pcb: pcbKeepOut ? { keepOut: pcbKeepOut, column: frame.faceColumn } : null, taken,
      });
      const bottomLoop = bottom.map((v) => ({ x: v.x, y: v.y }));
      const innerFoot = flatInnerFootRing(bottomLoop, frame.wallThicknessMm).map(([x, y]) => ({ x, y }));
      const facePcbReach = pcbReach(frame.faceColumn, null);
      const basePcbReach = pcbReach(frame.baseColumn, innerFoot);
      return {
        bosses: [
          ...anchors.faceplate.map((at) => ({ at, radiusMm: frame.socketClearRadiusMm, wall: loop, pcbReachMm: facePcbReach })),
          ...anchors.baseplate.map((at) => ({
            at, radiusMm: baseRadiusMm, webTo: nearestOnLoop(innerFoot, at), wall: bottomLoop, pcbReachMm: basePcbReach,
          })),
        ],
      };
    },
    footprints,
    clearanceMm: WEB_KEEP_OUT_CLEARANCE_MM,
    pcbClearanceMm: BOSS_BOX_MM.side,
  });
}
