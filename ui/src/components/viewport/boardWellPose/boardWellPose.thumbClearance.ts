/**
 * Thumb cluster clearance solve: the cluster comes down just enough that it
 * clears the finger matrix.
 *
 * Runs AFTER the finger matrix is final and the cluster is posed on it as one
 * rigid shape (the primary on the resting thumb tip, every other key following
 * from the shape, `boardWellPose.thumbShape.ts`).
 * Translates the whole posed cluster along one direction in plan only (`along`: on a well the thumb's line, away from
 * the pointer home; in plan board -Y, proximal, toward the typist), as far as it takes for no thumb key's body
 * stack to come within `CLEARANCE_SAFETY_BUFFER_MM` of any finger key's, nor
 * within the plate web's minimum (`THUMB_WEB_REQUIRED_MM`): the push jumps by
 * the worst pair's shortfall (a rigid move opens no gap faster than it moves,
 * so no crossing is passed) and lands within `PLACEMENT_TOLERANCE_MM` of where
 * the test first holds, on the clear side. No
 * rotation, no Z change: the pose is the model's and this step never edits it. The pose's own push on a well runs
 * after the user's moves over the cluster with them (`pushThumbClusterAlong`), and the half's anchor takes its own on
 * the cluster with no move (`anchorPushMmOf`); the bar's Push clear runs the same solve along the same line on the
 * cluster as drawn (`validation/pushClear.ts`).
 *
 * The test is the one rows and columns are solved against: one keep-out body
 * per key (`buildKeepOutBox`: the switch's body under the plate and the cap
 * swept to full press) and `keepOutSeparationMm` (SAT). The buffer is the same
 * 0.50mm physical safety clearance the row chord solve and the live
 * collision check (`pairwiseBodySolver.ts`) apply to every pair, so a
 * cluster this step reports as clear is also clear in the banner: no
 * thumb-finger entry of either kind (interpenetration or sub-buffer
 * deficit). THE WEB: the box is the switch's body and the cap, not the socket.
 * Holding a thumb key's box `SOCKET_WEB_MIN_MM` from a finger key's, as the column
 * walk holds two columns', keeps bodies and caps that far apart, and the push
 * carries on until it holds; the plate's web between the sockets in plan is held
 * by the footprints (the plan keep-out). The web over a height step between a
 * thumb key and a finger key is not read here: the walls name it.
 *
 * `THUMB_CLEARANCE_MAX_OFFSET_MM` (40mm) is the proximal cap; a preset that
 * needs more may exceed it, with the excess reported in the banner
 * (`beyondCapMm` on the note). The search itself stops at
 * `THUMB_CLEARANCE_SEARCH_LIMIT_MM`. Where the boxes and the footprints hold
 * before it and the web does not by it, the cluster stops where they hold and
 * the result names the web's shortfall (`webShortMm`), a caution in the banner;
 * where even they do not, the cluster is left at the limit and the result says
 * `cleared: false` -- a failure the telemetry and banner report, never a
 * silent give-up.
 *
 * The unit drop runs BEFORE the push, on the cluster with no move. It is a
 * FLOOR on top of the seat the hand gives it: the cluster arrives already at
 * the hand's home height against the matrix (`thumbHomeOffsetOf`), and the
 * drop only lowers it further while it is still too high, never raises it.
 * `solveThumbClusterHeightDrop` compares the highest thumb keep-out top
 * against the highest keep-out top of the reference keys the caller hands
 * it -- the bottom-row keys of the four primary finger columns
 * (`primaryBottomRowOf`) -- and, when the thumb is higher, lowers the WHOLE
 * cluster in board Z by the difference, primary included: the cluster is
 * treated as a unit. A pure Z translation, as the push is one in plan: no
 * rotation, no X or Y change, and the push then runs on the lowered
 * cluster.
 *
 * Beside the boxes, every thumb-finger pair's placeholder
 * footprints clear the plan keep-out (`boardWellPose.footprint.ts`,
 * `planRequiredMm`: 1.2 mm, or the pair's gap in the file where that is
 * less), read in the hand's frame the cluster is posed in; a pair's margin is
 * the smaller of the two, and a binding plan pair names its bodies
 * 'placeholder'.
 *
 * Thumb vs thumb: every pair of one half's thumb keys, same row or stacked,
 * is the full keep-out box with the 0.50mm buffer, like every other pair.
 * Inside the rigid cluster the shape is the authority: nothing here widens
 * it, and a pair short of the buffer shows as a deficit in the live check.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { CLEARANCE_SAFETY_BUFFER_MM } from '@/components/viewport/validation/types';
import {
  aabbsWithin,
  bodiesAabb,
  boxTopCentre,
  buildKeepOutBox,
  keepOutSeparationMm,
  type KeepOutSpec,
  type KeyBody,
  translateKeyBody,
  type Vec3,
} from './boardWellPose.bodies';
import {
  footprintGapMm, footprintOf, footprintsWithin, planRequiredMm, shiftFootprint, type PlanKeepOut, type PlanPoint,
} from './boardWellPose.footprint';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import { clearanceReadsShort, webReadsShort } from '../validation/clearanceReading';
import { PLACEMENT_TOLERANCE_MM, placementJumpMm } from './boardWellPose.rows';
import type {
  ThumbClearanceKey,
  ThumbClearancePair,
  ThumbClearanceResult,
} from './boardWellPose.types';

/** The proximal cap, 40mm. It may be exceeded, the excess reported. */
export const THUMB_CLEARANCE_MAX_OFFSET_MM = 40;
/** How far the search runs before it gives up (and reports it), mm.
 * Twice the cap. */
