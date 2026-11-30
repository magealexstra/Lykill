/**
 * useEnclosureGeometries.sideBuilder.read.ts -- THE PRE-BUILD READ of a flat half: everything the side is built on,
 * computed in plan and in height before the walls and the hardware are built, so the side is built ONCE on the answer
 * (`buildSideEnclosure`). In order:
 *   1. THE ASKED READ (`readHalf`), each half on its own: the steps below with the half's screws solved on its own
 *      outline against its own keep-outs. Its bosses give the half's need (the keep-out raise);
 *   2. THE PARTS' SEATS, IN PLAN: each part seated on the half's walls as the draft makes them (`flatPartSeats`,
 *      `flatSeatWalls`), nothing lofted; a seat is resolved again in plan on each floor the read settles on;
 *   3. THE PART'S ROOM: each part's box under the keys' keep-outs and the plate's underside over its seat on the floor
 *      of the Cavity Depth's minimum (the asked floor less `depthOverMinimumMm`, `flatPartRoomRaise`); the shortfall is
 *      subtracted from the asked floor once and the seats resolved there, so the slider's depth over its minimum stands
 *      under the parts' need. The draft's face is one plane down the wall, so a part at its height over a floor that
 *      much lower stands that much lower on the same face: the subtraction is the room, by construction;
 *   4. THE PLAN on that floor (`planHalfAt`): the screws solved on the unedited outline (once a plan), settled, the
 *      Bump at Screws bumps and the PCB's wall steps worked out on the outline in plan (`screwBumpSteps`,
 *      `checkHalfBosses`, `applyWallSteps`) until no step is owed, the holes followed to the stepped and edited wall,
 *      the baseplate holes fitted to it; a boss no arithmetic places slides (`settleHalfAnchors`,
 *      `fitBaseplateBosses`) as the fallback, only where a comparison fails;
 *   5. THE KEEP-OUT RAISE: the built baseplate bosses' envelopes against the keys' keep-outs or the PCB's underside
 *      (`baseplateBossKeepOutRaise`, the gate and the subtraction); a shortfall lowers the floor and the plan is read
 *      again there, from its steps;
 *   6. THE HALVES' MEET (`meetHalf`): a half the other half's need lifts has its parts seated again at that floor;
 *   7. THE MET PLAN (`planMetHalf`): the plan read again on the met floor. Every body is solved on its own outline
 *      against its own keep-outs: each half of a split board, and a board of one body as one. The halves share their
 *      floor and nothing of their screws, so a half's screws, its wall steps and its baseplate twins all start from its
 *      own outline.
 * Every line the read writes (the room, the raise, the lift, the boss plan's skips and shortfalls) is its own report
 * (`readLines`); the boss plan's lines also go to the collisions bar through the result's `bossFailures`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { wallHoleKeepOuts } from '../../../holes/holes.walls';
import * as THREE from 'three';
import { cleanPolygon2D, draftPushedBottomRing, baseplateBossKeepOutRaise, type CaseFastenerLocation } from '../../../enclosure';
import type { BossWallModel } from '../../../flat/flatEdits/flatEdits.bossFit';
import { holdBaseplateInset } from '../../../flat/flatEdits/flatEdits.fasteners';
import { settlePlacedBaseplate } from '../../../flat/flatEdits/flatEdits.fastenerPlacement';
import { resolveWallBottomRings } from '../../../flat/flatEdits/flatEdits.wallBottom';
import { followHalfFasteners, followNoFreeWallLines, followRayMissLines, holesSpacedApart, placedHolesOnLine, placedHolesUnprojectedLines, reprojectWithinReach } from '../../../flat/flatEdits/flatEdits.fastenerFollow';
import type { LoopPoint } from '../../../shell/shellEdits';
import type { ScrewCountRead } from '../../../shell/shellScrews';
import { flatInnerFootRing, flatRidgeReachMm } from '../useEnclosureGeometries.sidewallLoft';
import type { SeatWalls } from '../../../mountToWall/mountToWall.rule';
import { halfBossTaken, halfPcbKeepOut, halfPcbOutlines, settleHalfAnchors, solveHalfAnchors, type HalfAnchors, type SolvedHalfAnchors } from './useEnclosureGeometries.sideBuilder.fasteners';
import type { BossLine, SideEnclosureInput, HalfRings } from './useEnclosureGeometries.sideBuilder.types';
import { fitBaseplateBosses } from '../../../flat/flatEdits/flatEdits.baseplateFit';
import { checkHalfBosses, type HalfBossCheck } from '../../../flat/flatEdits/flatEdits.bossCheck';
import { applyWallSteps, mergeWallSteps, type SteppedOutline, type WallStep } from '../../../flat/flatEdits/flatEdits.wallSteps';
import { screwBumpSteps } from '../../../flat/flatEdits/flatEdits.screwBumps';
import { bossColumnRelief } from '../../../enclosure/baseplateGenerator.columns';
import type { MountToWallInput } from '../../../mountToWall/mountToWall.types';
import type { PcbKeepOut } from '../../../flat/flatEdits/flatEdits.pcbClearance';
import type { KeepOutPrism } from '../../../shell/shellKeepOut';
import {
  bossesInKeepOuts, fixedInKeepOuts, flatPartKeepOuts, flatPartRoomRaise, flatPartSeats, seatedOf, type FlatKeepOut, type FlatSeatedPart,
} from './useEnclosureGeometries.sideBuilder.mount';
import { halfRingsAt } from './useEnclosureGeometries.sideBuilder.walls';

/** The steps a plan starts from and each stepped boss's least shortfall so far (`checkHalfBosses`). */
interface PlanSteps {
  steps: WallStep[];
  shortMm: Readonly<Record<string, number>>;
}

