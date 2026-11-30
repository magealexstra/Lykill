/**
 * EditKeyTab.group -- the edit panel on the one selection, its members and the keys an edit writes read as the store's
 * selection view gives them (`useSelectionGroup`, `selectionActions.groupView.ts`), and the `[ MIXED ]` tag where the
 * members differ on a field. The act a set can take together (`useGroupAct`) and the one Reset the card's buttons share (`useResetSelection`) are read here, so every control of
 * the card reads the same members. While a craft is open the same module acts on the craft's group through one seam
 * (`useCraftEditSource`, `CRAFT_NUDGE`, the craft's frames); while a member on a plane is selected (a placed bumpon or a mount leg
 * on the baseplate's, a hole on its surface's, a wrist rest on the desk's) on that one through another (`usePlaneEditSource`, `PLANE_NUDGE`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore, KeyboardState } from '@/stores/keyboardStore';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { useGeometryStore } from '@/stores/geometryStore';
import * as THREE from 'three';
import { useTipDotEditSource } from './EditKeyTab.tipDot';
import { useWristRestEditSource } from './EditKeyTab.wristRest';
import { useHoleFrames } from '@/components/viewport/holes/holes.frames';
import { holePlaneTargetOf } from '@/components/viewport/SelectionGizmo/SelectionGizmo.hole';
import type { LykillSmidKind } from '@/types/lykillSmid';
import type { NudgeFrame } from '@/types/keyboardTypes.selectionSet';
import {
  craftGroupOf, craftNudgeFrameOf, craftShiftOf, stepSelectedCraftHole, withCraftSetMoved, type CraftGroupMember,
} from '@/components/studio/craft/craftPlacing';
import { craftHoleOf } from '@/components/studio/craft/craftHoleEdits';
import {
  groupActOf, resolveThumbAdjustTarget, type GroupActKind, type GroupActVerdict,
} from '@/stores/keyboardStore/selectionActions';
import { withTwinIds } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import {
  curvedAdjustmentsWithout, handPoseMovesWithout, keyMovedOffPose, scopeEditIdsOf, scopeMovesOffBoard,
} from '@/stores/keyboardStore/selectionActions/selectionActions.scope';
import { thumbTargetOffBoard } from '@/stores/keyboardStore/selectionActions/selectionActions.thumbDeltas';
import { pickEffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { partSeatOffFile } from '@/components/viewport/mountToWall';
import type { PlaneEditSource } from './EditKeyTab.types';
import { useSelectionGroup, type SelectionGroupView, type KeyMove } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

/** The open craft as the edit module acts on it: its kind, and its group with the face it stands on. */
interface CraftEditSource {
  kind: LykillSmidKind;
  /** The group's anchor (`selectedPartId`) where it stands (`craftPartPlaceOf`); null with none selected (or no file
   * loaded). */
  selected: CraftGroupMember | null;
  /** Every part of the group, the anchor first (THE GROUP, `craftStore.ts`); empty with none. */
  group: readonly CraftGroupMember[];
}

/**
 * THE EDIT MODULE'S CRAFT SEAM: what the Edit menu's cards, the edit bar and the picker act on while a craft is open,
 * the craft's group (its anchor where a card acts on one part); null with no craft open, when they act on the keyboard's
 * selection. Opening a craft lets the keyboard's selection go (`craftStore.openCraft`), so every keyboard read of the
 * module finds nothing selected there and shows its own empty state, and every Group verdict passes.
 */
export function useCraftEditSource(): CraftEditSource | null {
  const kind = useCraftStore((s) => s.open?.kind ?? null);
  const file = useCraftStore((s) => s.open?.file ?? null);
  const ids = useCraftStore(useShallow(craftGroupIdsOf));
  return useMemo(() => {
    if (kind === null) return null;
    const group = file === null ? [] : craftGroupOf(file, ids);
    return { kind, selected: group[0] ?? null, group };
  }, [kind, file, ids]);
}

/** Why a craft's part seated in a corner takes no step along X and no Yaw: its corner sets both. */
export const CRAFT_CORNER_REASON = 'A part seated in a corner stands at its corner: it slides along the panel\'s Y only. Take it out of the corner (the face selector) to move it along X or turn it.';

/** `CRAFT_CORNER_REASON` while the craft's anchor `selected` stands in a corner (X and Yaw refused), else null. The card
 * greys its X and Yaw buttons by it and the step keys refuse by it. */
export const craftCornerReasonOf = (selected: CraftGroupMember | null | undefined): string | null =>
  selected?.part.corner !== undefined ? CRAFT_CORNER_REASON : null;

