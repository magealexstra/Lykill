/**
 * SelectionGizmo.group -- two or more members (keys and parts) as ONE rigid group as the gizmo moves it. The gizmo's
 * drag (a selected set, or a row, column or cluster scope's keys) builds its group here (`selectionGizmoGroupOf`) from
 * where the shown members stand (`SelectionGizmo.shownKeys.ts`), then goes through the store's `posedGroupOf` and
 * `groupMoveWrites`, which orbits every member about the centre and turns it by the same angle. A key stands at its
 * node's position, a part at its seat point (`ShownPartPivot`). Also the reason a Group act is refused
 * (`groupRefusalOf`) and a part's frames read on the shown layout (`shownPartFrameOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { groupActOf, posedGroupOf, type GroupActKind, type GroupMember } from '@/stores/keyboardStore/selectionActions';
import type { SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import { partMemberFrameOf } from '../mountToWall/mountToWall.standing';
import { shownGroupPosesOf, type Half, type ShownKeyPoses, type ShownPartPivot, type Vec3 } from './SelectionGizmo.shownKeys';

/** A group as the gizmo moves it: the anchor member's id and half, the members in that half's frame, the centre. */
export interface SelectionGizmoGroup {
  anchorId: string;
  anchorHalf: Half;
  members: GroupMember[];
  centre: Vec3;
}

/**
 * Why the selection takes no `act` (a move or a turn) as one piece now, else null: the act is Group (the pill) and
 * `groupActOf` refuses the set. Solo is never refused. The gizmo's group handles, the toolbar's tools and the hotkeys grey
 * with it.
 */
export function groupRefusalOf(state: KeyboardState, act: GroupActKind): string | null {
  if (state.selectionPivot !== 'group') return null;
  const verdict = groupActOf(state, act);
  return verdict.ok ? null : verdict.reason;
}

/**
 * The group the gizmo moves: `members` (the selection's members, keys and parts, each with its kind and half) where
 * they are shown, about their centre; null when none of them is placed. A part is placed by `pivotOf`.
 */
export function selectionGizmoGroupOf(
  members: readonly Omit<GroupMember, 'position'>[], anchorId: string | null, shown: ShownKeyPoses, pivotOf: ShownPartPivot,
): SelectionGizmoGroup | null {
  const keyIds = members.filter((m) => m.kind !== 'part').map((m) => m.id);
  const parts = members.filter((m) => m.kind === 'part').map((m): SelectedPart => ({ id: m.id, side: m.side }));
  const placed = shownGroupPosesOf(keyIds, parts, anchorId, shown, pivotOf);
  if (!placed) return null;
  const group = posedGroupOf(members, placed);
  return { anchorId: placed.anchorId, anchorHalf: placed.anchorHalf, members: group.members, centre: group.centre };
}

/**
 * `part` as a member's frames (`partMemberFrameOf`) with its half's rotation read from the shown layout, as a key's is:
 * the same data the keys' frames of the same render read. Null where the part has no seat yet.
 */
export function shownPartFrameOf(k: KeyboardState, part: SelectedPart, shown: ShownKeyPoses): SelectionMemberFrame | null {
  const frame = partMemberFrameOf(k, part);
  if (!frame) return null;
  const t = part.side === 'right' ? shown.rightTransform : shown.leftTransform;
  const h = new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation, 'XYZ'));
  return { ...frame, half: [h.x, h.y, h.z, h.w] };
}