export const THUMB_CLEARANCE_SEARCH_LIMIT_MM = 2 * THUMB_CLEARANCE_MAX_OFFSET_MM;

/** How far a thumb key's keep-out box must stand from a finger key's: the web minimum, as the column walk holds two
 * columns' boxes. The box is the switch's body and the cap, not the socket. */
const THUMB_WEB_REQUIRED_MM = Math.max(SOCKET_WEB_MIN_MM, CLEARANCE_SAFETY_BUFFER_MM);
/** AABB broad-phase slack: a key pair whose bounds are further apart than the
 * web cannot be short of it (nor of the smaller buffer), so gating at the web changes no answer. */
const GATE_SLACK_MM = THUMB_WEB_REQUIRED_MM + 1e-6;
/** The same gate for the footprints, at the web minimum. */
const PLAN_GATE_SLACK_MM = SOCKET_WEB_MIN_MM + 1e-6;

interface PlacedStack {
  key: ThumbClearanceKey;
  box: KeyBody;
  aabb: { min: Vec3; max: Vec3 };
  /** Its placeholder's footprint in plan; absent where no plan keep-out is held (the height drop). */
  footprint?: PlanPoint[];
}

/** `spec`: the board's resolved keep-out spec, the same one the
 * row and column solves box with. */
function stackOf(
  key: ThumbClearanceKey, capDatumLiftMm: number, spec: Readonly<KeepOutSpec>, planKeepOut?: PlanKeepOut,
): PlacedStack {
  const box = buildKeepOutBox(key.position, key.rotation[0], key.rotation[1], {
    liftMm: capDatumLiftMm,
    rotZRad: key.rotation[2],
    unitWidth: key.unitWidth,
    unitHeight: key.unitHeight,
    spec,
  });
  const footprint = planKeepOut
    ? footprintOf(key.position, key.rotation[0], key.rotation[1], key.rotation[2], planKeepOut.plan)
    : undefined;
  return { key, box, aabb: bodiesAabb([box]), ...(footprint ? { footprint } : {}) };
}

