/**
 * selectionActions.group -- the selected set and THE writer of every move: which keys and parts the set holds, which
 * of them the edit scope lets be selected and moved, whether the set may take a Group act (`groupActOf`; a refused act
 * is recorded for the collisions bar, `readRefusedGroupAct`), what one
 * move or turn writes (`groupMoveWrites`, the one writer: every key, thumb-key and part move and turn reaches it,
 * through `perKeyWrites` for Solo and the group placing of `selectionActions.move.ts` for Group), the keys a reset or
 * a snap writes under the Both half selector (`withTwinIds`, `snapWrites`), a part's Snap (`partSnapSeats`), and the
 * set's own store actions (`createSelectionGroupActions`).
 *
 * One move shifts every member by the same offset; one turn turns them about the group's centre (Group) or each
 * about its own (Solo); turns compose as quaternions, never as summed angles; one write, one undo step, keys and
 * parts together; the selected members only (a key's cluster, column or row does not come along); under Both each
 * key's move is mirrored onto its twin and a part's seat is written as the left's (mirrored on read), under Left or
 * Right only that half's members are selectable and move.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { isPcbTierBoard } from '@/data/boardLoader';
import { mostCommonKeySpec } from '@/data/boardLoader.keySpecs';
import { ALL_SWITCH_TYPES } from '@/data/partCatalog.keyParts';
import { keyPartFieldsOf } from '@/components/viewport/keyModels/keyModels.keyPart';
import { keyCapUnitsOf } from '@/components/viewport/boardWellPose/boardWellPose.bodies';
import { buildBoardSwitchState } from '../helpers';
import type {
  SelectionGroupPose, SelectionMember, SelectionMemberRef, SelectionPivot, SelectionSetState,
} from '@/types/keyboardTypes.selectionSet';
import type { BoardPartSeats, SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { ZeroTarget } from '@/types/keyboardTypes.selectionSet';
import {
  BAY_LOCK_REASON, boredPartNow, boredSnapSeat, partBoardTurnOf, partCategoryOf, partSnapRefusalOf, partSnapSeat, partWallNow, type PartCategory,
} from '@/components/viewport/mountToWall/mountToWall.standing';
import { partNameOn } from '@/data/wallPartKinds';
import { partStepSeat } from '@/components/viewport/mountToWall/mountToWall.move';
import { partSeatsMoved, partSeatsReset } from '../keyboardStore.partSeat';
import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { resolveLoadedBoard, resolveShownBoard, getEffectiveSwitches, type EffectiveSwitchState } from '../keyboardStore.offPcbSwitches';
import { posedThumbDeltasOf } from '../keyboardStore.thumbMoves';
import { resolvePrimaryThumbKeys } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import { readThumbDelta, writeThumbDelta, withoutThumbSwitchDeltas, type ThumbAdjustTarget } from './selectionActions.thumbDeltas';
import { mirrorKeyPairs, mirrorThumbTarget } from './selectionActions.mirror';
import { thumbMoveIntoShapeFrame, thumbShapeFrameTurn } from './selectionActions.thumbFrame';
import { overrideWithoutMoves } from './selectionActions.boardAdjustments';
import { keyPlaceWrites, moveLevelShown } from './selectionActions.keyPlaces';
import { isPcbRef } from './selectionActions.pcb';
import type { KeyHandMove, KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
type HalfSide = 'left' | 'right';

/** What the one selection is read from: the primary key and the stored set. */
export type SelectionSetFields = Pick<KeyboardState, 'selectedKeyId' | 'selectedMembers'>;

/** A stored member the key and part readers see: a key or a part (a PCB member is `selectionActions.pcb.ts`'s). */
type KeyPartRef = string | SelectedPart;

/** Whether a stored member is a key (its id); else it is a part. */
const isKeyRef = (ref: KeyPartRef): ref is string => typeof ref === 'string';

/** Whether a stored member is a part (its instance id and half). */
const isPartRef = (ref: KeyPartRef): ref is SelectedPart => typeof ref !== 'string';

/** Whether a stored member is a key or a part, not a mark or an item of a PCB's model. */
const isKeyPartRef = (ref: SelectionMemberRef): ref is KeyPartRef => !isPcbRef(ref);

/** Two stored members the same: one key id, or one part on one half. */
const sameMemberRef = (a: KeyPartRef, b: KeyPartRef): boolean =>
  (isKeyRef(a) || isKeyRef(b) ? a === b : a.id === b.id && a.side === b.side);

/**
 * THE ONE SELECTION as it stands, in click order (`keyboardTypes.selectionSet.ts`): the stored set while its last key
 * is the primary (`selectedKeyId`; with none, while it holds no key); otherwise a writer has set `selectedKeyId` alone
 * and the selection is that one key.
 */
function selectedRefsOf(state: SelectionSetFields): KeyPartRef[] {
  const { selectedKeyId } = state;
  const refs = state.selectedMembers.filter(isKeyPartRef);
  const keys = refs.filter(isKeyRef);
  const valid = selectedKeyId ? keys[keys.length - 1] === selectedKeyId : keys.length === 0;
  if (valid) return refs;
  return selectedKeyId ? [selectedKeyId] : [];
}