/** Where the plan places the half's holes, on its floor and its stepped outline: what the hardware step builds. */
export interface HalfPlan {
  rings: HalfRings;
  /** The wall's steps (the bumps and the PCB's) and the shortfalls they were worked out with. */
  steps: WallStep[];
  shortMm: Readonly<Record<string, number>>;
  /** The solved pair, and the pair after the plate edits. */
  anchors: HalfAnchors;
  /** What the screw rule placed by itself and the outline's perimeter; `null` for an outline of fewer than three
   * points. */
  screwCount: ScrewCountRead | null;
  placed: HalfAnchors;
  /** The faceplate holes the half builds (the default set, or the user's placement), and the baseplate's. */
  faceHoles: CaseFastenerLocation[];
  baseHoles: CaseFastenerLocation[];
  /** The default baseplate holes, fitted and held to the baseplate's edge; the user's placement where made. */
  baseDefaults: CaseFastenerLocation[];
  placedBase: CaseFastenerLocation[] | null;
  /** The user's placements the holes were built from, `null` for a set at its defaults. */
  placement: { faceplate: LoopPoint[] | null; baseplate: LoopPoint[] | null };
  /** The bosses not built, the shortfalls, and the lines for them. */
  check: HalfBossCheck;
  settleWarnings: string[];
  /** The defects the plan places the holes with (no free wall, a boss in a box, two holes too close), one line each. */
  defects: BossLine[];
  bossWall: BossWallModel;
  stepFreeOuter: THREE.Vector2[];
  stepFreeBottom: readonly LoopPoint[];
  /** Bump at Screws' screw line the placed holes keep to whatever the plate's edits; `null` in Grow Outline. */
  screwLine: THREE.Vector2[] | null;
  /** Where a boss may not stand: on this half's keep-outs. */
  bossTaken: ((c: LoopPoint) => boolean) | undefined;
  /** This half's own keep-outs, which its bosses are named against. */
  keepOuts: FlatKeepOut[];
  pcbKeepOut: PcbKeepOut | null;
  growOutline: boolean;
  /** The baseplate holes the fit found no place for, one line each (the boss plan's own; their skips are `check`'s). */
  unfitLines: string[];
}

/** The answer the side is built on (`buildSideEnclosure`). */
export interface HalfRead {
  /** The input the side is built from. */
  input: SideEnclosureInput;
  /** The wall's rings on the floor and the outline the side is built on; `null` with no outline (nothing is built). */
  rings: HalfRings | null;
  /** The parts on the walls, each with its seat resolved, and the walls in plan they were resolved on (`null` with no
   * part), which the walls step checks them on. */
  seats: MountToWallInput[];
  seatWalls: SeatWalls | null;
  /** The holes; `null` below the Hardware pill or with no outline. */
  plan: HalfPlan | null;
  /** The part's room's drop and the bosses' keep-out drop, mm, and the floor's whole drop under the asked floor (the
   * two together, or the lift to the other half's need). */
  roomRaiseMm: number;
  keepOutRaiseMm: number;
  raiseMm: number;
  /** The read's lines before the plan: the carry, each part's room, each boss's keep-out raise, the lift. */
  lines: string[];
}

/** What a half's screws keep their bosses' boxes off on the rings `rings`: each seated part's box and its band's
 * section, each PCB part's box and its ports' cutter runs, and each wall hole. */