/** The finger keys a cluster is cleared from, boxed once (`thumbClearanceFingersOf`): the fingers do not move while
 * the cluster's drop and pushes are solved. */
export interface ThumbClearanceFingers {
  stacks: readonly PlacedStack[];
  byId: ReadonlyMap<string, PlacedStack>;
}

/** The half's finger keys boxed for the cluster's solves, the board's spec and lift and the half's plan keep-out. */
export function thumbClearanceFingersOf(
  fingers: ReadonlyArray<ThumbClearanceKey>, capDatumLiftMm: number, spec: Readonly<KeepOutSpec>, planKeepOut: PlanKeepOut,
): ThumbClearanceFingers {
  const stacks = fingers.map((k) => stackOf(k, capDatumLiftMm, spec, planKeepOut));
  return { stacks, byId: new Map(stacks.map((s) => [s.key.keyId, s])) };
}

/** The same body, translated rigidly by `dx`, `dy` in plan. */
function shiftedInPlan(stack: PlacedStack, dx: number, dy: number): PlacedStack {
  return {
    key: stack.key,
    box: translateKeyBody(stack.box, [dx, dy, 0]),
    aabb: {
      min: [stack.aabb.min[0] + dx, stack.aabb.min[1] + dy, stack.aabb.min[2]],
      max: [stack.aabb.max[0] + dx, stack.aabb.max[1] + dy, stack.aabb.max[2]],
    },
    ...(stack.footprint ? { footprint: shiftFootprint(stack.footprint, dx, dy) } : {}),
  };
}

/** The push in plan: board -Y, proximal, toward the typist. */
const PROXIMAL: PlanDirection = [0, -1];

/** What one step of the push reads between the cluster and the fingers. */
interface StepReading {
  /** The pair with the smallest margin over its requirement, the web among them, or undefined when no pair is within
   * the broad-phase gate. */
  worst: ThumbClearancePair | undefined;
  /** The same with the web left out: the boxes against the buffer, the footprints against the plan keep-out. */
  worstHeld: ThumbClearancePair | undefined;
  /** The keep-out boxes clear the buffer, and also the web. */
  boxesClear: boolean;
  webClear: boolean;
  /** The least thumb-finger box separation within the gate, mm (Infinity: none). */
  webMm: number;
}

/** The step's reading (`StepReading`): every thumb-finger pair's boxes against the buffer and the web, and its
 * placeholder footprints against the pair's plan keep-out. */
function worstPair(
  thumbs: ReadonlyArray<PlacedStack>, fingers: ReadonlyArray<PlacedStack>, planKeepOut: PlanKeepOut,
): StepReading {
  let worst: ThumbClearancePair | undefined;
  let worstHeld: ThumbClearancePair | undefined;
  let webMm = Infinity;
  const lessOf = (than: ThumbClearancePair | undefined, pair: ThumbClearancePair): ThumbClearancePair =>
    (than && pair.separationMm - pair.requiredMm >= than.separationMm - than.requiredMm ? than : pair);
  const consider = (t: PlacedStack, f: PlacedStack, separationMm: number, requiredMm: number, held: boolean): void => {
    const pair = { thumbLabel: t.key.label, fingerLabel: f.key.label, separationMm, requiredMm };
    worst = lessOf(worst, pair);
    if (held) worstHeld = lessOf(worstHeld, pair);
  };
  for (const t of thumbs) {
    for (const f of fingers) {
      if (aabbsWithin(t.aabb, f.aabb, GATE_SLACK_MM)) {
        const separationMm = keepOutSeparationMm(t.box, f.box);
        webMm = Math.min(webMm, separationMm);
        consider(t, f, separationMm, CLEARANCE_SAFETY_BUFFER_MM, true);
        consider(t, f, separationMm, THUMB_WEB_REQUIRED_MM, false);
      }
      if (t.footprint && f.footprint && footprintsWithin(t.footprint, f.footprint, PLAN_GATE_SLACK_MM)) {
        const gapMm = footprintGapMm(t.footprint, f.footprint);
        consider(t, f, gapMm, planRequiredMm(planKeepOut, t.key.keyId, f.key.keyId), true);
      }
    }
  }
  return {
    worst, worstHeld, webMm,
    boxesClear: webMm - CLEARANCE_SAFETY_BUFFER_MM >= -1e-9, webClear: webMm - THUMB_WEB_REQUIRED_MM >= -1e-9,
  };
}