/** The selected keys in click order, the primary (`selectedKeyId`) last. */
export function selectedKeySetOf(state: SelectionSetFields): string[] {
  return selectedRefsOf(state).filter(isKeyRef);
}

/** The selected parts in click order. */
export function selectedPartsOf(state: SelectionSetFields): SelectedPart[] {
  return selectedRefsOf(state).filter(isPartRef);
}

/** The last part selected, the stored one (so a store selector keeps its reference); `null` with none. */
export function selectedPartOf(state: SelectionSetFields): SelectedPart | null {
  const parts = selectedPartsOf(state);
  return parts[parts.length - 1] ?? null;
}

/** True when more than one member is selected: the group rules apply and the scope buttons do not. */
export function isGroupSelection(state: SelectionSetFields): boolean {
  return selectedRefsOf(state).length > 1;
}

/** What the members of a set are read from: the edit scope's half, and the loaded board's effective switches. */
export type GroupMembersState = Pick<KeyboardState, 'activeBorderSide'> & EffectiveSwitchState;

/** Each key's half and thumb flag: a loaded board's switch (`center` is drawn in the left half), else the id's prefix. */
function keyFactsOf(state: EffectiveSwitchState, ids: readonly string[]): Map<string, { side: HalfSide; isThumb: boolean }> {
  const board = resolveLoadedBoard();
  const byId = board ? new Map(getEffectiveSwitches(state, board).map((sw) => [sw.id, sw])) : null;
  return new Map(ids.map((id) => {
    const sw = byId?.get(id);
    const side: HalfSide = sw ? (sw.side === 'right' ? 'right' : 'left') : (id.startsWith('R_') ? 'right' : 'left');
    return [id, { side, isThumb: Boolean(sw?.isThumb) }];
  }));
}

/** The halves the edit scope (`activeBorderSide`) lets be selected; null on a one-body board, which refuses nothing. */
function sidesInScope(state: Pick<KeyboardState, 'activeBorderSide'>): HalfSide[] | null {
  const board = resolveLoadedBoard();
  if (isSingleBodyBoard(board)) return null;
  return borderSidesOf(state.activeBorderSide);
}

/** True when a click may select `keyId`: its half is in the edit scope. */
export function isKeyInEditScope(state: KeyboardState, keyId: string): boolean {
  const sides = sidesInScope(state);
  return !sides || sides.includes(keyFactsOf(state, [keyId]).get(keyId)!.side);
}

/** True when a click may select the part on `side`: the half is in the edit scope. */
export function isPartInEditScope(state: Pick<KeyboardState, 'activeBorderSide'>, side: HalfSide): boolean {
  const sides = sidesInScope(state);
  return !sides || sides.includes(side);
}

/** One member a group move writes: its id, kind and half, its position in the move's frame. */
export interface GroupMember extends SelectionMember {
  /** Where the member stands in the move's frame (only read when the move turns about a centre). */
  position: Vec3;
  /** The rotation taking a vector in the move's frame into the member's own write frame (x, y, z, w). */
  toHalf: Quat;
  /** This member's own turn and shift in place of the move's (a per-member edit: a Zero, a switch-axes step). */
  turn?: Quat;
  offset?: Vec3;
  /** A Zero's target, read by a part's constraint (a part on a wall takes the level hold to Board). */
  zero?: ZeroTarget;
}

/** A group move in one frame: the shift, the turn, and the pivot of the turn (null: each key about its own centre).
 * `exact` writes the result unrounded (a Zero must land level to the float, not to 1e-4 rad). */
export interface GroupMove {
  offset: Vec3;
  turn: Quat;
  centre: Vec3 | null;
  exact?: boolean;
}

/** The records a group move writes: the keys' overrides, the thumb keys' deltas and the parts' seats. */
export interface GroupWrites {
  keyOverrides: KeyboardState['keyOverrides'];
  thumbSwitchDeltas: KeyboardState['thumbSwitchDeltas'];
  partSeatsByBoard: KeyboardState['partSeatsByBoard'];
}

/** The records a group move is written over (the store's, or a drag's start); the parts' seats are the store's when
 * none are given. */
export type GroupWritesBase = Pick<GroupWrites, 'keyOverrides' | 'thumbSwitchDeltas'> & Partial<Pick<GroupWrites, 'partSeatsByBoard'>>;

/** The store's records as a group move's base. */
export const storeWritesBase = (state: KeyboardState): GroupWrites => ({
  keyOverrides: state.keyOverrides, thumbSwitchDeltas: state.thumbSwitchDeltas, partSeatsByBoard: state.partSeatsByBoard,
});

const IDENTITY: Quat = [0, 0, 0, 1];

/**
 * The selection's group, keys only, as the store holds it: the selected set without the keys on a half the
 * edit scope leaves out (the scope can change after a key was clicked), each in its own half frame (no
 * frame change, no position: the store holds no poses). What the nudge and WASD moves act on.
 */
export function selectionGroupOf(state: SelectionSetFields & GroupMembersState): Omit<GroupMember, 'position'>[] {
  return membersOfIds(state, selectedKeySetOf(state));
}