/** A craft's two frames, the Nudge Frame selector's on a craft: the panel's own x and y, or the anchor part's yaw. The
 * selector's World is the keyboard's alone; the store's `nudgeFrame` reads as Panel on a craft unless it is Part. */
export type CraftFrame = 'panel' | 'part';

/** The craft frame the store's `nudgeFrame` names. */
export const craftFrameOf = (frame: NudgeFrame): CraftFrame => (frame === 'part' ? 'part' : 'panel');

/** The turn of `frame` from the panel's axes, degrees counter-clockwise: Part the anchor's yaw, Panel none. A corner
 * part takes its corner's way along the panel's y in either frame, so its frame is the panel's. */
export function craftFrameTurnDeg(frame: CraftFrame, anchor: CraftGroupMember): number {
  return frame === 'part' && anchor.part.corner === undefined ? anchor.place.yawDeg : 0;
}

/** `v` turned `deg` degrees counter-clockwise. */
export function turnedBy(v: { x: number; y: number }, deg: number): { x: number; y: number } {
  const r = (deg * Math.PI) / 180;
  return { x: v.x * Math.cos(r) - v.y * Math.sin(r), y: v.x * Math.sin(r) + v.y * Math.cos(r) };
}

/**
 * The selection set stepped `step` mm in the frame the selector names and turned `turnDeg` about the panel's normal, as
 * the keyboard's set steps (`selectionMoveWrites`): Solo each part in its own axes for the frame and about its own
 * centre, Group the set as one piece, the step read in the anchor's axes and the turn about the set's centre
 * (`withCraftSetMoved`); one undo step of the craft's history; nothing with no part selected or no move.
 */
export function stepCraftGroup(step: { x: number; y: number }, turnDeg: number): void {
  const store = useCraftStore.getState();
  const file = store.open?.file ?? null;
  const group = file === null ? [] : craftGroupOf(file, craftGroupIdsOf(store));
  const anchor = group[0];
  if (file === null || anchor === undefined || (step.x === 0 && step.y === 0 && turnDeg === 0)) return;
  const { nudgeFrame, selectionPivot } = useKeyboardStore.getState();
  const frame = craftNudgeFrameOf(nudgeFrame);
  store.editFile(withCraftSetMoved(
    file, group, (m) => craftShiftOf(selectionPivot === 'each' ? m : anchor, frame, step), turnDeg, selectionPivot,
  ));
}

/**
 * The steppers on a craft's selection set, in the frame the selector names on a craft (Panel the panel's axes, Part the
 * part's own): a step along X or Y moves the set on the panel's plane, a Yaw turns it about the panel's normal, Group
 * or Solo by the pill (`stepCraftGroup`), as the gizmo does, each press one undo step of the craft's history; a step
 * along Z, a Pitch and a Roll act on nothing (a part stands in its panel). A part seated in a corner (never in a set of
 * two) takes Y alone: the card greys X and Yaw with `CRAFT_CORNER_REASON`.
 */
export const CRAFT_NUDGE = {
  translate: (delta: readonly [number, number, number]): void => stepCraftGroup({ x: delta[0], y: delta[1] }, 0),
  rotate: (deltaRad: readonly [number, number, number]): void => stepCraftGroup({ x: 0, y: 0 }, (deltaRad[2] * 180) / Math.PI),
};
/** Why a bumpon takes no step along Z and no turn: it stands on the baseplate's plane. */
const FOOT_PLANE_REASON = 'A bumpon stands on the baseplate\'s underside: it moves along X and Y only.';
/** Why a hole takes no step along Z and no turn: it stands on its surface. */
const HOLE_PLANE_REASON = 'A hole stands on its surface: it moves along X and Y on it only (on a wall, along the wall and up).';
/** Why a craft's hole takes no step along Z and no turn: it stands on its panel. */
const CRAFT_HOLE_PLANE_REASON = 'A hole stands on its panel: it moves along the panel\'s X and Y only.';

/**
 * THE EDIT MODULE'S PLANE SEAM: what the DOF card acts on while a member on a plane is selected, a bumpon
 * (`selectedFoot`) or a hole (`selectedHole`), set by a click on its dot in the viewport: a placed bumpon's stored place,
 * a mount leg's (its half's centre while it has none, `feetFrame{Side}`), a hole's place on its surface's plane (on a
 * wall the steps run along the wall and up, `SelectionGizmo.hole.ts`); null with none selected, a mount leg whose half
 * has no baseplate yet, or a hole whose surface the half has not built. Selecting one lets the keys', parts' and zones'
 * selection go, so the keyboard's reads find nothing selected; it is one member. While a craft is open the seam is the
 * craft's: its selected hole (`selectedHoleId`) on its panel's plane, stepped along the panel's x and y, each step one
 * undo step of the craft's history (`stepSelectedCraftHole`); null with none. A selected fingertip dot is handed
 * through the same seam with Z open (`useTipDotEditSource`).
 */