const isClear = (pair: ThumbClearancePair | undefined): boolean =>
  pair === undefined || pair.separationMm - pair.requiredMm >= -1e-9;

/** Where a test first holds along the push: the offset, the reading there, and the reading just short of it (whose
 * worst pair is the one the push moved the cluster off). */
interface Crossing {
  offsetMm: number;
  reading: StepReading;
  short: StepReading;
}

/**
 * The offset in `(lo, hi]` at which a test first holds, false at `lo` and true at `hi`, to `PLACEMENT_TOLERANCE_MM`,
 * its clear end returned. The push is rigid, so a reading short by its shortfall stands at least that far under the
 * crossing: the bracket's low end is carried by it, and a bracket a jump left within the tolerance needs no reading
 * more. A wider one is halved. Where a test toggles inside the bracket, the push lands on a crossing, always clear.
 */
function crossingIn(
  lo: number, loReading: StepReading, hi: number, hiReading: StepReading,
  test: ThumbTest, readingAt: (offsetMm: number) => StepReading,
): Crossing {
  let [a, b, short, reading] = [lo + test.shortfallMm(loReading), hi, loReading, hiReading];
  while (b - a > PLACEMENT_TOLERANCE_MM) {
    const mid = (a + b) / 2;
    const r = readingAt(mid);
    if (test.holds(r)) [b, reading] = [mid, r];
    else [a, short] = [mid + test.shortfallMm(r), r];
  }
  return { offsetMm: b, reading, short };
}

/** One test the push reads: whether a reading holds it, and how far short of it the reading is, mm (0 or less where it
 * holds). */
interface ThumbTest {
  holds: (r: StepReading) => boolean;
  shortfallMm: (r: StepReading) => number;
}

/** A pair's shortfall under its requirement, mm; none in the gate is none short. */
const pairShortfallMm = (pair: ThumbClearancePair | undefined): number =>
  (pair === undefined ? -Infinity : pair.requiredMm - pair.separationMm);

/** A unit direction in plan, the half's frame (x, y). */
export type PlanDirection = readonly [number, number];

/**
 * The thumb clearance for one half: the translation along `along` (in plan, flat: no Z) at which the posed thumb
 * cluster first clears every finger key, to `PLACEMENT_TOLERANCE_MM` on the clear side (jumps by the shortfall,
 * `placementJumpMm`), up to `THUMB_CLEARANCE_SEARCH_LIMIT_MM` (past the 40mm cap when a preset needs it). The result's
 * offsets are distances along it.
 *
 * `thumbs` and `fingers` are the half's placed keys in its own frame (a right
 * half's frame is the reflected one, so -Y is proximal on both).
 * `capDatumLiftMm` is the stack-datum lift the renderer and every other
 * clearance solve use (`glbModelOriginOffsetZMm` on a standard PCB, else 0).
 */
