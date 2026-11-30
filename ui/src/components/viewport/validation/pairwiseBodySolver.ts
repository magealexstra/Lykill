/**
 * Pairwise body clearance for the live collision report.
 *
 * Each key is one keep-out box (`buildKeepOutBox`, the same box the row, column and thumb solves place against: socket,
 * housing, cap and pins), and a pair is reported from the SAT separation between two boxes (`keepOutSeparationMm`).
 * Every pair on a half is tested, finger or thumb, same row or stacked, with the same buffer; trackballs keep their
 * own spherical clearance path and are skipped here.
 *
 * The box carries each cap at its true size (its 1u skirt plus one pitch per unit over 1) and swept from rest to full
 * press, so a pair is tested with its caps pressed.
 *
 * The spec is per key: a key naming its own switch has its own standard's, socket's and cap's box
 * (`keepOutSelectionOfKey`); every other key takes the board's, resolved once from the `switchType` and `keycapProfile`
 * on the `ValidationEngineOptions`. A key given its own room (`ValidationEngineOptions.keyClearance`, a craft's switch) has
 * its box widened by it (`withKeyClearance`).
 *
 * A PCB's keys cannot move, so the check yields: a pair of two stock keys (`KeyNode.stock`) is held to the smaller of
 * the buffer and its gap in the file (`fileGapMm`), the same two boxes at the file's own flat seats (x, y, rotation; no
 * height, no tilt). Two stock keys never flag; once the user moves either, the buffer applies. Without
 * `ValidationEngineOptions.fileSwitches` every pair takes the buffer. Every clearance here, a pair's boxes, its plan gap,
 * a key against a part, a part against a part, and whether two boxes intersect (a blocking collision) or only fall short
 * (a caution), is read to 0.1 mm before it is compared (`clearanceReadsShort`, `clearanceReading.ts`). A pair short in
 * its boxes and a pair short in plan are two lines, each carrying the figure it fell short at (`CautionFigure`), so an
 * acceptance holds the quantity that failed.
 *
 * Beside the boxes, every pair's PLACEHOLDER FOOTPRINTS (each key's socket's plate box, `keyPlaceholderPlan`) keep the
 * web minimum, `SOCKET_WEB_MIN_MM`, between them in plan, read in the hand's frame with the tent taken out
 * (`boardWellPose.footprint.ts`); a pair passes when both clear. A stock pair is held to the smaller of 1.2 mm and its
 * plan gap in the file, as above (a PCB board's keys never move: its pairs sit at their file gaps and never flag). A
 * pair inside the one rigid thumb cluster (two thumb keys, neither user-added) is held to its gap as the cluster is
 * posed and never flags in plan.
 *
 * A pair with a key the user added, the two in one plane at one turn (an add seated beside its anchor), is read in the
 * keys' own plane and held to the gap one pitch leaves (`seatedPairPlan`, `boardWellPose.footprint.ts`): the hand's
 * plan foreshortens a pitched flat pair, and 1.2 mm would refuse every seat one pitch from its anchor.
 *
 * The plan check speaks only of a pair whose centres stand CLOSER than one pitch (`onePitchMm`: the switch standard's,
 * or the board's own tightest pair in its file where that is a hair under it, the lily58's columns at 19.00), flat or
 * in the well, added key or not. Such a pair is held to the gap one pitch leaves between the two placeholders (MX 1.05
 * mm, Choc 0.50; never more than 1.2), a stock pair to its gap in the file where that is less. A pair at a pitch or
 * further is never flagged in plan. Two keys set in two plates (`ValidationEngineOptions.keyPlate`, a craft's two panels)
 * have no web between them: they are held by their boxes alone.
 *
 * A craft names its lines itself (`ValidationEngineOptions.craftWords`): its name as the card's place, a label for every
 * key and part, and its own second clause for a strike. Without it every line reads as a keyboard's.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { LykillSwitch } from '@/types/lykillBoard';
import {
  aabbsWithin,
  bodiesAabb,
  buildKeepOutBox,
  keepOutSeparationMm,
  resolveKeepOutSpec,
  type KeepOutSelection,
  type KeepOutSpec,
  type KeyBody,
  type Vec3,
} from '../boardWellPose/boardWellPose.bodies';
import {
  CLEARANCE_SAFETY_BUFFER_MM,
  PART_KEY_CLEARANCE_MM,
  CautionFigure,
  KeyBoxClearance,
  KeycapCollisionResult,
  ClearanceCollisionType,
  ValidationEngineOptions,
} from './types';
import { generateClearanceRecommendation } from './segmentDistanceAndRecommendation';
import { clearanceReadsShort, readClearanceMm } from './clearanceReading';
import {
  fileFootprintOf, footprintGapMm, footprintOf, footprintsWithin, heldPlanGapMm, seatedPairPlan, type PlanPoint,
  type SeatedKey,
} from '../boardWellPose/boardWellPose.footprint';
import { keyPlaceholderPlan, type PlaceholderPlan } from '../shell/shellKeepOut/shellKeepOut.box';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import { isUserAddedSwitch } from '../fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { keepOutSelectionOfKey } from '../boardWellPose/boardWellPose.keySelection';

interface PlacedKey {
  node: KeyNode;
  spec: Readonly<KeepOutSpec>;
  box: KeyBody;
  bounds: { min: Vec3; max: Vec3 };
  /** Its socket's placeholder plan, and its footprint in the hand's frame. */
  plan: PlaceholderPlan;
  footprint: PlanPoint[];
}

