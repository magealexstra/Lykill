/**
 * The board file's records of the markup tool, checked at load time (`markRecordProblem`): the `use` of an import's mark
 * (`marks`) and of a mark the user made (`userMarks`) with its face, and the named pads (`padNames`). A file without any of them
 * passes: a field added to a saved shape reads as absent and is written at the next save. The loader's
 * `validateLykillBoard` turns a problem into a named `BoardValidationError`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { LYKILL_MARK_USES } from '../types/lykillBoard.marks';

/** The first thing wrong with the board's mark records: the field it is in and what is wrong; null where all pass. */
export interface MarkRecordProblem {
  field: string;
  detail: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const USES: readonly unknown[] = LYKILL_MARK_USES;

/** A record's `use` (`at`), where it has one: one of the uses a mark takes. */
function markUseProblem(record: Record<string, unknown>, at: string): MarkRecordProblem | null {
  if (record.use === undefined || USES.includes(record.use)) return null;
  return { field: `${at}.use`, detail: `must be one of ${LYKILL_MARK_USES.join(', ')}; got ${JSON.stringify(record.use)}` };
}

/** A list of records in `board[key]`, where the board has one: each an object whose `use`, where set, is a use, and a
 * mark made's `face`, where set, a face. */
function listProblem(board: LykillBoard, key: 'marks' | 'userMarks'): MarkRecordProblem | null {
  const list: unknown = board[key];
  if (list === undefined) return null;
  if (!Array.isArray(list)) return { field: key, detail: 'must be a list when present' };
  for (const [i, record] of list.entries()) {
    const at = `${key}[${i}]`;
    if (!isRecord(record)) return { field: at, detail: 'must be an object' };
    const problem = markUseProblem(record, at);
    if (problem) return problem;
    if (key === 'userMarks' && record.face !== undefined && record.face !== 'front' && record.face !== 'back') {
      return { field: `${at}.face`, detail: `must be front or back when present; got ${JSON.stringify(record.face)}` };
    }
  }
  return null;
}

/** The named pads, where the board has them: a list of objects with a half the board has, a pad id and a name, not empty. */
function padNamesProblem(board: LykillBoard): MarkRecordProblem | null {
  const list: unknown = board.padNames;
  if (list === undefined) return null;
  if (!Array.isArray(list)) return { field: 'padNames', detail: 'must be a list when present' };
  const bodies: readonly unknown[] = board.topology?.bodies ?? [];
  const seen = new Set<string>();
  for (const [i, record] of list.entries()) {
    const at = `padNames[${i}]`;
    if (!isRecord(record)) return { field: at, detail: 'must be an object' };
    if (!bodies.includes(record.side)) return { field: `${at}.side`, detail: `must be a half the board has (${bodies.join(', ')}); got ${JSON.stringify(record.side)}` };
    if (typeof record.padId !== 'string' || record.padId === '') return { field: `${at}.padId`, detail: `must be a non-empty string; got ${JSON.stringify(record.padId)}` };
    if (typeof record.name !== 'string' || record.name.trim() === '') return { field: `${at}.name`, detail: `must be a non-empty name; got ${JSON.stringify(record.name)}: a pad with no name has no record` };
    const key = `${String(record.side)} ${record.padId}`;
    if (seen.has(key)) return { field: `${at}.padId`, detail: `names ${record.padId} of the ${String(record.side)} half twice` };
    seen.add(key);
  }
  return null;
}

/** The first problem in the board's `marks`, `userMarks` and `padNames`; null where all pass or are absent. */
export function markRecordProblem(board: LykillBoard): MarkRecordProblem | null {
  return listProblem(board, 'marks') ?? listProblem(board, 'userMarks') ?? padNamesProblem(board);
}
