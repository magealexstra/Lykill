/**
 * The viewport's hotkeys: the step keys, the scope and tool keys, Delete, Escape and the first add, as the one
 * bindings table names them (`hotkeyBindings.ts`). Every key is matched through the table (`matchHotkey`), chord and
 * all; undo and redo are the header's listener's, the same match.
 *
 * - WHILE A CRAFT IS OPEN the same handler acts on the craft's selection set (`hasHotkeySelection`): the step and turn
 *   keys press the Nudge card's steppers (`CRAFT_NUDGE`: Panel or Part frame, the card's step and turn, Solo or Group),
 *   Delete takes the set off its panel, `+` adds at the first plus, Escape lets the set go.
 * - THE STEP KEYS (`useHotkeyTable`: the cluster the keymap's layout prints, or the override map's keys) step the
 *   selection along the nudge card's frame (`nudgeFrame`) by the card's step: plus and minus Y, minus and plus X,
 *   plus and minus Z, and turn it by the card's turn step: about the frame's Z (yaw), X (pitch) and Y (roll), the same
 *   turn from the same key as the card's six actuators (`STEP_AXES`). The camera's heading plays no part.
 *   The member set is the store's one selection (keys and parts); a Group act the set cannot take as one piece
 *   (`groupRefusalOf`) does nothing, the reason in the toast. So does a Z step, a pitch and a roll on the Flat level
 *   while the set holds a finger key (`flatLevelReasonNow`): the level holds no height and no tilt. A selected
 *   fingertip dot (`activeTipDotOf`) steps along its hand's own axes, as its gizmo's handles run, one undo step a
 *   step; the turn keys do nothing on it, and the toast says so.
 * - Shift steps 5 times as far, Ctrl a fifth (`stepMultiplierOf`), the modifiers a step's chord does not hold.
 * - The scope and tool keys run without Shift (`plain`); Delete removes the selection by the scope
 *   (`removeSelectedKey`: a row or column scope's key takes its whole row or column), Escape drops an armed Match, else
 *   clears the selection.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { StepKeyAct } from '@/types/keyboardTypes';
import { selectionMembersOf } from '@/stores/keyboardStore/selectionActions';
import { performFirstSelectionAdd } from './AdjacencyOverlay.firstAdd';
import {
  groupRefusalOf, shownSelectionGroupPoses, shownSelectionKeyFrames, tipOffsetMovedBy, writeTipOffset,
} from './SelectionGizmo';
import { activeTipDotOf } from '@/types/keyboardTypes.tipDots';
import { tipOffsetOf } from './boardWellPose';
import { hasHotkeySelection, matchHotkey, stepMultiplierOf, useHotkeyTable, type HotkeyTable, type KeyEventLike } from './hotkeyBindings';
import { showToast } from '@/components/common/Toast';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { CRAFT_NUDGE, craftCornerReasonOf } from '@/components/studio/edit/EditKeyTab.group';
import { craftGroupOf, type CraftGroupMember } from '@/components/studio/craft/craftPlacing';
import { deleteCraftGroup } from './CraftCanvas/craftPanel.taps';
import { performFirstCraftAdd } from './CraftCanvas/craftPanel.adds';
import { flatLevelReasonNow } from '@/components/studio/edit/EditNudgeSection.flatLevel';

/** Each step act's move along the frame's axes, in steps (a turn's about the axis, as the DOF card's actuators turn). */
const STEP_AXES: Readonly<Record<StepKeyAct, [number, number, number]>> = {
  stepPlusY: [0, 1, 0],
  stepMinusY: [0, -1, 0],
  stepMinusX: [-1, 0, 0],
  stepPlusX: [1, 0, 0],
  stepPlusZ: [0, 0, 1],
  stepMinusZ: [0, 0, -1],
  // Yaw + is clockwise seen from above (a turn about -Z), Yaw - counterclockwise.
  yawMinus: [0, 0, 1],
  yawPlus: [0, 0, -1],
  // Pitch is about X and roll about Y, + the turn about the positive axis.
  pitchMinus: [-1, 0, 0],
  pitchPlus: [1, 0, 0],
  rollMinus: [0, -1, 0],
  rollPlus: [0, 1, 0],
};

