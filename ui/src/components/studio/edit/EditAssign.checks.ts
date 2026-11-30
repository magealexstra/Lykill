/**
 * The Assign panel's checklist: the done / to-do list the panel shows, as guidance; nothing here gates a save or a
 * build. A line is still to do when it is an integrity problem, from the loader's own assignment validator
 * (`collectAssignmentProblems`), or something a consumer needs that the user has not yet made, from the needs the
 * welled engine and the thumb swap ask (`allGapsOf`), so the lines and the consumers agree; no rule is written a
 * second time here. The panel's own to-dos: a column whose keys cannot be ordered along it (`column-order`) and a key
 * on the other hand's body (`hand-body`); and the NOTE that a column's keys spread wider than one key pitch in
 * flat X, which is information and not a to-do.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { allGapsOf } from '@/data/boardLoader.assignmentNeeds';
import { findColumnTie, flatPositionsOf } from '@/data/assignmentRowsColumns';
import { ASSIGN_HANDS, type AssignWork, indexSwitches, isOneBody, workToAssignment } from './EditAssign.work';
import { switchPitchMm } from '@/data/keyPitch';
import { nativeSwitchOf } from '@/data/boardSwitchStandard';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';
import { type AssignmentCheckId, collectAssignmentProblems } from '@/data/boardLoader.validation.assignment';

/** One key pitch across the row, mm: the pitch of the switch the board's file names (`keyPitch.ts`). */
const keyPitchXOf = (board: LykillBoard): number => switchPitchMm(nativeSwitchOf(board)).x;

/** Two keys of a column closer than this along it (flat Y) cannot be ordered, mm. */
const COLUMN_TIE_MM = 1;

/** `done` is ticked, `todo` is a plain unticked item, `note` is information that is neither. */
export type AssignCheckStatus = 'done' | 'todo' | 'note';

export interface AssignCheck {
  id: string;
  label: string;
  status: AssignCheckStatus;
  /** What is still to do or what spreads, for the line's info popover; empty when the line is done. */
  detail: string[];
}

interface AssignChecksResult {
  checks: AssignCheck[];
}

const CHECK_LABELS: ReadonlyArray<{ id: AssignmentCheckId; label: string }> = [
  { id: 'assigned-once', label: 'Every key assigned exactly once' },
  { id: 'home-keys', label: 'Every used column has a home key' },
  { id: 'pointer-and-primary', label: 'One pointer home and one primary thumb per hand' },
];

export function runAssignChecks(board: LykillBoard, work: AssignWork): AssignChecksResult {
  const assignment = workToAssignment(work);
  const withWork = { ...board, assignment };
  const problems = collectAssignmentProblems(withWork);
  const gaps = allGapsOf(withWork);
  const detailOf = (id: AssignmentCheckId): string[] => [
    ...problems.filter((p) => p.check === id).map((p) => `${p.field} ${p.detail}`),
    ...gaps.filter((g) => g.check === id).map((g) => g.line),
  ];

  const checks: AssignCheck[] = CHECK_LABELS.map(({ id, label }) => {
    const detail = detailOf(id);
    return { id, label, status: detail.length > 0 ? 'todo' : 'done', detail };
  });
  const structure = detailOf('structure');
  if (structure.length > 0) {
    checks.push({ id: 'structure', label: 'Keys, columns and thumb rows are well formed', status: 'todo', detail: structure });
  }

  // A finger column's keys must be orderable along it (the row rule counts steps from the home key): two keys
  // within COLUMN_TIE_MM of each other in flat Y cannot be.
  const positions = flatPositionsOf(board.switches);
  const ties: string[] = [];
  for (const hand of ASSIGN_HANDS) {
    for (const [column, keys] of Object.entries(work[hand].columns) as Array<[AnatomicalColumnType, string[]]>) {
      const tie = findColumnTie(keys, positions, COLUMN_TIE_MM);
      if (tie) ties.push(`${hand} ${column}: ${tie[0]} and ${tie[1]} lie at the same height`);
    }
  }
  checks.push({
    id: 'column-order', label: 'Every column\'s keys can be ordered along it',
    status: ties.length > 0 ? 'todo' : 'done', detail: ties,
  });

  const switchById = indexSwitches(board);

  // Two bodies: a key assigned to a hand must sit on that hand's body. (A one-body board's keys carry no hand.)
  let wrongBody = 0;
  if (!isOneBody(board)) {
    for (const hand of ASSIGN_HANDS) {
      const other = hand === 'left' ? 'right' : 'left';
      const h = work[hand];
      const assigned = new Set<string>([...Object.values(h.columns).flatMap((keys) => keys ?? []), ...h.thumbs, ...h.neither]);
      const wrong = [...assigned].filter((keyId) => switchById.get(keyId)?.side === other);
      if (wrong.length === 0) continue;
      wrongBody += wrong.length;
      checks.push({
        id: `hand-body-${hand}`,
        label: `${wrong.length} ${wrong.length === 1 ? 'key is' : 'keys are'} assigned to the ${hand} hand but sit on the ${other} body`,
        status: 'todo',
        detail: wrong,
      });
    }
    if (wrongBody === 0) checks.push({ id: 'hand-body', label: 'Every key sits on its hand\'s body', status: 'done', detail: [] });
  }

  for (const hand of ASSIGN_HANDS) {
    const columns = Object.entries(work[hand].columns) as Array<[AnatomicalColumnType, string[]]>;
    for (const [column, keys] of columns) {
      const xs = keys.flatMap((keyId) => {
        const sw = switchById.get(keyId);
        return sw ? [sw.x] : [];
      });
      if (xs.length < 2) continue;
      const spread = Math.max(...xs) - Math.min(...xs);
      if (spread > keyPitchXOf(board) + 0.01) {
        checks.push({
          id: `spread-${hand}-${column}`,
          label: `Column ${hand} ${column} spreads ${spread.toFixed(1)} mm in X`,
          status: 'note',
          detail: [`The keys of the column are wider apart in flat X than one key pitch (${keyPitchXOf(board)} mm).`],
        });
      }
    }
  }
  return { checks };
}
