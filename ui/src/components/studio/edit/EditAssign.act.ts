/**
 * What an Assign act does beyond its edit, read before it is made: the keys it renames and the gaps it opens.
 *
 * THE RENAMES: a key's id is its name, its cell in the table (`tableNamesOf`, a deleted key still in its cell); an act
 * that changes a key's cell (a home key moved, a column or the primary thumb changed, a key put into a row or a
 * column, the keys its insertion shifts) renames that key. The map is the table's names after the act against the ids
 * now, each key whose name differs from its id; a key in no group has no name and keeps its id. A PCB board keeps its designators: it renames nothing.
 * The renamer's own check (`keyRenameRefusal`) says whether the map can be applied: two keys given one id (a key the
 * act leaves in no group keeps the id another key's cell now names) is refused, and the act does not happen.
 *
 * THE GAPS: what the bar names of the assignment (`allGapsOf`: a key in no group, a column with no home key, no pointer
 * column, a hand with thumbs and no primary thumb) after the act that it did not name before.
 *
 * THE ASK: on a complete board (no gap before the act) an act that renames or opens a gap says so and waits for a yes
 * (`askLineOf`); every other act is made at once.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { allGapsOf, type AssignmentGap } from '@/data/boardLoader.assignmentNeeds';
import { tableNamesOf } from './EditAssign.labels';
import {
  boardKeyIdsOf, keyRenameRefusal, renameHandKeys, type KeyRenameMap,
} from '@/stores/keyboardStore/keyboardStore.renameKeys';
import { type AssignWork, workToAssignment } from './EditAssign.work';

/** An act read before it is made (see the file's head). */
export interface AssignActPlan {
  /** Old id to new, each key the act renames, in the board's key order; empty where it renames none. */
  renames: KeyRenameMap;
  /** The gaps the act opens, each as the bar says it. */
  opened: string[];
  /** Why the renamer refuses `renames`; null when it takes them. */
  refusal: string | null;
  /** The board had no gap before the act. */
  complete: boolean;
}

/** One gap's identity across an act: a key in no group by its key, any other gap by its line. */
function gapItemsOf(gaps: readonly AssignmentGap[]): Map<string, string> {
  const items = new Map<string, string>();
  for (const gap of gaps) {
    if (gap.check === 'assigned-once') gap.keyIds.forEach((id) => items.set(`key:${id}`, id));
    else items.set(`line:${gap.line}`, gap.line);
  }
  return items;
}

const gapsOf = (shown: LykillBoard, work: AssignWork): AssignmentGap[] =>
  allGapsOf({ switches: shown.switches, assignment: workToAssignment(work) });

/** The gaps `after` names that `before` did not, as the ask says them: the keys left in no group first, then each other line. */
function openedGaps(before: readonly AssignmentGap[], after: readonly AssignmentGap[]): string[] {
  const was = gapItemsOf(before);
  const now = [...gapItemsOf(after)].filter(([item]) => !was.has(item));
  const keys = now.filter(([item]) => item.startsWith('key:')).map(([, id]) => id);
  const lines = now.filter(([item]) => item.startsWith('line:')).map(([, line]) => line);
  const loose = keys.length === 0 ? [] : [`${keys.join(', ')} ${keys.length === 1 ? 'is' : 'are'} in no group`];
  return [...loose, ...lines];
}

/**
 * The act from `before` to `after` on `shown` (the board as shown: its file's keys, the keys added in the app, the
 * deleted ones carried), read before it is made (see the file's head). `renames` false: the board keeps its ids (a PCB
 * board's designators). `clicked`, the key the act was made on, leads the renames when it is renamed.
 */
export function planAssignAct(
  shown: LykillBoard, before: AssignWork, after: AssignWork, renames: boolean, clicked?: string,
): AssignActPlan {
  const gapsBefore = gapsOf(shown, before);
  const opened = openedGaps(gapsBefore, gapsOf(shown, after));
  const map = new Map<string, string>();
  if (renames) {
    const names = tableNamesOf(shown, after);
    const keys = boardKeyIdsOf(shown);
    for (const id of clicked !== undefined && keys.includes(clicked) ? [clicked, ...keys.filter((k) => k !== clicked)] : keys) {
      const name = names.get(id);
      if (name !== undefined && name !== id) map.set(id, name);
    }
  }
  const refusal = map.size === 0 ? null : keyRenameRefusal(boardKeyIdsOf(shown), map);
  return { renames: map, opened, refusal, complete: gapsBefore.length === 0 };
}

/** What a complete board's act says before it is made: what it renames and the gaps it opens; null where it does neither or the board is not complete. */
export function askLineOf(plan: AssignActPlan): string | null {
  if (!plan.complete) return null;
  const parts: string[] = [];
  const [first] = plan.renames;
  if (first) {
    const others = plan.renames.size - 1;
    parts.push(`renames ${first[0]} to ${first[1]}${others > 0 ? ` and ${others} other${others === 1 ? '' : 's'}` : ''}`);
  }
  if (plan.opened.length > 0) parts.push(`opens a gap: ${plan.opened.join('; ')}`);
  if (parts.length === 0) return null;
  return `This ${parts.join(', and ')}.`;
}

/** `work` with its keys renamed by `map`. */
export function renamedWork(work: AssignWork, map: KeyRenameMap): AssignWork {
  const rename = (id: string): string => map.get(id) ?? id;
  return { left: renameHandKeys(work.left, rename), right: renameHandKeys(work.right, rename) };
}