function screwKeepOuts(input: SideEnclosureInput, rings: HalfRings, seated: readonly FlatSeatedPart[]): FlatKeepOut[] {
  return [
    ...flatPartKeepOuts(seated, rings.frame.baseplateTopZ, input.pcbCuts ?? []),
    ...wallHoleKeepOuts(input.wallHoles, rings.outerContour, { wallThicknessMm: rings.frame.wallThicknessMm, leanMm: rings.frame.draftExpansionMm }),
  ];
}

/** The solve a plan makes once, kept across the steps it reads again (the outline the screws are chosen on is the
 * same at every step). */
interface PlanSolve {
  solved?: SolvedHalfAnchors;
}

/** Bump at Screws' screw line (`SideEnclosureInput.screwOuter`); null in Grow Outline or with none given. */
function bumpScrewOuter(input: SideEnclosureInput): readonly LoopPoint[] | null {
  return input.screwPerimeterMode === 'bump' && input.screwOuter && input.screwOuter.length >= 3 ? input.screwOuter : null;
}

/** The outline the walls stand on: the plate outline with `steps` applied (the same array with none), and why they
 * were not when the union gave no polygon. */
function steppedOutline(input: SideEnclosureInput, steps: readonly WallStep[]): SteppedOutline {
  const outline = input.faceplateContour2D ?? [];
  return steps.length > 0 && input.mf ? applyWallSteps(input.mf, outline, steps) : { loop: outline, failure: null };
}

/** The keys' keep-out the bosses keep off: with a PCB rendered, its underside under each socket's footprint (a key on
 * its own socket, its own box's bottom); handwired, every key's tiers that reach under the wall's top. */
function bossKeepOut(input: SideEnclosureInput, topZ: number): KeepOutPrism[] {
  const datum = input.pcbColumnDatum;
  const pieces = datum
    ? (input.socketFootprints ?? []).map((loop, k) => ({ loop, bottomZ: input.socketKeepOutBottomZs?.[k] ?? datum.undersideZ }))
    : input.keepOutPrisms ?? [];
  return pieces.filter((prism) => prism.bottomZ < topZ - 1e-6);
}

/**
 * THE PLAN on the floor `floorDatumZ` with the steps of `start`: the holes placed, or the steps still owed (a Bump at
 * Screws bump, or a boss short of the PCB's clearance), which the read applies to the outline and reads again.
 */