/** `ids` as group members (keys only, own half frame), without the keys on a half the edit scope leaves out. */
export function membersOfIds(state: GroupMembersState, ids: readonly string[]): Omit<GroupMember, 'position'>[] {
  const sides = sidesInScope(state);
  const facts = keyFactsOf(state, ids);
  return ids
    .filter((id) => !sides || sides.includes(facts.get(id)!.side))
    .map((id): Omit<GroupMember, 'position'> => {
      const { side, isThumb } = facts.get(id)!;
      return { id, kind: isThumb ? 'thumb' : 'key', side, toHalf: IDENTITY };
    });
}

/**
 * THE MEMBERS of the one selection, in click order: each selected key (a loaded board's thumb key of kind 'thumb')
 * and each selected part, by its id, kind and half; a member on a half the edit scope leaves out is left out.
 */
export function selectionMembersOf(state: SelectionSetFields & GroupMembersState): SelectionMember[] {
  const refs = selectedRefsOf(state);
  const keys = new Map(membersOfIds(state, refs.filter(isKeyRef)).map((m) => [m.id, m]));
  return refs.flatMap((ref): SelectionMember[] => {
    if (isPartRef(ref)) return isPartInEditScope(state, ref.side) ? [{ id: ref.id, kind: 'part', side: ref.side }] : [];
    const key = keys.get(ref);
    return key ? [{ id: key.id, kind: key.kind, side: key.side }] : [];
  });
}

/** What a member connects to: 'free' (a key, a faceplate part), a part on a wall, or a PCB part. A selection holds one. */
type ConnectionKind = 'free' | 'wall' | 'pcb';

function connectionOf(state: KeyboardState, ref: KeyPartRef): ConnectionKind {
  if (isKeyRef(ref)) return 'free';
  const category = partCategoryOf(state, { id: ref.id, side: ref.side });
  if (category === 'faceplate') return 'free';
  return category === 'bay' ? 'pcb' : category;
}

/** A group act: a move (a shift) or a turn. */
export type GroupActKind = 'move' | 'turn';

/** Whether the selection may take a Group act; else the reason it is refused (the GROUP pill, the gizmo's group
 * handles and the hotkeys grey with it). */
export type GroupActVerdict = { ok: true } | { ok: false; reason: string };

/** What a refused act stands on: the selection, the act mode, the scope and the half selector it was refused under. */
type RefusedActSelection = Pick<KeyboardState, 'selectedMembers' | 'selectedKeyId' | 'selectionPivot' | 'selectionScope' | 'activeBorderSide'>;

/** Which rule refused an act: the group rule (`groupActOf`), the thumb cluster's rigid turn (`clusterActDeltas`), or the
 * wall a Snap to Surface needs (`partSnapSeat`). */
type GroupActRule = 'group' | 'cluster' | 'snap';

/** A part a Snap to Surface left where it stands: its instance, half and name in the bar, and why no seat was made. */
export interface RefusedSnapPart {
  id: string;
  side: HalfSide;
  name: string;
  reason: string;
}

/** An act the selection was refused, which the collisions bar names: the act (a Group move or turn, or a Snap to
 * Surface), the rule and the reason, the halves its members stand on, and the selection it was refused on. A Snap
 * lists the parts it left (`parts`). Nothing was written for what was refused. */
export interface RefusedGroupAct {
  act: GroupActKind | 'snap';
  rule: GroupActRule;
  reason: string;
  sides: HalfSide[];
  selection: string;
  parts?: RefusedSnapPart[];
}

let refusedAct: RefusedGroupAct | null = null;
const refusedActListeners = new Set<() => void>();

const selectionKeyOf = (state: RefusedActSelection): string => JSON.stringify([
  state.selectedMembers, state.selectedKeyId, state.selectionPivot, state.selectionScope, state.activeBorderSide,
]);

function publishRefusedAct(next: RefusedGroupAct | null): void {
  if (JSON.stringify(next) === JSON.stringify(refusedAct)) return;
  refusedAct = next;
  refusedActListeners.forEach((listener) => listener());
}

/** Records a refused Group act: it stands until the selection, the act mode, the scope or the half selector changes,
 * or the same act passes the rule that refused it. */
function refuseGroupAct(state: RefusedActSelection, act: GroupActKind, rule: GroupActRule, reason: string, sides: readonly HalfSide[]): void {
  publishRefusedAct({ act, rule, reason, sides: [...new Set(sides)].sort(), selection: selectionKeyOf(state) });
}

/** The act passed `rule`: a refusal of the same act by that rule clears. */
function passGroupAct(act: GroupActKind, rule: GroupActRule): void {
  if (refusedAct?.act === act && refusedAct.rule === rule) publishRefusedAct(null);
}

/** `part`, which a snap (the Snap to Surface act, or the Alt drop's) left where it stands, as the bar names it: its name
 * and the reason no wall holds it (`partSnapRefusalOf`). */
export function snapRefusalOf(state: KeyboardState, part: SelectedPart): RefusedSnapPart {
  const name = partNameOn(state.parts, part.id, part.side) || part.id;
  return { id: part.id, side: part.side, name, reason: partSnapRefusalOf(state, part) };
}

/** The parts a Snap to Surface left where they stand (`refused`), recorded for the bar until the selection changes; with
 * none left, a standing snap refusal clears. The Alt drop's snap records through it as well. */
