/**
 * craftBox.clearance.ts -- the craft's collision check: the keyboard's pair solver (`validateKeyboardClearance`,
 * `validation/pairwiseBodySolver.ts`) fed the craft at this one seam. Every panel's parts are placed in the box's frame
 * (`assembledFrameOf`; a Panel's in its own plane) as one side, so a part on one panel is checked against a part on
 * another as two parts on one panel are:
 * - a switch is a key (`craftKeyNodeOf`), its keep-out box the key's (`buildKeepOutBox`: its switch body under the panel
 *   and its cap swept to full press), with its own room round it (`SmidSwitchPart.fit`, the Part fit card) over none
 *   declared (`CRAFT_SWITCH_CLEARANCE`); two switches on one panel have their sockets' web read in that panel's plane
 *   (`PANEL_TENTS`), two on two panels by their boxes alone (`ValidationEngineOptions.keyPlate`);
 * - every other part set in its panel is a part body (`partKeepOutBody`): its box as a keyboard's part has it
 *   (`parentBoxOf`, its declared clearance with its own fit over it), at its seated pose.
 * The solver's lines are the collisions bar's (`CraftCanvas.tsx`), and the parts they name are lit as colliding
 * (`craftPanel.scene.tsx`). A part whose box cannot be made is named in the bar with why, and nothing is checked against
 * it. The check reads only the parts as placed, so it runs whether or not a panel built.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { isSmidSwitch, SMID_SWITCH_KIND, type LykillSmid, type SmidBoxFace } from '@/types/lykillSmid';
import { isSwitchFamily } from '../keyModels/keyModels.keyPart';
import { STANDARD_LABEL } from '../PartPickerModal/partPicker.parts';
import { wallPickerPartOf } from '../PartPickerModal/partPicker.wallParts';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';
import type { HandTent } from '@/types/keyboardTypes.handTent';
import type { LykillBoxClearance } from '@/types/lykillBoard.partSeat';
import type { CraftFailure } from '@/stores/craftStore';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { getDefaultSocketVariant } from '@/data/socketVariants';
import type { KeyBodyObb } from '../boardWellPose/boardWellPose.bodies';
import { parentBoxOf, partKeepOutBody } from '../mountToWall/mountToWall.box';
import { fitClearanceOf } from '../mountToWall/mountToWall.fit';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { validateKeyboardClearance } from '../validation';
import type { ClearanceValidationReport, KeyBoxClearance } from '../validation/types';
import { assembledFrameOf } from './craftBox.frames';
import { CRAFT_SWITCH_CLEARANCE, craftKeyNodeOf, type CraftPartPlacement } from './craftPanel.parts';

/** The one side every part of a craft is checked on: a craft has no hands. */
const CRAFT_SIDE = 'left';

/** The rigid placement of the check's frame: a craft is checked where it stands. */
const IN_PLACE: HalfTransform = { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] };

/** The standard the check's board-wide fields name where the craft holds no switch; every switch names its own. */
const NO_SWITCH: SwitchType = 'MX';

/** The craft's check: the solver's report, and the line of each part it could not box. */
export interface CraftClearance {
  report: ClearanceValidationReport;
  lines: CraftFailure[];
}

/** The frame panel `face` of `craft` stands at in the box (a Panel's own plane). */
const boxFrameOf = (craft: LykillSmid, face: SmidBoxFace): THREE.Matrix4 =>
  (craft.kind === 'box' ? assembledFrameOf(craft, face) : new THREE.Matrix4());

/** The turn that lays an assembled panel of `face` level, as a hand's tent is taken out of its keys' plan
 * (`footprintOf`): its switches' sockets are read in plan in their own panel's plane. The top lies level. */
const PANEL_TENTS: Readonly<Record<SmidBoxFace, HandTent | null>> = {
  top: null,
  front: { aboutXRad: Math.PI / 2, aboutYRad: 0, pivot: [0, 0, 0] },
  back: { aboutXRad: -Math.PI / 2, aboutYRad: 0, pivot: [0, 0, 0] },
  left: { aboutXRad: 0, aboutYRad: -Math.PI / 2, pivot: [0, 0, 0] },
  right: { aboutXRad: 0, aboutYRad: Math.PI / 2, pivot: [0, 0, 0] },
};

/**
 * Key node `node` (its panel's plane) of panel `face` carried by `frame` into the box: its seat, its turn as the key's
 * Euler order reads it (`keyAxes`, 'XYZ'), and its panel's tent (`PANEL_TENTS`). Every switch is a key the user set
 * (`KeyNode.userAdded`): a short pair's line says which to move and by how much, and two at one turn on a panel are read
 * in its plane.
 */