function planHalfAt(
  input: SideEnclosureInput, floorDatumZ: number, start: PlanSteps, seated: readonly FlatSeatedPart[], solve: PlanSolve,
): { owed: PlanSteps } | { plan: HalfPlan } {
  const { side, wallBottom, fasteners, pcbBoundary, pcbMountDestination, socketFootprints, mf } = input;
  // The outline before any step; the screws are chosen on it (or on the derived outline under it) and follow the
  // stepped one.
  const userOuter = input.faceplateContour2D ?? [];
  const stepped = start.steps.length > 0;
  const { loop: contour, failure: stepFailure } = steppedOutline(input, start.steps);
  const plateEdit = stepped ? input.plateEdit ?? { derivedOuter: userOuter, signature: 'none' } : input.plateEdit;
  const rings = halfRingsAt(input, contour, floorDatumZ);
  const { frame, outerContour, derivedBottomContour } = rings;
  const wallRings = rings.rings;
  const {
    bossSpec: resolvedBossSpec, wallThicknessMm: wThk, draftExpansionMm, baseplateScrewColumn, baseplateSeatMm, ridge, topZ,
    bossInsetMm: bossPerimeterInsetMm, baseplateInsetMm, bossRadiusMm, twinSeparationMm, baseColumn, faceColumn, socketClearRadiusMm,
    baseBossSpec, baseBossRadiusMm, hidden,
  } = frame;
  const defects: BossLine[] = [];
  /** Lines that name no part; a line built from a part's keep-out is pushed with its `partId` (`bossesInKeepOuts`). */
  const say = (...messages: string[]): void => { defects.push(...messages.map((message) => ({ message }))); };
  if (stepFailure) say(stepFailure);
  if (input.outlineGrowthFailure) say(input.outlineGrowthFailure);

  // What the screws keep their bosses' boxes off (`screwKeepOuts`): this half's own. The joint's column: its wider
  // boss's box decides where a screw may stand.
  const keepOuts = screwKeepOuts(input, rings, seated);
  const bossTaken = halfBossTaken(frame, keepOuts);

  // Which holes exist, and roughly where, is chosen on the UNEDITED derived outline (`plateEdit.derivedOuter`), so a
  // plate edit or a wall step never adds, drops or swaps a hole: on the edited outline a bump would read as a turn of
  // the wall. In Bump at Screws the screws are chosen on Grow Outline's line (`screwOuter`) and the wall bumps out for
  // them, so a mode switch moves no screw.
  const screwOuter = bumpScrewOuter(input);
  const screwLine = screwOuter ? cleanPolygon2D(screwOuter.map((p) => new THREE.Vector2(p.x, p.y))) : null;
  const anchorOuter = screwLine ?? (plateEdit && plateEdit.derivedOuter !== contour && plateEdit.derivedOuter.length >= 3
    ? cleanPolygon2D(plateEdit.derivedOuter.map((p) => new THREE.Vector2(p.x, p.y)))
    : outerContour);
  const plateEdited = anchorOuter !== outerContour;
  const anchorBottom = !plateEdited ? derivedBottomContour : draftPushedBottomRing(anchorOuter, draftExpansionMm);
  // The screw rule places every screw in free wall, off each keep-out (`flatScrewAnchors`), once a plan, with the
  // half's encoders.
  const anchors0 = solve.solved ??= solveHalfAnchors(frame, anchorOuter, anchorBottom, side, keepOuts, input.screwEncoders);
  // The PCB the bosses keep clear of when one is rendered.
  const pcbKeepOut = halfPcbKeepOut(input, input.pcbColumnDatum);
  // The socket rule: the outline the screws are chosen on grew for the bosses before this read, in both screw modes.
  const { anchors, warnings: settleWarnings } = settleHalfAnchors({
    frame, anchors: anchors0, anchorOuter, anchorBottom, anchorBottomIndex: anchors0.bottomIndex, socketFootprints,
    mergeClose: true,
    pcb: pcbKeepOut ? { keepOut: pcbKeepOut, column: faceColumn } : null,
    taken: bossTaken,
  });
  // A boss whose box stands in a keep-out had no free wall: a collision line.
  if (anchors0.noFreeWall) say('the parts\' boxes and cuts take the whole wall: no screw has free wall');
  defects.push(
    ...bossesInKeepOuts(anchors.faceplate, keepOuts, bossRadiusMm, 'faceplate'),
    // The PCB mount columns (a rendered PCB's) and the baseplate in a box: collision lines.
    ...fixedInKeepOuts({
      columns: input.pcbColumnDatum ? pcbBoundary?.mountingHoles ?? [] : [], columnRadiusMm: frame.baseScrewSpec.bossOuterDiameter / 2,
      mountedFromFaceplate: pcbMountDestination === 'faceplate',
      keepOuts, seated, baseplateTopZ: frame.baseplateTopZ,
    }),
  );

  // Bump at Screws: the wall takes a round bump at each screw it does not hold where Grow's wall would (the placed
  // holes, put on that same line, where the user placed them); the bumps are wall steps, so the PCB's steps add to them.
  if (mf && screwLine) {
    const bumps = screwBumpSteps({
      face: fasteners?.length ? placedHolesOnLine(fasteners, screwLine, bossPerimeterInsetMm) : anchors.faceplate,
      base: input.baseplateFasteners?.length ? input.baseplateFasteners : anchors.baseplate,
    }, screwLine, outerContour, userOuter, start.steps);
    if (bumps.length > 0) return { owed: { steps: [...start.steps, ...bumps], shortMm: start.shortMm } };
  }

  // Each anchor then follows the EDITED and stepped wall at its own place, to the same boss inset, so its boss still
  // fuses with the wall; the baseplate holes follow the bottom loop the same way (`flatEdits.fastenerFollow.ts`). A
  // hole the edit does not reach stays where it is, to the bit.
  let placed: HalfAnchors = anchors;
  if (plateEdited && plateEdit) {
    const followed = followHalfFasteners({
      anchors,
      derivedPlate: anchorOuter,
      editedPlate: outerContour,
      derivedBottom: anchorBottom,
      editedBottom: derivedBottomContour,
      insetMm: bossPerimeterInsetMm,
      baseplateInsetMm,
      bossRadiusMm,
      draftedSocketRadiusMm: socketClearRadiusMm,
      socketFootprints,
      twinSeparationMm,
      taken: bossTaken,
    });
    followed.unclearable.forEach((i) => {
      say(`screw ${i} follows the edited wall onto a socket and no position along it is clear`);
    });
    say(...followNoFreeWallLines(followed.noFreeWall, 'screw'));
    say(...followRayMissLines(followed.rayMissed, 'screw'));
    placed = { baseplate: followed.baseplate, faceplate: followed.faceplate };
    // The dots refuse a drag that would bring two holes within a boss diameter (`fastenerEditAcceptor`); a stored
    // edit applied to a re-derived outline can still do it, so say so.
    if (!holesSpacedApart(placed.faceplate, resolvedBossSpec.bossOuterDiameter)) {
      say('two screw holes stand closer than a boss diameter under the plate edits');
    }
  }

  // A wall-bottom edit moves no hole the plate cuts. The baseplate bosses stand on the floor against the wall's
  // bottom, so one within the reach of a bottom push is re-projected to its inset from the edited loop (its hole goes
  // with it); one the push does not reach is untouched.
  const followedBase = wallRings.edited
    ? reprojectWithinReach(placed.baseplate, derivedBottomContour, wallRings.bottom, baseplateInsetMm, bossTaken)
    : placed.baseplate;
  // Each boss against the wall over its whole height (`flatEdits.bossFit.ts`). Both faces are lofted from the ridge
  // chamfer's top, and a baseplate boss's root meets the ridge's face where the cone relief under it ends
  // (`bossColumnRelief`: the cone's top, or the seat where that stands higher).
  const loftBottomZ = ridge.chamferTopZ;
  const rootOverBaseplateMm = bossColumnRelief(baseplateScrewColumn, baseBossRadiusMm)?.topOverBaseplateMm ?? baseplateSeatMm;
  const bossWall: BossWallModel = {
    top: wallRings.top, bottom: wallRings.bottom, topZ, bottomZ: loftBottomZ, wallThicknessMm: wThk,
    rootRidgeMm: flatRidgeReachMm(rootOverBaseplateMm),
  };
  // The walls before any wall step round a boss, and the lines a slid hole keeps to; in Bump at Screws the line the
  // screws are chosen on.
  const stepFreeOuter = screwLine ?? (stepped ? cleanPolygon2D(userOuter.map((p) => new THREE.Vector2(p.x, p.y))) : outerContour);
  const stepFreeBottom = screwLine ? anchorBottom : stepped
    ? resolveWallBottomRings(stepFreeOuter, draftPushedBottomRing(stepFreeOuter, draftExpansionMm), wallBottom?.edits, side,
      `${wallBottom?.plateDerivationKey ?? 'plate'}|wb:${draftExpansionMm.toFixed(4)}`, wallBottom?.dotCount ?? 0).bottom
    : wallRings.bottom;
  // The faceplate holes the half builds: the default set, or the user's placement (`fasteners`). A placed hole keeps its place along the wall and stands on the active line: the
  // step-free outline inset by the boss inset (in Bump at Screws the screws' line), the line the screw gizmo slides it
  // along. A hole put on another line moves onto this one along the wall's normal, and a wall step round a boss carries
  // it out with the wall, as it carries a default hole.
  const placedFollow = fasteners?.length
    ? followHalfFasteners({
      anchors: { faceplate: placedHolesOnLine(fasteners, stepFreeOuter, bossPerimeterInsetMm), baseplate: [] },
      derivedPlate: stepFreeOuter,
      editedPlate: outerContour,
      derivedBottom: stepFreeBottom,
      editedBottom: wallRings.bottom,
      insetMm: bossPerimeterInsetMm,
      bossRadiusMm,
      draftedSocketRadiusMm: socketClearRadiusMm,
      socketFootprints,
      taken: bossTaken,
    })
    : null;
  placedFollow?.unclearable.forEach((i) => {
    say(`placed screw ${i} follows the wall step onto a socket and no position along it is clear`);
  });
  if (placedFollow) say(...followNoFreeWallLines(placedFollow.noFreeWall, 'placed screw'), ...followRayMissLines(placedFollow.rayMissed, 'placed screw'));
  if (fasteners?.length) say(...placedHolesUnprojectedLines(fasteners.length, stepFreeOuter));
  const faceHoles = placedFollow?.faceplate ?? placed.faceplate;
  // Each baseplate hole keeps clear of the faceplate holes the half builds.
  const baseFit = fitBaseplateBosses(followedBase, faceHoles, bossWall, baseColumn, baseplateInsetMm, twinSeparationMm, baseBossSpec.bossOuterDiameter, pcbKeepOut, bossTaken);
  const unfitLines = baseFit.unfit.map((i) => {
    const r = baseFit.readings[i];
    return `baseplate screw ${i} has no place where its boss keeps the wall ` +
      `(overlap at its root ${r.overlapMm.toFixed(2)}, ${r.contacts} contact(s), outer margin ${r.outerMarginMm.toFixed(2)}, cavity side ${r.sideClearanceMm.toFixed(2)} mm)`;
  });
  // Every recess keeps its ring to this half's own baseplate edge.
  const baseDefaults = holdBaseplateInset(baseFit.holes, wallRings.bottom, baseplateInsetMm);
  // A default baseplate boss whose box stands in a keep-out had no free wall, as placed under any wall-bottom edit.
  defects.push(...bossesInKeepOuts(baseDefaults, keepOuts, baseBossRadiusMm, 'baseplate'));
  // The baseplate's own placement where the user made one (placed where it was put, with the default's wall rules only).
  const placedBase = (input.baseplateFasteners?.length ?? 0) > 0
    ? settlePlacedBaseplate({
      placed: input.baseplateFasteners!, stepFreeBottom, bottom: wallRings.bottom, baseplateInsetMm, faceplate: faceHoles, wall: bossWall,
      column: baseColumn, twinSeparationMm, bossDiameterMm: baseBossSpec.bossOuterDiameter, pcb: pcbKeepOut,
    })
    : null;
  const baseHoles = placedBase?.holes ?? baseDefaults;
  const placement = {
    faceplate: fasteners?.length ? fasteners.map((f) => ({ x: f.x, y: f.y })) : null,
    baseplate: input.baseplateFasteners?.length ? input.baseplateFasteners.map((f) => ({ x: f.x, y: f.y })) : null,
  };

  // A boss short of the PCB's clearance steps the wall out, and the plan is read again on the stepped outline, until no
  // step brings a short boss closer; a boss with no place in the wall, or still in the PCB then, is skipped with its
  // hole, and one short of the clearance off the PCB is built; each is named (`flatEdits.bossCheck.ts`). With the plan
  // rule too, every boss disc off the PCB's outline wherever it stands. In Grow Outline the wall never steps: the
  // outline's one even growth already answered the PCB, so the check only skips and names what the capped growth left.
  const growOutline = (input.screwPerimeterMode ?? 'grow') === 'grow';
  const planOutlines = halfPcbOutlines(input);
  const check = checkHalfBosses({
    faceplate: faceHoles, baseplate: baseHoles,
    baseplateUnfit: placedBase?.unfit ?? baseFit.unfit, wall: bossWall, faceColumn, baseColumn, pcb: pcbKeepOut, stepOutline: userOuter,
    planPcb: planOutlines && pcbKeepOut ? { outlines: planOutlines, bossRadiusMm: Math.max(bossRadiusMm, baseBossRadiusMm), growOutline } : null,
    mayStep: !!mf && !growOutline,
    shortMm: start.shortMm,
    faceRun: hidden?.run ?? null,
  });
  if (mf && check.steps.length > 0) return { owed: { steps: mergeWallSteps(start.steps, check.steps), shortMm: check.shortMm } };
  return {
    plan: {
      rings, steps: start.steps, shortMm: start.shortMm, anchors, screwCount: anchors0.count ?? null,
      placed, faceHoles, baseHoles, baseDefaults, placedBase: placedBase?.holes ?? null, placement, check, settleWarnings, defects, bossWall, stepFreeOuter, stepFreeBottom, screwLine,
      bossTaken, keepOuts, pcbKeepOut, growOutline, unfitLines,
    },
  };
}