export function recordSnapRefusals(state: RefusedActSelection, refused: readonly RefusedSnapPart[]): void {
  if (refused.length === 0) {
    if (refusedAct?.act === 'snap') publishRefusedAct(null);
    return;
  }
  publishRefusedAct({
    act: 'snap', rule: 'snap', reason: refused.map((r) => `${r.name}: ${r.reason}`).join('; '),
    sides: [...new Set(refused.map((r) => r.side))].sort(), selection: selectionKeyOf(state), parts: [...refused],
  });
}

/** Called whenever a refused act is recorded or clears; returns the unsubscribe. */
export function subscribeRefusedGroupAct(listener: () => void): () => void {
  refusedActListeners.add(listener);
  return () => { refusedActListeners.delete(listener); };
}

/** The last refused act recorded, standing or not (for `useSyncExternalStore` with `subscribeRefusedGroupAct`). */
export const readRefusedGroupAct = (): RefusedGroupAct | null => refusedAct;

/** `act` while `state`'s selection, act mode, scope and half selector are the ones it was refused under; else null. */
export function standingRefusedGroupAct(act: RefusedGroupAct | null, state: RefusedActSelection): RefusedGroupAct | null {
  return act && act.selection === selectionKeyOf(state) ? act : null;
}

/** A Group act of `members` checked against the group rule (`groupActOf`): a refusal is recorded for the bar, a pass
 * clears one. True when the act may go on. */
export function groupActPasses(state: KeyboardState, act: GroupActKind, members: readonly SelectionMember[]): boolean {
  const verdict = groupActOf(state, act);
  if (verdict.ok) {
    passGroupAct(act, 'group');
    return true;
  }
  refuseGroupAct(state, act, 'group', verdict.reason, members.map((m) => m.side));
  return false;
}

/** The plain name of a member's constraint in a refusal. */
const CONSTRAINT_NAMES: Record<Exclude<PartCategory, 'bay'> | 'key', string> = {
  key: 'keys', faceplate: 'faceplate parts', wall: 'parts on a wall', pcb: 'PCB parts',
};

/**
 * THE GROUP RULE: whether the selection may move (`act` 'move', the default: the GROUP pill) or turn ('turn') as one
 * piece. Every member must share one constraint: all free (keys, faceplate parts: a group moves and turns), or all on
 * one wall of one half (a group moves along it; a group turn is refused, parts on a wall turn Solo), or all PCB parts on
 * one half's PCB (one plane). A controller on its bay is never moved, so a set holding it and another member is refused
 * (`BAY_LOCK_REASON`). Anything else is refused with the reason. One member, or none, is never refused (Group
 * and Solo coincide); Solo runs on any set.
 */
export function groupActOf(state: KeyboardState, act: GroupActKind = 'move'): GroupActVerdict {
  const members = selectionMembersOf(state);
  if (members.length < 2) return { ok: true };
  if (members.some((m) => m.kind === 'part' && partCategoryOf(state, { id: m.id, side: m.side }) === 'bay')) {
    return { ok: false, reason: BAY_LOCK_REASON };
  }
  const constraints = members.map((m) => {
    if (m.kind !== 'part') return { name: 'key' as const, at: 'free' };
    const part = { id: m.id, side: m.side };
    const category = partCategoryOf(state, part);
    if (category === 'faceplate') return { name: category, at: 'free' };
    if (category === 'pcb' || category === 'bay') return { name: 'pcb' as const, at: `pcb:${m.side}` };
    return { name: category, at: `wall:${m.side}:${partWallNow(state, part) ?? 'none'}` };
  });
  const names = [...new Set(constraints.map((c) => c.name))];
  const free = names.every((n) => n === 'key' || n === 'faceplate');
  if (!free && names.length > 1) {
    return { ok: false, reason: `${names.map((n) => CONSTRAINT_NAMES[n]).join(' and ')} do not move as one: Solo moves each` };
  }
  if (new Set(constraints.map((c) => c.at)).size > 1) {
    return { ok: false, reason: names[0] === 'pcb' ? 'PCB parts on two halves do not move as one: Solo moves each' : 'parts on different walls do not move as one: Solo moves each' };
  }
  if (act === 'turn' && names[0] === 'wall') return { ok: false, reason: 'parts on a wall turn Solo' };
  return { ok: true };
}

/**
 * `members` placed where the viewport shows them (`SelectionGroupPoses`' result), with the centre they turn
 * about: the one way every group turn -- the gizmo, the rotate steps, the nudge card -- gets its pivot. A member
 * the result does not place stands at the centre, so it turns about its own centre.
 */
export function posedGroupOf(
  members: readonly Omit<GroupMember, 'position'>[],
  placed: { poses: readonly SelectionGroupPose[]; centre: Vec3 },
): { members: GroupMember[]; centre: Vec3 } {
  const byId = new Map(placed.poses.map((p) => [p.keyId, p]));
  return {
    centre: placed.centre,
    members: members.map((m): GroupMember => {
      const p = byId.get(m.id);
      return p ? { ...m, position: p.position, toHalf: p.toHalf } : { ...m, position: placed.centre };
    }),
  };
}