const TURN_ACTS: ReadonlySet<StepKeyAct> = new Set(['yawMinus', 'yawPlus', 'pitchMinus', 'pitchPlus', 'rollMinus', 'rollPlus']);

/** The Z step and the turns about X and Y, which the Flat level's finger keys take none of. */
const FLAT_REFUSED_ACTS: ReadonlySet<StepKeyAct> = new Set(['stepPlusZ', 'stepMinusZ', 'pitchMinus', 'pitchPlus', 'rollMinus', 'rollPlus']);

/** The parts of a key event the handler reads. */
type ViewportKeyEvent = KeyEventLike & Pick<KeyboardEvent, 'target' | 'preventDefault'>;

/** Why a craft part takes no lift: it stands in its panel's plane, at x, y and yaw alone. */
const CRAFT_PLANE_STEP_REASON = 'A part on a panel takes no lift: it moves in the panel\'s plane, along X and Y.';

/** Why a craft part takes no pitch or roll: it turns in its panel's plane, by yaw alone. */
const CRAFT_PLANE_TURN_REASON = 'A part on a panel takes no pitch or roll: it turns in the panel\'s plane, by yaw.';

/** A step key while a craft is open: the press of the card's stepper (`CRAFT_NUDGE`), by the card's step and turn, in the
 * frame and pivot the card holds. A Z step, a pitch and a roll are refused with a toast saying why (a part stands in its
 * panel); a part in a corner takes Y alone, refused with the card's reason. */
function runCraftStep(event: ViewportKeyEvent, act: StepKeyAct, multiplier: number): void {
  const { stepTickTranslation, stepTickRotation } = useKeyboardStore.getState();
  const axis = STEP_AXES[act];
  event.preventDefault();
  if (TURN_ACTS.has(act)) {
    if (axis[2] === 0) return showToast('failed', CRAFT_PLANE_TURN_REASON);
    const reason = craftCornerReasonOf(craftAnchorNow());
    if (reason !== null) return showToast('failed', reason);
    const turn = ((stepTickRotation * multiplier) * Math.PI) / 180;
    CRAFT_NUDGE.rotate([axis[0] * turn, axis[1] * turn, axis[2] * turn]);
    return;
  }
  if (axis[2] !== 0) return showToast('failed', CRAFT_PLANE_STEP_REASON);
  const reason = axis[0] !== 0 ? craftCornerReasonOf(craftAnchorNow()) : null;
  if (reason !== null) return showToast('failed', reason);
  const step = stepTickTranslation * multiplier;
  CRAFT_NUDGE.translate([axis[0] * step, axis[1] * step, axis[2] * step]);
}

/** The craft's anchor part where it stands now, null with none selected. */
function craftAnchorNow(): CraftGroupMember | null {
  const { open, ...rest } = useCraftStore.getState();
  return open?.file ? craftGroupOf(open.file, craftGroupIdsOf({ open, ...rest }))[0] ?? null : null;
}

