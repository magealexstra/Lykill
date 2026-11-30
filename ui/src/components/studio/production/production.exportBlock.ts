/**
 * production.exportBlock -- WHICH PARTS A BOARD'S EXPORT IS MISSING. The case cuts an opening for the board's MCU,
 * on a split hand-wired board the link between its halves, and every other part the board's file lists; a board that
 * has none selected (the user left it out, or a PCB board's bay fits several and none is picked) is stopped on its
 * first export, once, by a dialog (`ExportBlockDialog.tsx`).
 * A PCB board needs an MCU where its file gives a controller bay, and where its file lists one (a board with a socket
 * for a module and no bay, the dilemma's Pro Micro on a marked footprint): an MCU on a marked footprint, a made mark
 * or the outline's middle (`mcuStandOf`) is the controller as one on a bay is, held and cut the same. A PCB board whose
 * file gives no bay and lists no MCU has its controller built in and needs none; its USB port is a part the file lists
 * and is cut as a part is. A PCB board's jacks are its own, so it needs no TRRS.
 *
 * THE LINK of a split hand-wired board is one of three things (`data/halfLink.ts`): a TRRS jack, an RJ45 jack, or a
 * controller that links the halves itself. With none of the three the board is missing its link.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { boardMcuFit, isPcbBoardFile } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { LINK_JACKS, controllerHalfLink, isLinkJack } from '@/data/halfLink';
import { WALL_PART_KINDS, WALL_PART_KIND_SPECS } from '@/data/wallPartKinds';
import type { LykillBoard } from '@/types/lykillBoard';
import type { PartInstance, WallPartKind } from '@/types/keyboardTypes.partSeat';

/** A part kind the export is missing, or `link`: a split hand-wired board whose halves have no link and whose file
 * names no jack for one. */
export type MissingExportPart = WallPartKind | 'link';

/**
 * What `board`'s case cuts for that the project's `parts` hold none of, in the order the kinds are seated, the link
 * last. A kind is cut for where the board's file lists a part of it (any kind: the power switches, a hub, the rest),
 * and by the board's own rules for two: a controller (every board, but a PCB board whose file gives no bay and lists no
 * MCU) and a split hand-wired board's link, which the rule decides whatever the file lists: the jacks are not asked for
 * one by one. A missing link is named as the jack the board's file lists, where it lists one, else as `link`.
 */
export function missingExportParts(
  board: LykillBoard | null, held: { parts: readonly PartInstance[]; isSplit: boolean },
): MissingExportPart[] {
  if (!board) return [];
  const pcb = isPcbBoardFile(board);
  const bayed = (boardMcuFit(board)?.bays.length ?? 0) > 0;
  const cutFor = new Set<WallPartKind>((board.parts ?? []).map((p) => p.kind));
  if (!pcb || bayed || cutFor.has('mcu')) cutFor.add('mcu'); else cutFor.delete('mcu');
  const linked = !pcb && held.isSplit;
  const listedJacks = LINK_JACKS.filter((kind) => cutFor.has(kind));
  cutFor.delete('trrs');
  if (linked) cutFor.delete('rj45');
  const missing: MissingExportPart[] = WALL_PART_KINDS.filter((kind) => cutFor.has(kind) && !held.parts.some((p) => p.kind === kind));
  if (linked && !held.parts.some(isLinkJack) && controllerHalfLink(held.parts) === null) {
    missing.push(listedJacks.length === 1 ? listedJacks[0] : 'link');
  }
  return missing;
}

const nameOf = (part: MissingExportPart): string => (part === 'link' ? 'link jack' : WALL_PART_KIND_SPECS[part].name);

/** The parts in words for the dialog: `MCU`, `TRRS`, `MCU and link jack`. */
export const missingPartNames = (missing: readonly MissingExportPart[]): string => missing.map(nameOf).join(' and ');

/** The dialog's line on the link, where the export is missing a jack that links the halves; `null` otherwise. */
export const missingLinkNote = (missing: readonly MissingExportPart[]): string | null =>
  (missing.some((part) => part === 'link' || LINK_JACKS.includes(part as WallPartKind))
    ? 'A split board\'s halves need a link: a TRRS jack, an RJ45 jack, or a controller that links them itself (a wireless one, or one with a link port of its own, such as the Lemon Wired).'
    : null);