export function usePlaneEditSource(): PlaneEditSource | null {
  const tip = useTipDotEditSource();
  const rest = useWristRestEditSource();
  const craftOpen = useCraftStore((s) => s.open !== null);
  const craftFile = useCraftStore((s) => s.open?.file ?? null);
  const craftHoleId = useCraftStore((s) => s.selectedHoleId);
  const foot = useKeyboardStore((s) => s.selectedFoot);
  const placed = useKeyboardStore((s) => (foot?.side === 'right' ? s.placedFeetRight : s.placedFeetLeft));
  const mountAt = useKeyboardStore((s) => (foot?.side === 'right' ? s.mountLegAtRight : s.mountLegAtLeft));
  const centre = useGeometryStore((g) => (foot?.side === 'right' ? g.feetFrameRight : g.feetFrameLeft)?.centre ?? null);
  const selectedHole = useKeyboardStore((s) => s.selectedHole);
  const hole = useKeyboardStore((s) => (selectedHole ? s.holes.find((h) => h.side === selectedHole.side && h.id === selectedHole.id) ?? null : null));
  const holeFrames = useHoleFrames((f) => (hole ? f[hole.side] : null));
  const plane = useMemo((): PlaneEditSource | null => {
    if (craftOpen) {
      const held = craftFile === null || craftHoleId === null ? null : craftHoleOf(craftFile, craftHoleId);
      if (held === null) return null;
      const { face, hole: h } = held;
      return {
        side: null, face, at: { x: h.x, y: h.y }, name: `${h.shape === 'square' ? 'Square' : 'Round'} hole ${h.id}`,
        reason: CRAFT_HOLE_PLANE_REASON,
        step: (dx: number, dy: number) => stepSelectedCraftHole(dx, dy),
      };
    }
    if (hole && holeFrames) {
      const target = holePlaneTargetOf(hole, holeFrames, new THREE.Matrix4());
      if (!target) return null;
      return {
        side: hole.side, at: target.target.at, name: `${hole.shape === 'square' ? 'Square' : 'Round'} hole ${hole.id} (${hole.surface})`,
        reason: HOLE_PLANE_REASON,
        step: (dx: number, dy: number) => {
          if (dx === 0 && dy === 0) return;
          useKeyboardStore.getState().moveHole({ side: hole.side, id: hole.id }, target.placeOf({ x: target.target.at.x + dx, y: target.target.at.y + dy }));
        },
      };
    }
    if (!foot) return null;
    const at = foot.at === 'mount' ? mountAt ?? centre : placed.find((f) => f.id === foot.id) ?? null;
    if (!at) return null;
    return {
      side: foot.side, at: { x: at.x, y: at.y }, name: foot.at === 'mount' ? 'Mount leg' : `Placed bumpon ${foot.id}`,
      reason: FOOT_PLANE_REASON,
      step: (dx: number, dy: number) => {
        if (dx !== 0 || dy !== 0) useKeyboardStore.getState().stepSelectedFoot({ x: at.x, y: at.y }, dx, dy);
      },
    };
  }, [foot, placed, mountAt, centre, hole, holeFrames, craftOpen, craftFile, craftHoleId]);
  return craftOpen ? plane : tip ?? rest ?? plane;
}

/** The steppers on the selected member on a plane, in that plane whatever the nudge frame names: a step along X or Y
 * moves it (and its mirror while the scope is both halves), one undo step; Z only on a member that takes it (a
 * fingertip dot, in its hand's axes), and the turns act on nothing. */
export const PLANE_NUDGE = {
  translate: (delta: readonly [number, number, number], source: PlaneEditSource): void => source.step(delta[0], delta[1], delta[2]),
};

/**
 * Whether the selection may take a Group `act` together, else why not (`groupActOf`): the one verdict the GROUP pill,
 * the steppers and the hotkeys grey with. Solo runs on any set.
 */
export function useGroupAct(act: GroupActKind): GroupActVerdict {
  return useKeyboardStore(useShallow((s) => groupActOf(s, act)));
}