function placeKey(node: KeyNode, capDatumLiftMm: number, spec: Readonly<KeepOutSpec>, plan: PlaceholderPlan): PlacedKey {
  const box = buildKeepOutBox(node.position as Vec3, node.rotation[0], node.rotation[1], {
    liftMm: capDatumLiftMm,
    rotZRad: node.rotation[2],
    unitWidth: node.unitWidth,
    unitHeight: node.unitHeight,
    spec,
  });
  const footprint = footprintOf(node.position as Vec3, node.rotation[0], node.rotation[1], node.rotation[2], plan, node.handTent);
  return { node, spec, box, bounds: bodiesAabb([box]), plan, footprint };
}

/** A placed key as the seated-pair rule reads it. */
const seatedKeyOf = (k: PlacedKey): SeatedKey => ({
  seat: k.node.position as Vec3, rotXRad: k.node.rotation[0], rotYRad: k.node.rotation[1], rotZRad: k.node.rotation[2],
  plan: k.plan,
});

/** Two keys of the one rigid thumb cluster (see the header). */
const inRigidCluster = (a: KeyNode, b: KeyNode): boolean => Boolean(a.isThumb && b.isThumb && !a.userAdded && !b.userAdded);
/** A pair of two stock keys of a stored pose (a Prebuilt board): the file placed both in full, so the plan holds them as posed. */
const inStoredPose = (a: KeyNode, b: KeyNode): boolean => Boolean(a.storedPose && b.storedPose && a.stock && b.stock);

/** `spec` with a key's own room round it (`ValidationEngineOptions.keyClearance`): the body under the switch and every
 * cap slab `sides` wider on each side, the bottom `below` lower and the top `over` higher; the pitch stays the standard's. */
function withKeyClearance(spec: Readonly<KeepOutSpec>, room: KeyBoxClearance): KeepOutSpec {
  const across = 2 * room.sides;
  return {
    ...spec,
    capWidthMm: spec.capWidthMm + across, capLengthMm: spec.capLengthMm + across, capTopWidthMm: spec.capTopWidthMm + across,
    hardwareWidthXMm: spec.hardwareWidthXMm + across, hardwareLengthYMm: spec.hardwareLengthYMm + across,
    bottomZMm: spec.bottomZMm - room.below, topZMm: spec.topZMm + room.over,
  };
}

/** Two keys stand one pitch apart at the pitch less this, mm: an added key's seat is kept to three decimals. */
const ONE_PITCH_TOLERANCE_MM = 5e-3;