/** THE PARTS' SEATS on the walls of `r` in plan (`flatPartSeats`): the parts with their seats, and those walls. */
const seatsOn = (input: SideEnclosureInput, r: HalfRings): { mounts: MountToWallInput[]; walls: SeatWalls | null } =>
  flatPartSeats(r, input.mounts, input.faceplateBottomZ);

/** The keep-out raise of a plan's baseplate bosses on its floor: the floor's drop more they need, mm (0: none), a
 * line per boss that asks one, and each such boss with its own drop. */
export interface PlanKeepOutRaise {
  raiseMm: number;
  lines: string[];
  bosses: { at: LoopPoint; raiseMm: number }[];
}

/**
 * THE KEEP-OUT RAISE of the baseplate bosses `plan` builds (the skipped left out), on its floor
 * (`baseplateBossKeepOutRaise`): how much lower the floor must stand for each boss, its cap and its web to keep off the
 * keys' keep-out (`bossKeepOut`). None without the WASM module, which builds no boss.
 */
export function planKeepOutRaise(input: SideEnclosureInput, plan: HalfPlan): PlanKeepOutRaise {
  if (!input.mf) return { raiseMm: 0, lines: [], bosses: [] };
  const builtBase = plan.baseHoles.filter((_, i) => !plan.check.skipBaseplate.includes(i));
  const frame = plan.rings.frame;
  const spec = {
    seatZ: frame.baseplateBossAnchorZ, columnHeightMm: frame.baseColumnHeightMm, bossRadiusMm: frame.baseBossRadiusMm,
    tanDraft: frame.tanDraft, innerFootRing: flatInnerFootRing(plan.rings.rings.bottom, frame.wallThicknessMm),
  };
  const keepOut = bossKeepOut(input, frame.topZ);
  const all = baseplateBossKeepOutRaise(builtBase, spec, keepOut);
  // Each boss's own drop, read only where one asks any.
  const bosses = all.raiseMm > 0
    ? builtBase.map((at) => ({ at: { x: at.x, y: at.y }, raiseMm: baseplateBossKeepOutRaise([at], spec, keepOut).raiseMm })).filter((b) => b.raiseMm > 0)
    : [];
  return { raiseMm: all.raiseMm, lines: all.lines, bosses };
}