/** A delta with `shift` added and `turn` pre-multiplied onto its rotation (the order the override applies: `turn * home`). */
function composeDelta(base: ThumbSwitchDelta, shift: THREE.Vector3, turn: THREE.Quaternion, exact = false): ThumbSwitchDelta {
  const mm = (v: number) => (exact ? v : parseFloat(v.toFixed(3)));
  const rad = (v: number) => (exact ? v : parseFloat(v.toFixed(4)));
  let { rotX, rotY, rotZ } = base;
  if (Math.abs(turn.w) < 1 - 1e-12) {
    const r = turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'XYZ')));
    const e = new THREE.Euler().setFromQuaternion(r, 'XYZ');
    rotX = e.x; rotY = e.y; rotZ = e.z;
  }
  return {
    offsetX: mm(base.offsetX + shift.x), offsetY: mm(base.offsetY + shift.y), offsetZ: mm(base.offsetZ + shift.z),
    rotX: rad(rotX), rotY: rad(rotY), rotZ: rad(rotZ),
  };
}

/** The mirror half is the x-reflection: a shift's x negated, a turn reflected (qx, -qy, -qz, qw). */
function mirrorOf(shift: THREE.Vector3, turn: THREE.Quaternion): { shift: THREE.Vector3; turn: THREE.Quaternion } {
  return { shift: new THREE.Vector3(-shift.x, shift.y, shift.z), turn: new THREE.Quaternion(turn.x, -turn.y, -turn.z, turn.w) };
}

/**
 * True when one move is the thumb cluster's rigid act: the layer scope on one selected key, the Group act, a move
 * the same for every member (no member's own turn or shift), every member a thumb key of a loaded board.
 */
function isClusterAct(state: KeyboardState, members: readonly GroupMember[]): boolean {
  return state.selectionScope === 'layer' && state.selectionPivot === 'group' && !isGroupSelection(state)
    && members.length > 0 && members.every((m) => m.kind === 'thumb' && m.turn === undefined && m.offset === undefined);
}

/**
 * The thumb cluster's rigid act written as its stored form, the side's cluster move (`clusterBySide`): the move turns
 * the cluster about the primary key's solved centre, then shifts it. A turn `Q` about the group's centre `c` with a
 * shift `s` is the same act about the pivot `P` the stored move turns about as shown, with the shift
 * `s + (Q - I)(P - c)`; `Q` pre-multiplies the stored turn. `P` is the primary as shown less its own shift as posed
 * (`posed`: the board's move with the user's on top; a key drawn in its rigid cluster's shape carries its own delta
 * inside the shape, read in the shape's frame, and the pose's pivot leaves it out as it leaves out a free key's).
 * The primary is the one the pose turns the cluster about: the board as shown's assignment names it
 * (`resolvePrimaryThumbKeys`). With no centre (no shown poses, one member) the turn is about the primary. A turn whose
 * primary is not drawn, or whose hand names none, is refused, recorded for the collisions bar (`refuseGroupAct`). Under
 * Both the other side's cluster move takes the reflected act.
 */
function clusterActDeltas(
  state: KeyboardState, deltas: ThumbMovesByBoard, posed: ThumbMovesByBoard, members: readonly GroupMember[], move: GroupMove, board: LykillBoard,
): ThumbMovesByBoard {
  const boardId = board.id;
  const side = members[0].side;
  const primaryId = resolvePrimaryThumbKeys(resolveShownBoard(state, board)).keyId[side];
  const primary = members.find((m) => m.id === primaryId);
  const turn = new THREE.Quaternion(...move.turn).normalize();
  const toHalf = new THREE.Quaternion(...(primary ?? members[0]).toHalf).normalize();
  const shift = new THREE.Vector3(...move.offset);
  if (move.centre && Math.abs(turn.w) < 1 - 1e-12) {
    if (!primary) {
      const why = primaryId
        ? `the thumb cluster's primary key ${primaryId} is not drawn`
        : 'the thumb cluster has no primary key; name one in Assign';
      refuseGroupAct(state, 'turn', 'cluster', `${why}, so the cluster does not turn as one`, [side]);
      return deltas;
    }
    passGroupAct('turn', 'cluster');
    // The primary's own shift as drawn, in its Board: a shaped key's delta is read in its cluster's flat frame.
    const own = readThumbDelta(posed, { boardId, kind: 'switch', switchId: primary.id, side });
    const ownShift = new THREE.Vector3(own.offsetX, own.offsetY, own.offsetZ);
    const toFlat = thumbShapeFrameTurn(state, primary.id);
    if (toFlat) ownShift.applyMatrix3(new THREE.Matrix3().setFromMatrix4(toFlat.clone().invert()));
    const pivot = new THREE.Vector3(...primary.position).sub(ownShift.applyQuaternion(toHalf.clone().invert()));
    const arm = pivot.sub(new THREE.Vector3(...move.centre));
    shift.add(arm.clone().applyQuaternion(turn).sub(arm));
  }
  shift.applyQuaternion(toHalf);
  const halfTurn = toHalf.clone().multiply(turn).multiply(toHalf.clone().invert());
  const target: ThumbAdjustTarget = { boardId, kind: 'cluster', side };
  let next = writeThumbDelta(deltas, target, composeDelta(readThumbDelta(deltas, target), shift, halfTurn, move.exact));
  const mirror = mirrorThumbTarget(state, target);
  if (mirror) {
    const m = mirrorOf(shift, halfTurn);
    next = writeThumbDelta(next, mirror, composeDelta(readThumbDelta(deltas, mirror), m.shift, m.turn, move.exact));
  }
  return next;
}