const ownPitchCache = new WeakMap<ReadonlyArray<LykillSwitch>, number>();

/** The least distance between the centres of two of the board's own keys on one body in its file (the keys the user
 * added left out), mm; Infinity with fewer than two. Cached per switch array. */
function ownTightestPitchMm(switches: ReadonlyArray<LykillSwitch>): number {
  const cached = ownPitchCache.get(switches);
  if (cached !== undefined) return cached;
  const own = switches.filter((sw) => !isUserAddedSwitch(sw));
  let least = Infinity;
  for (let i = 0; i < own.length; i++) {
    for (let j = i + 1; j < own.length; j++) {
      if (own[i].side === own[j].side) least = Math.min(least, Math.hypot(own[i].x - own[j].x, own[i].y - own[j].y));
    }
  }
  ownPitchCache.set(switches, least);
  return least;
}

/** One pitch for the pair: the smaller axis of the switch standard's pitch (the larger standard of the two),
 * or the board's own tightest pair where its file sets its keys closer. */
function onePitchMm(a: PlacedKey, b: PlacedKey, fileSwitches: ReadonlyArray<LykillSwitch> | undefined): number {
  const standard = Math.min(Math.max(a.spec.pitchXMm, b.spec.pitchXMm), Math.max(a.spec.pitchYMm, b.spec.pitchYMm));
  return fileSwitches ? Math.min(standard, ownTightestPitchMm(fileSwitches)) : standard;
}

/** The gap one pitch of the switch standard leaves between the pair's placeholders, never more than the web minimum. */
function pitchPlanGapMm(a: PlacedKey, b: PlacedKey): number {
  return heldPlanGapMm(Math.max(0, Math.min(
    Math.max(a.spec.pitchXMm, b.spec.pitchXMm) - (a.plan.halfXMm + b.plan.halfXMm),
    Math.max(a.spec.pitchYMm, b.spec.pitchYMm) - (a.plan.halfYMm + b.plan.halfYMm),
  )));
}

/** Per switch array (the board as shown): its switches by id, and each stock pair's file gaps (the boxes', and the
 * placeholders' in plan) by selection and ids. */
const fileGapCache = new WeakMap<ReadonlyArray<LykillSwitch>, { byId: Map<string, LykillSwitch>; gaps: Map<string, number> }>();

function fileEntry(switches: ReadonlyArray<LykillSwitch>): { byId: Map<string, LykillSwitch>; gaps: Map<string, number> } {
  let entry = fileGapCache.get(switches);
  if (!entry) {
    entry = { byId: new Map(switches.map((sw) => [sw.id, sw])), gaps: new Map() };
    fileGapCache.set(switches, entry);
  }
  return entry;
}

/** The plan gap of a stock pair's placeholders in the board file, mm (the footprints at the file's flat
 * seats). Null when either key is not in the file. */
function filePlanGapMm(switches: ReadonlyArray<LykillSwitch>, a: PlacedKey, b: PlacedKey, selectionKey: string): number | null {
  const entry = fileEntry(switches);
  const key = `plan|${selectionKey}|${a.plan.halfXMm}x${a.plan.halfYMm}|${b.plan.halfXMm}x${b.plan.halfYMm}|${a.node.keyId}|${b.node.keyId}`;
  const cached = entry.gaps.get(key);
  if (cached !== undefined) return cached;
  const swA = entry.byId.get(a.node.keyId);
  const swB = entry.byId.get(b.node.keyId);
  if (!swA || !swB) return null;
  const seat = (sw: LykillSwitch): { x: number; y: number; rotZRad: number } => ({ x: sw.x, y: sw.y, rotZRad: (sw.rotationDeg * Math.PI) / 180 });
  const gap = footprintGapMm(fileFootprintOf(seat(swA), a.plan), fileFootprintOf(seat(swB), b.plan));
  entry.gaps.set(key, gap);
  return gap;
}