/** A step key: the selection (or a fingertip dot) moved or turned along the nudge frame's axes. */
function runStep(event: ViewportKeyEvent, act: StepKeyAct, multiplier: number): void {
  if (useCraftStore.getState().open !== null) return runCraftStep(event, act, multiplier);
  const store = useKeyboardStore.getState();
  const axis = STEP_AXES[act];
  const isTurn = TURN_ACTS.has(act);
  // A fingertip dot steps along its hand's own axes, as its gizmo's handles run; it takes no turn.
  const tipDot = activeTipDotOf(store);
  if (tipDot) {
    event.preventDefault();
    if (isTurn) {
      showToast('failed', 'A fingertip dot takes no turn: it moves along its hand\'s axes');
      return;
    }
    const step = store.stepTickTranslation * multiplier;
    const from = tipOffsetOf(store.tipOffsets, tipDot.target);
    writeTipOffset(tipDot.target, tipOffsetMovedBy(from, [axis[0] * step, axis[1] * step, axis[2] * step], tipDot.side));
    return;
  }
  // A lift or tilt on the Flat level writes nothing for a finger key: the step is refused with the stepper's reason.
  // A step the Group act cannot give the set as one piece is refused with its reason (the Solo act takes any set).
  const refusal = (FLAT_REFUSED_ACTS.has(act) ? flatLevelReasonNow(selectionMembersOf(store)) : null)
    ?? groupRefusalOf(store, isTurn ? 'turn' : 'move');
  event.preventDefault();
  if (refusal) {
    showToast('failed', refusal);
    return;
  }
  const aim = { frame: store.nudgeFrame, frames: shownSelectionKeyFrames };
  if (isTurn) {
    const turn = ((store.stepTickRotation * multiplier) * Math.PI) / 180;
    store.rotateSelection([axis[0] * turn, axis[1] * turn, axis[2] * turn], shownSelectionGroupPoses, aim);
  } else {
    const step = store.stepTickTranslation * multiplier;
    store.translateSelection([axis[0] * step, axis[1] * step, axis[2] * step], aim);
  }
}

/** The viewport's key handler, over `table`: the row the key runs, if any, run. Undo and redo are the header's. */
function viewportKeyDown(event: ViewportKeyEvent, table: HotkeyTable): void {
  // A key typed into a field is the field's.
  const target = event.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
    return;
  }
  // A key pressed on the collisions bar is the bar's: a focused card never runs a viewport row (Delete on a
  // card would remove the keys it had selected).
  if (target?.closest?.('[data-collisions-bar]')) return;
  const hasSelection = hasHotkeySelection();
  const row = matchHotkey(event, hasSelection, table);
  if (!row) return;
  if (row.kind === 'step') {
    runStep(event, row.act, stepMultiplierOf(event, row.chord));
    return;
  }
  // The scope and tool rows run without Shift (`plain`, in the match).
  const store = useKeyboardStore.getState();
  const craft = useCraftStore.getState();
  const craftOpen = craft.open !== null;
  switch (row.act) {
    case 'deselect':
      // On a craft Escape lets the selection go, the panel kept; on a keyboard it drops an armed Match first and
      // leaves the selection as it is.
      if (craftOpen) craft.choosePanel(craft.chosenPanel, null);
      else if (store.armedMatch) store.armMatch(null);
      else store.setSelectedKey(null);
      return;
    case 'remove':
      if (hasSelection) {
        event.preventDefault();
        if (craftOpen) deleteCraftGroup();
        else store.removeSelectedKey();
      }
      return;
    case 'addFirst':
      event.preventDefault();
      if (craftOpen) performFirstCraftAdd();
      else performFirstSelectionAdd();
      return;
    case 'scopeKey': store.setSelectionScope('key'); return;
    case 'scopeColumn': store.setSelectionScope('column'); return;
    case 'scopeCluster': store.setSelectionScope('layer'); return;
    case 'scopeRow': store.setSelectionScope('row'); return;
    case 'toolTranslate': store.setTransformTool('translate'); return;
    case 'toolRotate': store.setTransformTool('rotate'); return;
    case 'toolSelect': store.setTransformTool('select'); return;
    case 'undo':
    case 'redo':
      return;
  }
}

const useViewportHotkeys = () => {
  const table = useHotkeyTable();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => viewportKeyDown(event, table);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [table]);
};

/** The viewport's hotkeys, mounted in the keyboard scene and in the craft scene (the app shows one scene at a time, so
 * one handler listens). */
export const ViewportHotkeysController: React.FC = () => {
  useViewportHotkeys();
  return null;
};