/** The plan on `floorDatumZ` from `start`, its owed steps applied and read again until none is owed; the screws solved
 * once. */
function planHalf(input: SideEnclosureInput, floorDatumZ: number, start: PlanSteps, seated: readonly FlatSeatedPart[]): HalfPlan {
  const solve: PlanSolve = {};
  let steps = start;
  for (;;) {
    const out = planHalfAt(input, floorDatumZ, steps, seated, solve);
    if ('plan' in out) return out.plan;
    steps = out.owed;
  }
}

/** The boss plan's own lines: the screws merged or left on a socket, the bosses skipped or short or with no place, the
 * defects. */
const planLines = (plan: HalfPlan): string[] => [...plan.settleWarnings, ...plan.check.skipped, ...plan.check.stuck, ...plan.unfitLines, ...plan.defects.map((line) => line.message)];

/**
 * THE ASKED READ of one flat half (see the header): the floor, the outline and the holes worked out before anything is
 * built, the screws solved on the half's own outline against its own keep-outs; its drop is the half's need. A half with no outline reads
 * nothing (`rings` null). The side is built on the read at the met floor (`meetHalf`, `planMetHalf`).
 */
export function readHalf(input: SideEnclosureInput): HalfRead {
  const lines: string[] = [];
  const outline = input.faceplateContour2D;
  const none = { roomRaiseMm: 0, keepOutRaiseMm: 0, raiseMm: 0 };
  if (!outline || outline.length < 3) return { input, rings: null, seats: [], seatWalls: null, plan: null, ...none, lines };
  const start: PlanSteps = { steps: [], shortMm: {} };
  const askedRings = halfRingsAt(input, outline, input.floorDatumZ);
  const { frame } = askedRings;

  // THE PART'S ROOM: the parts seated in plan on the floor of the Cavity Depth's minimum (the asked floor less the
  // slider's depth over its minimum), each part's box under the keys over its seat; the shortfall lowers the asked
  // floor by it, once, and the seats are resolved again in plan there (see the header). So the slider deepens the
  // case past the parts' need by its own setting, both ways.
  const overMinMm = Math.max(0, input.depthOverMinimumMm ?? 0);
  const minRings = overMinMm > 0 ? halfRingsAt(input, askedRings.contour, input.floorDatumZ + overMinMm) : askedRings;
  const roomSeats = seatsOn(input, minRings);
  const room = flatPartRoomRaise({ parts: seatedOf(roomSeats.mounts), baseplateTopZ: minRings.frame.baseplateTopZ, plateUndersideZ: frame.topZ, keepOut: input.keepOutPrisms ?? [] });
  lines.push(...room.lines);
  if (overMinMm > 0) lines.push(`the parts' room read on the Cavity Depth's minimum, ${overMinMm.toFixed(2)} mm over the asked floor`);
  const roomRaiseMm = Math.max(0, room.raiseMm);
  const roomRings = roomRaiseMm > 0 ? halfRingsAt(input, askedRings.contour, input.floorDatumZ - roomRaiseMm) : askedRings;
  const seats = roomRings === minRings ? roomSeats : seatsOn(input, roomRings);
  const roomFloorZ = roomRings.floorDatumZ;

  // The walls alone, below the Hardware pill.
  if (input.hardware === false) {
    return {
      input, rings: roomRings, seats: seats.mounts, seatWalls: seats.walls, plan: null,
      roomRaiseMm, keepOutRaiseMm: 0, raiseMm: roomRaiseMm, lines,
    };
  }

  const placed = planHalf(input, roomFloorZ, start, seatedOf(seats.mounts));
  // The bosses' keep-out raise, on the baseplate bosses the plan builds: the floor lower by it, and the plan read
  // again there from its steps.
  const keepOut = planKeepOutRaise(input, placed);
  lines.push(...keepOut.lines);
  const keptSeats = keepOut.raiseMm > 0 ? seatsOn(input, halfRingsAt(input, placed.rings.contour, roomFloorZ - keepOut.raiseMm)) : seats;
  const plan = keepOut.raiseMm > 0 ? planHalf(input, roomFloorZ - keepOut.raiseMm, placed, seatedOf(keptSeats.mounts)) : placed;
  return {
    input, rings: plan.rings, seats: keptSeats.mounts, seatWalls: keptSeats.walls, plan,
    roomRaiseMm, keepOutRaiseMm: keepOut.raiseMm, raiseMm: roomRaiseMm + keepOut.raiseMm, lines,
  };
}