function inBox(node: KeyNode, face: SmidBoxFace, frame: THREE.Matrix4): KeyNode {
  const at = new THREE.Vector3(...node.position).applyMatrix4(frame);
  const own = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(node.rotation[0], node.rotation[1], node.rotation[2], 'XYZ'));
  const turn = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().extractRotation(frame).multiply(own), 'XYZ');
  const tent = PANEL_TENTS[face];
  return {
    ...node, position: [at.x, at.y, at.z], rotation: [turn.x, turn.y, turn.z], userAdded: true,
    ...(tent === null ? {} : { handTent: tent }),
  };
}

/** `room` where it widens the box at all, else null. */
const widening = (room: LykillBoxClearance): KeyBoxClearance | null =>
  (room.sides === 0 && room.below === 0 && room.over === 0 ? null : { sides: room.sides, below: room.below, over: room.over });

/** What a part is called in the craft's lines: the name the picker's card shows (a switch's standard, as the picker lists
 * it, with "switch"; any other part's catalog label) and, in a box, its panel; it carries its own article, as the solver's
 * lines read it (`CraftWords.labelOf`). A part the catalog has no entry for is named by its id, the only name it has. */
export function craftPartLabelOf(craft: LykillSmid, face: SmidBoxFace, part: { kind: string; type: string }): string {
  const name = part.kind === SMID_SWITCH_KIND
    ? `${isSwitchFamily(part.type) ? STANDARD_LABEL[part.type] : part.type} switch`
    : wallPickerPartOf(`${part.kind}:${part.type}`)?.name ?? part.type;
  return `the ${name}${craft.kind === 'box' ? ` on the ${face} panel` : ''}`;
}

/** The check of `craft`'s parts as placed on each of its panels (`faces`, see the header). */
export function craftClearanceOf(
  craft: LykillSmid, faces: readonly { face: SmidBoxFace; placed: readonly CraftPartPlacement[] }[],
): CraftClearance {
  const nodes: KeyNode[] = [];
  const bodies: KeyBodyObb[] = [];
  const keyClearance: Record<string, KeyBoxClearance> = {};
  const keyPlate: Record<string, string> = {};
  const lines: CraftFailure[] = [];
  const labels = new Map<string, string>();
  for (const { face, placed } of faces) {
    const frame = boxFrameOf(craft, face);
    for (const { part, place, option, key, socketOption, pose } of placed) {
      labels.set(part.id, craftPartLabelOf(craft, face, part));
      if (key !== null && isSmidSwitch(part)) {
        nodes.push(inBox(craftKeyNodeOf(part, place), face, frame));
        keyPlate[part.id] = face;
        const room = widening(fitClearanceOf(CRAFT_SWITCH_CLEARANCE, part.fit));
        if (room !== null) keyClearance[part.id] = room;
        continue;
      }
      // A part with no band is no socket and has no seated pose: its own line already says it is not checked.
      if (option === null || socketOption === null) continue;
      const box = parentBoxOf(option, part.fit);
      if ('missing' in box) {
        lines.push({
          partId: part.id,
          message: `Part ${part.id} (${part.kind}:${part.type}) has no keep-out box (${box.missing}), so nothing is checked against it.`,
        });
        continue;
      }
      bodies.push(partKeepOutBody(part.id, frame.clone().multiply(pose), box.box));
    }
  }
  // Two parts of one kind on one panel read alike: each then carries its id to tell them apart.
  const labelCounts = new Map<string, number>();
  for (const label of labels.values()) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  for (const [id, label] of labels) if ((labelCounts.get(label) ?? 0) > 1) labels.set(id, `${label} (${id})`);
  const first = nodes[0];
  const switchType = (first?.part as SwitchType | undefined) ?? NO_SWITCH;
  const report = validateKeyboardClearance(nodes, [], IN_PLACE, IN_PLACE, {
    switchType,
    keycapProfile: first?.keycapProfile ?? defaultKeycapProfileOf(switchType),
    socketVariant: first?.socket ?? getDefaultSocketVariant(switchType),
    columnSpacing: 0,
    rowSpacing: 0,
    // A switch stands in its socket as a hand-wired key does, and a panel has no plate webbing to verify.
    capDatumLiftMm: 0,
    isFlatBoard: true,
    partBodies: { [CRAFT_SIDE]: bodies },
    keyClearance,
    keyPlate,
    // The lines read as the craft's: its name for the card's place, each part by its label, a strike mended by moving the
    // switch or the part (a craft has no board to raise and no case that grows).
    craftWords: {
      place: craft.name,
      labelOf: (id) => labels.get(id) ?? id,
      strikeElse: 'or move the switch clear of it',
    },
  });
  return { report, lines };
}

/** The parts the check names: each of the solver's lines' two, and each part it could not box. */
export function craftClearanceIdsOf(clearance: CraftClearance): ReadonlySet<string> {
  return new Set([
    ...clearance.report.collidingKeyIds, ...clearance.report.deficitKeyIds,
    ...clearance.lines.flatMap((l) => (l.partId === undefined ? [] : [l.partId])),
  ]);
}