/**
 * The gap of a stock pair in the board file, mm: the pair's two keep-out boxes at the file's flat seats (x, y and
 * rotation; z 0, no tilt). Null when either key is not in the file. Cached per switch array and selection, as the
 * solver runs per frame; a stock key's box is the file's (its part, socket and cap size), so the ids fix it.
 */
function fileGapMm(
  switches: ReadonlyArray<LykillSwitch>, a: PlacedKey, b: PlacedKey, capDatumLiftMm: number, selectionKey: string,
): number | null {
  const entry = fileEntry(switches);
  const key = `${selectionKey}|${capDatumLiftMm}|${a.node.keyId}|${b.node.keyId}`;
  const cached = entry.gaps.get(key);
  if (cached !== undefined) return cached;
  const swA = entry.byId.get(a.node.keyId);
  const swB = entry.byId.get(b.node.keyId);
  if (!swA || !swB) return null;
  const seatBox = (sw: LykillSwitch, k: PlacedKey): KeyBody => buildKeepOutBox([sw.x, sw.y, 0], 0, 0, {
    liftMm: capDatumLiftMm,
    rotZRad: (sw.rotationDeg * Math.PI) / 180,
    unitWidth: k.node.unitWidth,
    unitHeight: k.node.unitHeight,
    spec: k.spec,
  });
  const gap = keepOutSeparationMm(seatBox(swA, a), seatBox(swB, b));
  entry.gaps.set(key, gap);
  return gap;
}

export interface PairwiseBodyCollisionReport {
  collisions: KeycapCollisionResult[];
  evaluatedPairsCount: number;
  /**
   * Every evaluated pair's separation, mm, failing or not (`scripts/plateCheck` prints them); empty unless
   * `ValidationEngineOptions.collectPairs` is set. `heldToMm`: a stock pair whose file gap is under the buffer, held to
   * that gap. `planMm`: the placeholders' gap in plan, and `planRequiredMm`, what it is held to (null: a pair of the
   * rigid cluster, or of a stored pose's stock keys, held as posed).
   */
  pairs: {
    keyIdA: string; keyIdB: string; clearanceMm: number; heldToMm?: number; planMm: number; planRequiredMm: number | null;
  }[];
}

/**
 * Every pair of keys on one half (finger-finger, thumb-finger, thumb-thumb), keep-out box against keep-out box and
 * placeholder against placeholder in plan. Trackballs are skipped.
 */