export function solveThumbClusterClearance(
  thumbs: ReadonlyArray<ThumbClearanceKey>,
  /** The finger keys, boxed with the same lift, spec and plan keep-out (`thumbClearanceFingersOf`). */
  fingers: ThumbClearanceFingers,
  capDatumLiftMm: number,
  spec: Readonly<KeepOutSpec>,
  /** The half's plan keep-out. */
  planKeepOut: PlanKeepOut,
  /** The push's direction, a unit vector in plan: on a well the thumb's line (the pose's push and the bar's Push
   * clear, `validation/pushClear.ts`); in plan board -Y (`PROXIMAL`). */
  along: PlanDirection = PROXIMAL,
): ThumbClearanceResult {
  if (thumbs.length === 0 || fingers.stacks.length === 0) {
    return { offsetMm: 0, cleared: true, boxOffsetMm: 0 };
  }
  const thumbStacks = thumbs.map((k) => stackOf(k, capDatumLiftMm, spec, planKeepOut));
  const fingerStacks = fingers.stacks;

  const before = worstPair(thumbStacks, fingerStacks, planKeepOut);
  const worstBefore = before.worst;
  if (isClear(worstBefore)) {
    return { offsetMm: 0, cleared: true, worstBefore, boxOffsetMm: 0 };
  }
  const readingAt = (offsetMm: number): StepReading =>
    worstPair(thumbStacks.map((s) => shiftedInPlan(s, along[0] * offsetMm, along[1] * offsetMm)), fingerStacks, planKeepOut);

  // Each test the push reads, and the jump in which it first holds, closed to its crossing only where the result reads
  // it (`crossingOf`). The push runs until every pair holds, the web among them (`all`). It notes on the way where the
  // boxes and the footprints hold without the web (`held`, the push's stop when the web is not reached by the search
  // limit), and where the boxes alone clear the buffer (`heldBox`) and the web too (`box`), the stage record's split of
  // the push.
  type TestName = 'all' | 'held' | 'heldBox' | 'box';
  const tests: Readonly<Record<TestName, ThumbTest>> = {
    all: { holds: (r) => isClear(r.worst), shortfallMm: (r) => pairShortfallMm(r.worst) },
    held: { holds: (r) => isClear(r.worstHeld), shortfallMm: (r) => pairShortfallMm(r.worstHeld) },
    heldBox: { holds: (r) => r.boxesClear, shortfallMm: (r) => CLEARANCE_SAFETY_BUFFER_MM - r.webMm },
    box: { holds: (r) => r.boxesClear && r.webClear, shortfallMm: (r) => THUMB_WEB_REQUIRED_MM - r.webMm },
  };
  const brackets: Partial<Record<TestName, Crossing | [lo: number, loReading: StepReading, hi: number, hiReading: StepReading]>> = {};
  for (const name of ['heldBox', 'box', 'held'] as const) {
    if (tests[name].holds(before)) brackets[name] = { offsetMm: 0, reading: before, short: before };
  }
  const crossingOf = (name: TestName): Crossing | undefined => {
    const bracket = brackets[name];
    if (!Array.isArray(bracket)) return bracket;
    const closed = crossingIn(...bracket, tests[name], readingAt);
    brackets[name] = closed;
    return closed;
  };
  // The push is a rigid move along one direction, and a cluster cannot open a gap faster than it moves, so each jump is the least
  // shortfall of the tests the result reads that do not hold yet (`all`, and `box` for the stage record's split): it
  // never passes either crossing, and lands within the tolerance of each, so neither needs a reading more.
  let lastOffsetMm = 0;
  let last = before;
  for (;;) {
    const shortfallMm = Math.min(...(['box', 'all'] as const)
      .filter((name) => brackets[name] === undefined)
      .map((name) => tests[name].shortfallMm(last)));
    const offsetMm = Math.min(lastOffsetMm + placementJumpMm(shortfallMm), THUMB_CLEARANCE_SEARCH_LIMIT_MM);
    const reading = readingAt(offsetMm);
    for (const name of ['heldBox', 'box', 'held', 'all'] as const) {
      if (brackets[name] === undefined && tests[name].holds(reading)) {
        brackets[name] = [lastOffsetMm, last, offsetMm, reading];
      }
    }
    const all = crossingOf('all');
    if (all !== undefined) {
      return {
        offsetMm: all.offsetMm, cleared: true, worstBefore, bindingPair: all.short.worst,
        boxOffsetMm: crossingOf('box')?.offsetMm ?? all.offsetMm,
      };
    }
    lastOffsetMm = offsetMm;
    last = reading;
    if (offsetMm >= THUMB_CLEARANCE_SEARCH_LIMIT_MM) break;
  }
  // The search limit came first for the web: the cluster stops where the boxes and the footprints hold, the web short
  // there (the collisions bar names it). What is reported is read as the check reads it (`clearanceReading.ts`, 0.1
  // mm): a web that reads at its minimum is no shortfall, and a cluster at the limit whose pairs read clear is cleared.
  const webShort = (webMm: number): { webShortMm?: number } =>
    (webReadsShort(webMm) ? { webShortMm: THUMB_WEB_REQUIRED_MM - webMm } : {});
  const held = crossingOf('held');
  if (held !== undefined) {
    const heldBox = crossingOf('heldBox');
    return {
      offsetMm: held.offsetMm, cleared: true, worstBefore,
      bindingPair: held.offsetMm > 0 ? held.short.worstHeld : undefined,
      boxOffsetMm: heldBox !== undefined && heldBox.offsetMm <= held.offsetMm ? heldBox.offsetMm : held.offsetMm,
      ...webShort(held.reading.webMm),
    };
  }
  const heldShort = last.worstHeld !== undefined && clearanceReadsShort(last.worstHeld.separationMm, last.worstHeld.requiredMm);
  return {
    offsetMm: THUMB_CLEARANCE_SEARCH_LIMIT_MM,
    cleared: !heldShort,
    worstBefore,
    bindingPair: last.worst,
    boxOffsetMm: crossingOf('box')?.offsetMm ?? THUMB_CLEARANCE_SEARCH_LIMIT_MM,
    ...(heldShort ? {} : webShort(last.webMm)),
  };
}