/**
 * THE writer: what one move writes over `base` (the store's records, or the ones a drag started from): each
 * member shifted by `move.offset` plus, with a centre, its orbit about it, `move.turn` pre-multiplied onto
 * its rotation, both carried into its own write frame (`toHalf`: a key's Board, a part's half). It dispatches per
 * category: a loaded board's thumb key writes its `thumbSwitchDeltas` entry (in its rigid cluster's flat frame), any
 * other key its `keyOverrides` entry, the level shown deciding which fields (the place level's place in the plane,
 * `keyPlaceWrites`; the welled level's six move fields and the hand pose level's `handMove`, `composeDelta`), the thumb cluster's rigid act the side's cluster move (`clusterActDeltas`), and a
 * part its seat through its category's constraint (`partStepSeat`, read from the base's seats) into
 * `partSeatsByBoard` (`partSeatsMoved`). Under Both each key's twin takes the reflected increment (x negated, the turn
 * reflected), unless it is a member itself; a part's seat carries its own mirror rule (Both writes the left's seat).
 */
export function groupMoveWrites(
  state: KeyboardState, base: GroupWritesBase, members: readonly GroupMember[], move: GroupMove,
): GroupWrites {
  const board = resolveLoadedBoard();
  const level = moveLevelShown(state, board);
  const keyOverrides = { ...base.keyOverrides };
  const seatsFrom = base.partSeatsByBoard ?? state.partSeatsByBoard;
  let partSeatsByBoard: Record<string, BoardPartSeats> = seatsFrom;
  // The thumb writes go to the user's deltas.
  let thumbSwitchDeltas = base.thumbSwitchDeltas;
  if (board && isClusterAct(state, members)) {
    const posed = posedThumbDeltasOf({ thumbSwitchDeltas, boardThumbMoves: state.boardThumbMoves });
    return { keyOverrides, thumbSwitchDeltas: clusterActDeltas(state, thumbSwitchDeltas, posed, members, move, board), partSeatsByBoard };
  }
  const memberIds = new Set(members.map((m) => m.id));
  const partners = new Map(mirrorKeyPairs(state, members.filter((m) => m.kind !== 'part').map((m) => m.id)));
  const moveTurn = new THREE.Quaternion(...move.turn).normalize();
  const centre = move.centre ? new THREE.Vector3(...move.centre) : null;

  const write = (keyId: string, isThumb: boolean, side: HalfSide, shift: THREE.Vector3, halfTurn: THREE.Quaternion) => {
    if (board && isThumb) {
      const target: ThumbAdjustTarget = { boardId: board.id, kind: 'switch', switchId: keyId, side };
      // A thumb switch on a rigid cluster takes the move in its cluster's flat frame.
      const own = thumbMoveIntoShapeFrame(shift, halfTurn, thumbShapeFrameTurn(state, keyId));
      thumbSwitchDeltas = writeThumbDelta(thumbSwitchDeltas, target, composeDelta(readThumbDelta(thumbSwitchDeltas, target), own.shift, own.turn, move.exact));
      return;
    }
    // The level owns a finger key's move, each in its own record. Welled: the key's own move after the well pose (the
    // six fields). Hand pose: its `handMove`, after the flat plan pose. Place: its shift and spin in the plane are its
    // switch's place (`placeX`, `placeY`, `placeDeg`). No solver reads the first two.
    const current: KeyOverride = keyOverrides[keyId] || {};
    const sixOf = (m: KeyHandMove | KeyOverride | undefined) => ({
      offsetX: m?.offsetX || 0, offsetY: m?.offsetY || 0, offsetZ: m?.offsetZ || 0, rotX: m?.rotX || 0, rotY: m?.rotY || 0, rotZ: m?.rotZ || 0,
    });
    keyOverrides[keyId] = level === 'welled'
      ? { ...current, ...composeDelta(sixOf(current), shift, halfTurn, move.exact) }
      : level === 'handPose'
        ? { ...current, handMove: composeDelta(sixOf(current.handMove), shift, halfTurn, move.exact) }
        : { ...current, ...keyPlaceWrites(current, shift, halfTurn, move.exact) };
  };

  for (const m of members) {
    const toHalf = new THREE.Quaternion(...m.toHalf).normalize();
    const turn = m.turn ? new THREE.Quaternion(...m.turn).normalize() : moveTurn;
    const shift = new THREE.Vector3(...(m.offset ?? move.offset));
    if (centre) {
      const arm = new THREE.Vector3(...m.position).sub(centre);
      shift.add(arm.clone().applyQuaternion(turn).sub(arm));
    }
    shift.applyQuaternion(toHalf);
    const halfTurn = toHalf.clone().multiply(turn).multiply(toHalf.clone().invert());
    if (m.kind === 'part') {
      // A part's Board is carried into its half, the frame its seat is written in (`partBoardTurnOf`).
      const part = { id: m.id, side: m.side };
      const intoHalf = partBoardTurnOf(state, part, seatsFrom);
      const seat = partStepSeat(state, part, shift.clone().applyQuaternion(intoHalf), intoHalf.clone().multiply(halfTurn).multiply(intoHalf.clone().invert()), m.zero, seatsFrom);
      if (seat) partSeatsByBoard = partSeatsMoved(state, partSeatsByBoard, part, seat);
      continue;
    }
    write(m.id, m.kind === 'thumb', m.side, shift, halfTurn);

    const mirrored = mirrorOf(shift, halfTurn);
    if (board && m.kind === 'thumb') {
      const mirror = mirrorThumbTarget(state, { boardId: board.id, kind: 'switch', switchId: m.id, side: m.side });
      if (mirror?.kind === 'switch' && !memberIds.has(mirror.switchId)) {
        write(mirror.switchId, true, mirror.side, mirrored.shift, mirrored.turn);
      }
      continue;
    }
    const partner = partners.get(m.id);
    if (partner) write(partner, false, m.side === 'left' ? 'right' : 'left', mirrored.shift, mirrored.turn);
  }
  return { keyOverrides, thumbSwitchDeltas, partSeatsByBoard };
}