/** A half on the floor the two halves meet on (`meetHalf`): its asked read, the lift that took it there (`null`: none,
 * it stands on its own read's floor), and its parts seated there. */
export interface HalfMeet {
  read: HalfRead;
  liftMm: number | null;
  /** The rings on the met floor; `null` with no outline. */
  rings: HalfRings | null;
  seats: MountToWallInput[];
  seatWalls: SeatWalls | null;
  /** The read's line for the meet; `null` on the read's own floor. */
  line: string | null;
}

/**
 * THE HALVES' MEET: `read` lifted `liftMm` under the floor its input asked (the other half's need, or on the meet
 * again the drop the halves' screws asked), its parts seated again in plan on that floor; with no lift, the read's own
 * floor and seats. The half's own drop is under the lift, so nothing more is asked. `line`: why it stands there, for the
 * read's lines.
 */
export function meetHalf(
  read: HalfRead, liftMm: number | null, line = `lifted ${(liftMm ?? 0).toFixed(2)} mm under the asked floor, to the other half's need`,
): HalfMeet {
  if (!read.rings || liftMm === null) {
    return { read, liftMm: null, rings: read.rings, seats: read.seats, seatWalls: read.seatWalls, line: null };
  }
  const rings = halfRingsAt(read.input, read.rings.contour, read.input.floorDatumZ - liftMm);
  const seats = seatsOn(read.input, rings);
  return { read, liftMm, rings, seats: seats.mounts, seatWalls: seats.walls, line };
}