/** The store fields the Reset reads (the thumb target, the scope's keys, the deltas, the project's part seats) and calls. */
function pickResetState(s: KeyboardState) {
  return {
    selectedKeyId: s.selectedKeyId,
    selectionScope: s.selectionScope,
    activeBorderSide: s.activeBorderSide,
    keyOverrides: s.keyOverrides,
    boardCurvedAdjustments: s.boardCurvedAdjustments,
    boardHandPoseMoves: s.boardHandPoseMoves,
    thumbSwitchDeltas: s.thumbSwitchDeltas,
    boardThumbMoves: s.boardThumbMoves,
    partSeatsByBoard: s.partSeatsByBoard,
    ...pickEffectiveSwitchState(s),
    resetKeyOverride: s.resetKeyOverride,
    resetKeyOverrides: s.resetKeyOverrides,
    resetSelectedKeyOverrides: s.resetSelectedKeyOverrides,
    resetPartSeat: s.resetPartSeat,
    snapSelectedToSurface: s.snapSelectedToSurface,
    updateParams: s.updateParams,
    startTransaction: s.startTransaction,
    commitTransaction: s.commitTransaction,
  };
}

/**
 * THE ONE RESET of the card (Reset Overrides, the DOF card's master Reset): whether any selected member is off its
 * start, and the reset of every one in one undo step. A key goes back to the procedural pose of its view: its own move
 * and the board file's saved moves for it (`boardCurvedAdjustments`, `boardHandPoseMoves`, `keyMovedOffPose`) all go, so the next save drops
 * its entry; a thumb key goes back to the board's own value (its own adjustment); a row or column scope resets every
 * key in it. A part goes to the board file's seat.
 */
export function useResetSelection(): { canReset: boolean; reset: () => void } {
  return selectionResetOf(useKeyboardStore(useShallow(pickResetState)), useSelectionGroup());
}

/** The one Reset of `store`'s selection `group` (`useResetSelection`, read once). */
export function selectionResetOf(store: ReturnType<typeof pickResetState>, group: SelectionGroupView): { canReset: boolean; reset: () => void } {
  const { selectedKeyId } = store;
  // A loaded board's thumb switch keeps its adjustment in `thumbSwitchDeltas`, never `keyOverrides`: it is read
  // through the same target resolution every editor writes through. A thumb switch or cluster is read against the
  // board's own value (what the reset returns to).
  const thumbTarget = resolveThumbAdjustTarget(store);
  const scopeIds = group.isGroup ? null : scopeEditIdsOf(store);
  const keysOff = group.isGroup ? anyMoveOffZero(group.moves) || group.ids.some((id) => keyMovedOffPose(store, id))
    : scopeIds ? scopeMovesOffBoard(store)
      : thumbTarget ? thumbTargetOffBoard(store, thumbTarget)
        : !!selectedKeyId && keyMovedOffPose(store, selectedKeyId);
  const canReset = keysOff || group.parts.some((p) => partSeatOffFile(useKeyboardStore.getState(), p));

  const reset = () => {
    // The key reset, the file's moves taken off, the snap after it and each part's seat are one step: a transaction
    // makes them one.
    store.startTransaction();
    const resetIds = group.isGroup ? group.ids : scopeIds ?? (selectedKeyId ? [selectedKeyId] : []);
    if (group.isGroup) {
      if (group.ids.length > 0) store.resetSelectedKeyOverrides();
    } else if (selectedKeyId) {
      if (scopeIds) store.resetKeyOverrides(scopeIds);
      else store.resetKeyOverride(selectedKeyId);
    }
    // The file's layer for the same keys and, under the Both selector, their twins, as the key reset writes them.
    const now = useKeyboardStore.getState();
    const curved = curvedAdjustmentsWithout(now, withTwinIds(now, resetIds));
    if (curved) store.updateParams({ boardCurvedAdjustments: curved });
    const handed = handPoseMovesWithout(now, withTwinIds(now, resetIds));
    if (handed) store.updateParams({ boardHandPoseMoves: handed });
    if (!group.isGroup && selectedKeyId) store.snapSelectedToSurface();
    group.parts.forEach((part) => store.resetPartSeat(part));
    store.commitTransaction();
  };
  return { canReset, reset };
}

/** True when any of the moves is off zero (the tolerances the single-key panel uses). */
function anyMoveOffZero(moves: readonly KeyMove[]): boolean {
  return moves.some((d) => Math.abs(d.offsetX) > 0.001 || Math.abs(d.offsetY) > 0.001 || Math.abs(d.offsetZ) > 0.001
    || Math.abs(d.rotX) > 0.0001 || Math.abs(d.rotY) > 0.0001 || Math.abs(d.rotZ) > 0.0001);
}

/** The plain-text tag on a field whose values differ across the selected keys; `compact` for a cell of a narrow chart. */
export const MixedTag: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    className={`rounded font-mono font-semibold border border-aurora/40 text-aurora whitespace-nowrap ${
      compact ? 'px-1 text-3xs' : 'px-1.5 py-0.5 text-2xs'
    }`}
  >
    {compact ? 'MIXED' : '[ MIXED ]'}
  </span>
);