/**
 * THE pivot rule, the one place `selectionPivot` (the act) becomes a centre: the group's `centre` for 'group',
 * null for 'each' (every member turns about its own centre, `groupMoveWrites`). Every group turn reads it: the
 * gizmo's drag, the rotate steps, the nudge card's Pitch / Roll / Yaw. With one member the two coincide.
 */
export function pivotCentreOf(pivot: SelectionPivot, centre: Vec3 | null): Vec3 | null {
  return pivot === 'group' ? centre : null;
}

/**
 * A move written over the store's records with every member in its own write frame (`toHalf`), turned about its own
 * centre: `offset` and `turn` read in each member's own Board. The mirror rule per member and the cluster's own
 * stored form (`groupMoveWrites`).
 */
export function storeMoveWrites(
  state: KeyboardState, members: readonly Omit<GroupMember, 'position'>[], offset: Vec3, turn: Quat,
): GroupWrites {
  return groupMoveWrites(state, storeWritesBase(state),
    members.map((m): GroupMember => ({ ...m, position: [0, 0, 0] })), { offset, turn, centre: null });
}

/** The quaternion of an XYZ Euler turn (radians). */
export function turnOfEuler(rad: Vec3): Quat {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad[0], rad[1], rad[2], 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

/** The ids the set's edits write: the in-scope group, or the one selected key. */
function editIdsOf(state: KeyboardState): string[] {
  return selectionGroupOf(state).map((m) => m.id);
}

/**
 * The board's own switch, socket and cap profile after a key write, as the load settles them: on a layout-tier board
 * whose keys share a switch spec (`mostCommonKeySpec` over every shown key's own fields with `keyOverrides` laid on),
 * the load's rule over those keys (`buildBoardSwitchState`), so the plate follows the most common spec in the session
 * as it does at a load. Only the fields that change; empty on a PCB-tier board, with no board, where no switch spec is
 * shared, or where the board holds it already.
 */
function boardSpecWrites(state: KeyboardState, keyOverrides: KeyboardState['keyOverrides']): Partial<KeyboardState> {
  const board = resolveLoadedBoard();
  if (!board || isPcbTierBoard(board.id)) return {};
  const switches = getEffectiveSwitches(state, board).map((sw): LykillSwitch => {
    const own = keyOverrides[sw.id];
    return { ...sw, ...keyPartFieldsOf(sw, own), ...keyCapUnitsOf(sw, own) };
  });
  const shared = mostCommonKeySpec(switches);
  if (!ALL_SWITCH_TYPES.some((type) => type === shared?.part)) return {};
  const next = buildBoardSwitchState({ ...board, switches }, { pcbTier: false, pcb: false, current: state });
  const changed = next.switchType !== state.switchType || next.socketVariant !== state.socketVariant
    || next.defaultKeycapProfile !== state.defaultKeycapProfile;
  return changed ? next : {};
}

/** The selection set's store actions (`SelectionSetState`). */
export function createSelectionGroupActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): Pick<SelectionSetState, 'toggleSelectedKey' | 'toggleSelectedPart' | 'setSelectionKeyPart' | 'resetSelectedKeyOverrides'> {
  // A toggle takes a member out, adds one of the set's connection kind at the end, or (a member of another kind)
  // starts a new selection of it alone. The primary key is the set's last key after it. The second member of a set
  // sets the frame to Board and the act to Group where `groupActOf` allows it, else Solo.
  const toggled = (state: KeyboardState, ref: KeyPartRef): Partial<KeyboardState> => {
    const current = selectedRefsOf(state);
    const taken = current.some((m) => sameMemberRef(m, ref));
    const sameKind = current.length === 0 || connectionOf(state, current[0]) === connectionOf(state, ref);
    const next = taken ? current.filter((m) => !sameMemberRef(m, ref)) : sameKind ? [...current, ref] : [ref];
    const keys = next.filter(isKeyRef);
    const selectedKeyId = keys[keys.length - 1] ?? null;
    const written: Partial<KeyboardState> = { selectedMembers: next, selectedKeyId, selectedZone: null, selectedFoot: null, selectedHole: null, selectedWristRest: null };
    if (current.length === 1 && next.length === 2) {
      written.nudgeFrame = 'board';
      written.selectionPivot = groupActOf({ ...state, ...written }).ok ? 'group' : 'each';
    }
    return written;
  };
  return {
    toggleSelectedKey: (keyId: string) => {
      const state = get();
      if (isKeyInEditScope(state, keyId)) set(toggled(state, keyId));
    },
    toggleSelectedPart: (part: SelectedPart) => {
      const state = get();
      if (isPartInEditScope(state, part.side)) set(toggled(state, { id: part.id, side: part.side }));
    },

    // The picker's and the key edit window's pick. `part` goes onto every selected key and, under the Both half
    // selector, onto each key's twin (`mirrorKeyPairs`, as every edit under Both): the same part and socket, nothing in
    // it mirrors. The cap size (`unitWidth` / `unitHeight`) and the cap style (`profile`) go with it, or alone when no
    // part is given. `keys` names the exact keys to write (the picker's board scope, the window's pinned keys with their
    // twins), twins not added. The board's own switch, socket and cap profile follow the keys' most common spec in the
    // same write (`boardSpecWrites`). One `writeEdit`, one undo step.
    setSelectionKeyPart: (part, cap, keys, profile) => {
      const state = get();
      const ids = keys ? [...keys] : withTwinIds(state, editIdsOf(state));
      if (ids.length === 0) return;
      const keyOverrides = { ...state.keyOverrides };
      for (const id of ids) {
        const own = part === 'board' ? { part: null } : part ? { part } : {};
        keyOverrides[id] = { ...(keyOverrides[id] || {}), ...own, ...(cap ?? {}), ...(profile ? { profile } : {}) };
      }
      writeEdit({ keyOverrides, ...boardSpecWrites(state, keyOverrides) });
    },

    resetSelectedKeyOverrides: () => {
      const state = get();
      const ids = withTwinIds(state, editIdsOf(state));
      if (ids.length === 0) return;
      const keyOverrides = { ...state.keyOverrides };
      for (const id of ids) {
        const next = overrideWithoutMoves(keyOverrides[id], false);
        if (next) keyOverrides[id] = next;
        else delete keyOverrides[id];
      }
      writeEdit({ keyOverrides, thumbSwitchDeltas: withoutThumbSwitchDeltas(state, ids) });
    },
  };
}