/**
 * THE READ THE SIDE IS BUILT ON: the plan read again on the met floor, the half's screws solved on its own outline
 * against its own keep-outs there (see the header). Its wall steps are worked out again from none for the holes it
 * builds, never kept from the asked read. A half on its own read's floor is its asked read: the plan would be the same.
 */
export function planMetHalf(meet: HalfMeet): HalfRead {
  const { read, liftMm, rings } = meet;
  if (!rings || liftMm === null) return read;
  const lines = meet.line === null ? read.lines : [...read.lines, meet.line];
  const met: HalfRead = { ...read, rings, seats: meet.seats, seatWalls: meet.seatWalls, raiseMm: liftMm, lines };
  if (!read.plan) return met;
  const plan = planHalf(read.input, rings.floorDatumZ, { steps: [], shortMm: {} }, seatedOf(meet.seats));
  return { ...met, rings: plan.rings, plan };
}

/** Every line the read writes: its own, then the boss plan's. */
export const readLines = (read: HalfRead): string[] => [...read.lines, ...(read.plan ? planLines(read.plan) : [])];

/** The read in one line, for the plate check: the drops, the floor, the steps, and every line it writes. */
export function readLine(read: HalfRead): string {
  const floor = read.rings ? `floor z ${read.rings.floorDatumZ.toFixed(2)}` : 'no outline';
  const steps = read.plan ? `${read.plan.steps.length} wall step(s)` : 'no hardware';
  const all = readLines(read);
  return `room ${read.roomRaiseMm.toFixed(2)} mm, keep-out ${read.keepOutRaiseMm.toFixed(2)} mm, drop ${read.raiseMm.toFixed(2)} mm, ${floor}; ${steps}; `
    + (all.length > 0 ? all.join('; ') : 'nothing short');
}