/**
 * The unit drop for one half: how far the whole posed cluster must drop
 * in board Z so that its highest keep-out top is at or below the reference
 * row's highest keep-out top (the primary columns' bottom-row keys).
 *
 * A key's keep-out top is the centre of its keep-out box's top face
 * (`boxTopCentre`: the cap top, along the key's own normal). The cluster moves as a unit, so
 * the drop is exactly the excess of the highest thumb top over the row's
 * highest top, or 0 when the cluster is already at or below it -- never a
 * rise. `bottomRow` is the reference row, placed (the caller picks it:
 * `primaryBottomRowOf`). Empty inputs need no drop.
 */
export function solveThumbClusterHeightDrop(
  thumbs: ReadonlyArray<ThumbClearanceKey>,
  /** The reference row's keys, by id, among `fingers`. */
  bottomRow: ReadonlyArray<string>,
  /** The finger keys, boxed with the same lift and spec (`thumbClearanceFingersOf`). */
  fingers: ThumbClearanceFingers,
  capDatumLiftMm: number,
  spec: Readonly<KeepOutSpec>,
): ThumbHeightDropResult {
  const rowStacks = bottomRow.flatMap((id) => fingers.byId.get(id) ?? []);
  if (thumbs.length === 0 || rowStacks.length === 0) {
    return { dropMm: 0 };
  }
  const highest = (stacks: ReadonlyArray<PlacedStack>): { key: ThumbClearanceKey; topMm: number } => {
    let best = { key: stacks[0].key, topMm: -Infinity };
    for (const stack of stacks) {
      const topMm = boxTopCentre(stack.box)[2];
      if (topMm > best.topMm) best = { key: stack.key, topMm };
    }
    return best;
  };
  const thumb = highest(thumbs.map((key) => stackOf(key, capDatumLiftMm, spec)));
  const row = highest(rowStacks);
  return { dropMm: Math.max(0, thumb.topMm - row.topMm) };
}

/** One half's unit drop. */
export interface ThumbHeightDropResult {
  /** Board -Z translation applied to the whole posed cluster, mm, >= 0. */
  dropMm: number;
}
