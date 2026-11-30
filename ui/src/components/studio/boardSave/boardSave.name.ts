/**
 * boardSave.name -- the name rule of Save As. A board's name becomes its id by the one file id rule (`fileIdSlug.ts`,
 * which the dev server's endpoints hold too): lowercase ASCII letters and digits, accents dropped, every other run a
 * hyphen, cut at 64 characters. A name that is a PCB board's id is refused (a PCB board's file is the import's); the name of an
 * existing layout board overwrites that board's file whole, which the dialog says before it is asked; the open board's
 * own name rewrites the original with the cluster as shown made the board's own (Save As is the promote), which the
 * dialog says plainly before it is asked. A draft is a board saved under its working name through Save As.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { BoardListing } from '@/data/boardLoader';
import { FILE_ID_PATTERN, fileIdOf } from '@/data/fileIdSlug';

/** The name a PCB board's hand-wired copy starts with. */
export const handWiredNameOf = (pcbBoardId: string): string => `${pcbBoardId}-handwired`;

/**
 * What a typed name comes to: its id, why it cannot be saved under (null when it can), the other layout board it would
 * overwrite, and whether it is the open board's own name (`ownBoard`: Save As rewrites the original, the promote under
 * its own name, which the dialog confirms in its own words, `OWN_NAME_CONFIRM`).
 */
export interface NameVerdict {
  id: string;
  problem: string | null;
  overwrites: BoardListing | null;
  ownBoard: boolean;
}

/** What Save As under the board's own name does, said before it is asked: the dialog's two lines. */
export const OWN_NAME_CONFIRM = [
  'This makes the thumb cluster as shown the board\'s own cluster, for every hand.',
  'It rewrites the original file, past Undo.',
] as const;

/** The verdict on `name` for a Save As of the board `openId`, against the boards the app lists. */
export function nameVerdict(name: string, openId: string, listings: readonly BoardListing[]): NameVerdict {
  const id = fileIdOf(name);
  const named = listings.find((b) => b.id === id) ?? null;
  const problem = !FILE_ID_PATTERN.test(id) ? 'A board name needs a letter or a digit'
    : named?.tier === 'pcbs' ? `${id} is a PCB board: its file is the import's, so a copy needs another name`
      : null;
  const ownBoard = problem === null && id === openId;
  return { id, problem, overwrites: problem === null && !ownBoard && named?.tier === 'layouts' ? named : null, ownBoard };
}