export function evaluatePairwiseBodyCollisions(
  nodes: ReadonlyArray<KeyNode>,
  side: 'left' | 'right',
  capDatumLiftMm: number,
  options: ValidationEngineOptions,
): PairwiseBodyCollisionReport {
  const bufferMm = CLEARANCE_SAFETY_BUFFER_MM;
  // The one resolution point for the board's selection on this path, from the live options.
  const selection: KeepOutSelection = {
    switchType: options.switchType,
    keycapProfile: options.keycapProfile,
    // The lift is the switch spec's PCB offset exactly when the board is a standard-PCB build
    // (`ValidationEngineOptions.capDatumLiftMm`), so a positive lift is that build and puts the pin tips lowest.
    useStandardPcb: capDatumLiftMm > 0,
  };
  const boardSpec = resolveKeepOutSpec(selection);
  // Each key's box is its own switch, socket and cap (`keepOutSelectionOfKey`); a key naming no switch of its own
  // takes the board's spec.
  const specOf = (n: KeyNode): Readonly<KeepOutSpec> => {
    const own = keepOutSelectionOfKey(n, selection);
    const spec = own === selection ? boardSpec : resolveKeepOutSpec(own);
    const room = options.keyClearance?.[n.keyId];
    return room === undefined ? spec : withKeyClearance(spec, room);
  };
  // Each key's socket's placeholder (its own part over the board's switch and socket).
  const placed = nodes.filter((n) => !n.isTrackball)
    .map((n) => placeKey(n, capDatumLiftMm, specOf(n), keyPlaceholderPlan(n, options.switchType, options.socketVariant)));
  const collisions: KeycapCollisionResult[] = [];
  const pairs: PairwiseBodyCollisionReport['pairs'] = [];
  let evaluatedPairsCount = 0;
  const fileSwitches = options.fileSwitches;
  // A craft's labels (`CraftWords.labelOf`) carry their own article and stand bare ("The keep-out boxes of the MX switch
  // on the top panel and ..."); a keyboard's names are quoted ("'a' and 'b' keep-out boxes").
  const words = options.craftWords;
  const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
  const pairSubject = (things: string, a: string, b: string): string => (words ? `The ${things} of ${a} and ${b}` : `'${a}' and '${b}' ${things}`);
  const ownSubject = (thing: string, a: string): string => (words ? `The ${thing} of ${a}` : `'${a}' ${thing}`);
  const selectionKey = `${options.switchType}|${options.keycapProfile}`;

  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i];
      const b = placed[j];
      const near3d = aabbsWithin(a.bounds, b.bounds, bufferMm);
      // Two keys in two plates (`ValidationEngineOptions.keyPlate`) have no web between them to read in plan.
      const onePlate = options.keyPlate === undefined || options.keyPlate[a.node.keyId] === options.keyPlate[b.node.keyId];
      const nearPlan = onePlate && footprintsWithin(a.footprint, b.footprint, SOCKET_WEB_MIN_MM);
      if (!near3d && !nearPlan) continue;
      evaluatedPairsCount++;
      const separationMm = keepOutSeparationMm(a.box, b.box);
      const stockPair = Boolean(fileSwitches && a.node.stock && b.node.stock);
      // Two stock keys are held to the smaller of the buffer and their gap in the file.
      const fileGap = stockPair ? fileGapMm(fileSwitches!, a, b, capDatumLiftMm, selectionKey) : null;
      const held = fileGap !== null && fileGap < bufferMm;
      const thresholdMm = held ? fileGap : bufferMm;
      // The placeholders in plan; a stock pair held to its plan gap in the file, a rigid-cluster pair as posed. An added
      // key and a key in its plane at its turn are read in their own plane and held to the pitch's gap.
      const seated = a.node.userAdded || b.node.userAdded ? seatedPairPlan(seatedKeyOf(a), seatedKeyOf(b)) : null;
      const planMm = seated ?? footprintGapMm(a.footprint, b.footprint);
      const filePlanGap = stockPair ? filePlanGapMm(fileSwitches!, a, b, selectionKey) : null;
      // A pair one pitch apart or further is never flagged in plan; a closer one is held to the gap one pitch leaves
      // (a stock pair to its file gap where that is less).
      const centresMm = Math.hypot(
        b.node.position[0] - a.node.position[0], b.node.position[1] - a.node.position[1], b.node.position[2] - a.node.position[2],
      );
      const aPitchApart = centresMm >= onePitchMm(a, b, fileSwitches) - ONE_PITCH_TOLERANCE_MM;
      const pitchGap = pitchPlanGapMm(a, b);
      const planRequiredMm = !onePlate || inRigidCluster(a.node, b.node) || inStoredPose(a.node, b.node) || aPitchApart
        ? null
        : filePlanGap !== null ? Math.min(pitchGap, filePlanGap) : pitchGap;
      const planHeld = planRequiredMm !== null && planRequiredMm < SOCKET_WEB_MIN_MM;
      if (options.collectPairs) {
        pairs.push({
          keyIdA: a.node.keyId, keyIdB: b.node.keyId, clearanceMm: separationMm, ...(held ? { heldToMm: fileGap } : {}),
          planMm, planRequiredMm,
        });
      }
      const fails3d = clearanceReadsShort(separationMm, thresholdMm);
      const failsPlan = planRequiredMm !== null && clearanceReadsShort(planMm, planRequiredMm);
      if (!fails3d && !failsPlan) continue;

      const labelA = words ? words.labelOf(a.node.keyId) : a.node.label || a.node.keyId;
      const labelB = words ? words.labelOf(b.node.keyId) : b.node.label || b.node.keyId;
      // An add is never refused for what it leaves to fix; the line states the adjustment: which key (the one the
      // user added), what is short, and by how much.
      const addedNode = b.node.userAdded ? b.node : a.node.userAdded ? a.node : null;
      // The move the line asks for: a keyboard names the added key and its id; a craft names it by its label.
      const moveWords = (node: KeyNode, shortMm: number): string => (words
        ? `Move ${node === a.node ? labelA : labelB} ${shortMm.toFixed(2)} mm away from ${node === a.node ? labelB : labelA}`
        : `Move the added key '${node.label || node.keyId}' (${node.keyId}) ${shortMm.toFixed(2)} mm away from '${node === a.node ? labelB : labelA}'`);
      const lineOf = (
        text: string, shortMm: number, penetrationDepthMm: number, why: string, figure: CautionFigure | undefined,
        collisionType: ClearanceCollisionType,
      ): KeycapCollisionResult => ({
        keyIdA: a.node.keyId,
        keyIdB: b.node.keyId,
        labelA,
        labelB,
        side,
        ...(words ? { placeName: words.place } : {}),
        colA: a.node.col,
        rowA: a.node.row,
        colB: b.node.col,
        rowB: b.node.row,
        clearanceMm: separationMm,
        penetrationDepthMm,
        clearanceDeficitMm: Math.max(0, shortMm),
        collisionType,
        message: text,
        recommendation: addedNode === null
          ? generateClearanceRecommendation(a.node, b.node, penetrationDepthMm > 0 ? penetrationDepthMm : Math.max(0, shortMm), options)
          : `${moveWords(addedNode, shortMm)}: ${why}.`,
        ...(addedNode ? { addedKeyId: addedNode.keyId, addedKeyMoveMm: shortMm } : {}),
        ...(figure ? { figure } : {}),
      });

      if (fails3d) {
        // Two boxes that intersect as the check reads them (past a reading's half) are a collision, red and blocking the
        // export; short of the buffer without that, a caution holding its separation as its figure.
        const intersects = clearanceReadsShort(separationMm, 0);
        const penetrationDepthMm = intersects ? -separationMm : 0;
        const boxWords = intersects
          ? `${pairSubject('keep-out boxes', labelA, labelB)} intersect by ${penetrationDepthMm.toFixed(2)}mm.`
          : `${pairSubject('keep-out boxes', labelA, labelB)} clear by only `
            + `${readClearanceMm(separationMm).toFixed(1)}mm (${thresholdMm.toFixed(2)}mm required${held ? ', the gap in the board file' : ''}).`;
        collisions.push(lineOf(
          boxWords, thresholdMm - separationMm, penetrationDepthMm, intersects ? 'their keep-out boxes overlap' : 'their keep-out boxes are too close',
          intersects ? undefined : { mm: separationMm, worseWhen: 'less' }, intersects ? 'rest_intersection' : 'clearance_deficit',
        ));
      }
      if (failsPlan && planRequiredMm !== null) {
        const planWords = `${pairSubject('socket placeholders', labelA, labelB)} ${planMm < 0 ? `overlap by ${(-planMm).toFixed(2)}mm` : `sit only ${planMm.toFixed(2)}mm apart`} `
          + `${seated !== null ? 'in their own plane' : 'in plan'} (${planRequiredMm.toFixed(2)}mm required${planHeld ? (filePlanGap !== null && filePlanGap < pitchGap ? ', the gap in the board file' : ', the gap one pitch leaves') : ''}).`;
        collisions.push(lineOf(
          planWords, planRequiredMm - planMm, 0, 'the plate between their sockets is too thin', { mm: planMm, worseWhen: 'less', quantity: 'plan_web' }, 'clearance_deficit',
        ));
      }
    }
  }

  // Each part on a wall (the MCU, the TRRS) on its mount is a body the keys keep clear of: a key's keep-out box within
  // `PART_KEY_CLEARANCE_MM` of it (the part's room leaves it flush, so a strike) is a collision (the part named as the
  // other body). A body that occupies room and is not built (`KeyBodyObb.caution`, a standing part's keep-out) struck is
  // a caution (`clearance_deficit`), never a collision.
  for (const part of options.partBodies?.[side] ?? []) {
    for (const a of placed) {
      const separationMm = keepOutSeparationMm(a.box, part);
      if (!clearanceReadsShort(separationMm, PART_KEY_CLEARANCE_MM)) continue;
      const penetrationDepthMm = -separationMm;
      const labelA = words ? words.labelOf(a.node.keyId) : a.node.label || a.node.keyId;
      const labelB = words ? words.labelOf(part.name) : part.name;
      // The part and the key as the lines name them: a craft's labels carry their article and say where the part stands.
      const partRef = words ? labelB : `the ${part.name}`;
      const keyRef = words ? labelA : 'the key';
      const caution = part.caution === true;
      collisions.push({
        keyIdA: a.node.keyId, keyIdB: part.name, labelA, labelB, side,
        ...(words ? { placeName: words.place } : {}),
        colA: a.node.col, rowA: a.node.row,
        clearanceMm: separationMm, penetrationDepthMm, clearanceDeficitMm: caution ? penetrationDepthMm : 0,
        collisionType: caution ? 'clearance_deficit' : 'rest_intersection',
        message: caution
          ? `${ownSubject('keep-out box', labelA)} meets the room ${partRef} occupies by ${penetrationDepthMm.toFixed(2)}mm (its body and its keep-out over it).`
          : `${ownSubject('keep-out box', labelA)} strikes ${partRef}${words ? '' : ' on its mount'} by ${penetrationDepthMm.toFixed(2)}mm.`,
        recommendation: caution
          ? `Move ${partRef} (its gizmo) out from under ${keyRef}, or shrink its keep-out (Part Fit); it is not built, so nothing stops the export.`
          : `Move ${partRef} (its gizmo) away from ${keyRef}, ${words ? `${words.strikeElse}.` : 'or raise the board so the case makes room for it.'}`,
        ...(caution ? { figure: { mm: separationMm, worseWhen: 'less' as const } } : {}),
      });
    }
  }

  // Two parts of the board on one half that strike each other (two of a kind placed or dragged onto one spot): both are
  // drawn, and the pair is a collision; a caution where either occupies room and is not built (`KeyBodyObb.caution`). A
  // part's own bodies (a socket and the body it holds) are one part.
  const partBodies = options.partBodies?.[side] ?? [];
  const partOf = (name: string): string => name.replace(/ body$/, '');
  for (let i = 0; i < partBodies.length; i++) {
    for (let j = i + 1; j < partBodies.length; j++) {
      const a = partBodies[i], b = partBodies[j];
      if (partOf(a.name) === partOf(b.name)) continue;
      const separationMm = keepOutSeparationMm(a, b);
      if (!clearanceReadsShort(separationMm, 0)) continue;
      const caution = a.caution || b.caution;
      const labelA = words ? words.labelOf(a.name) : a.name;
      const labelB = words ? words.labelOf(b.name) : b.name;
      collisions.push({
        keyIdA: a.name, keyIdB: b.name, labelA, labelB, side,
        ...(words ? { placeName: words.place } : {}),
        clearanceMm: separationMm, penetrationDepthMm: -separationMm, clearanceDeficitMm: -separationMm,
        collisionType: caution ? 'clearance_deficit' : 'rest_intersection',
        message: `${words ? capital(labelA) : `The ${a.name}`} strikes ${words ? labelB : `the ${b.name}`} by ${(-separationMm).toFixed(2)}mm.`,
        recommendation: `Move one of them (its gizmo) clear of the other.`,
        ...(caution ? { figure: { mm: separationMm, worseWhen: 'less' as const } } : {}),
      });
    }
  }

  // Deepest first, so the banner's headline is the worst offender.
  collisions.sort((x, y) => (y.penetrationDepthMm - x.penetrationDepthMm)
    || (x.clearanceMm - y.clearanceMm));
  return { collisions, evaluatedPairsCount, pairs };
}