/**
 * `ids` and, under the Both half selector, their twins on the other half (`mirrorKeyPairs`): the keys a write that
 * mirrors nothing in its value (a reset, a snap, a part, a removal) makes, so it is made across both halves in one
 * update, one undo step.
 */
export function withTwinIds(state: KeyboardState, ids: readonly string[]): string[] {
  return [...ids, ...mirrorKeyPairs(state, ids).map(([, twin]) => twin)];
}

/**
 * Snap to Surface on `parts`, by category: a part on a wall re-seated snapped to its wall at its place along it and its
 * height (`partSnapSeat`), leaning with it, the level hold let go; a bored part (a heat insert) its face laid flush on
 * the surface it faces (`boredSnapSeat`); any other part set in the faceplate snaps as a key does, back at the board
 * file's seat (`partSeatsReset`); a PCB part takes nothing. A wall part no wall holds, or a bored part whose surface is
 * not built, keeps its seat and is named in the collisions bar (`recordSnapRefusals`, with the reason
 * `partSnapRefusalOf` gives). The seats map after them, or null when none of them takes anything.
 */
export function partSnapSeats(state: KeyboardState, parts: readonly SelectedPart[]): KeyboardState['partSeatsByBoard'] | null {
  let seats = state.partSeatsByBoard;
  const refused: RefusedSnapPart[] = [];
  for (const part of parts) {
    const category = partCategoryOf(state, part);
    const bored = category === 'faceplate' && boredPartNow(state, part) !== null;
    if (category === 'faceplate' && !bored) seats = partSeatsReset(state, seats, part);
    if (category !== 'wall' && !bored) continue;
    const seat = bored ? boredSnapSeat(state, part) : partSnapSeat(state, part);
    if (seat) seats = partSeatsMoved(state, seats, part, seat);
    else refused.push(snapRefusalOf(state, part));
  }
  recordSnapRefusals(state, refused);
  return seats === state.partSeatsByBoard ? null : seats;
}

/**
 * Snap to Surface over `ids` and their twins (`withTwinIds`): each one's six move fields and thumb delta back at the
 * board's value, its other fields kept. Null when none of them has anything to snap, so no undo step is pushed.
 */
export function snapWrites(state: KeyboardState, ids: readonly string[]): Partial<KeyboardState> | null {
  const all = withTwinIds(state, ids);
  const keyOverrides = { ...state.keyOverrides };
  let moved = false;
  for (const id of all) {
    const current = keyOverrides[id];
    if (!current) continue;
    keyOverrides[id] = overrideWithoutMoves(current, true) ?? {};
    moved = true;
  }
  const thumbSwitchDeltas = withoutThumbSwitchDeltas(state, all);
  if (!moved && thumbSwitchDeltas === state.thumbSwitchDeltas) return null;
  return { keyOverrides, thumbSwitchDeltas };
}
