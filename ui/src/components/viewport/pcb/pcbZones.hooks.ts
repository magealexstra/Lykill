/**
 * The marks' data hooks: the njosn of the active board (read through the board loader, which validated it when the
 * board loaded and refused the board had it failed), the marks of one half of it, its items (`pcbZones.items.ts`), the
 * items of the one selection, the name of a selected mark, and whether the shown board is a PCB board (the PCB chip,
 * the Markup button and the marks apply to one alone).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useState } from 'react';
import { selectedPcbItemsOf } from '@/stores/keyboardStore/selectionActions/selectionActions.pcb';
import type { MarkupPicks } from '@/types/keyboardTypes.markup';
import { isPcbTierBoard, loadBoardNjosn } from '@/data/boardLoader';
import { useBoardStore } from '@/stores/boardStore';
import { appendLog } from '@/stores/logStore';
import { errorText, setBuildFailures } from '../validation/caseFailures';
import { halfName } from '../validation/halfName';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import type { SelectedZone } from '@/types/keyboardTypes.partSeat';
import type { LykillBoard } from '@/types/lykillBoard';
import type { LykillNjosn } from '@/types/lykillNjosn';
import { markNamesOf, pcbZonesOf } from './pcbZones.algorithms';
import { pcbItemsOf } from './pcbZones.items';
import type { PcbItem, PcbZone } from './pcbZones.types';
import type { LykillSide } from '@/types/lykillBoard.side';

/** The readers whose board's PCB file failed to load; the bar carries the line while any does. */
const unread = new Set<symbol>();

/** The PCB's failed read as an error on each half (`pcb_unread`): a PCB board is not built without its PCB, so the line
 * blocks the half's export; its pads and holes are not drawn. No act fixes it, so it carries no fix (its kind's). */
function publishUnread(): void {
  for (const side of ['left', 'right'] as const) {
    setBuildFailures(side, 'pcbNjosn', unread.size === 0 ? [] : [{
      kind: 'pcb_unread',
      message: `${halfName(side)}: the PCB's pads and holes could not be read, so they are not drawn`,
      keyIds: [],
    }]);
  }
}

/** The njosn of `board` (null while it loads, and for a board with none), held by the board's id, so an edit of the
 * open board's file in memory (a mark made) keeps it while it is read again. */
function useBoardNjosn(board: LykillBoard | null): LykillNjosn | null {
  const [loaded, setLoaded] = useState<{ id: string; njosn: LykillNjosn | null } | null>(null);
  useEffect(() => {
    if (!board) return undefined;
    let live = true;
    const token = Symbol('boardNjosn');
    loadBoardNjosn(board).then((njosn) => {
      if (live) setLoaded({ id: board.id, njosn });
    }).catch((err: unknown) => {
      if (!live) return;
      appendLog({ level: 'error', source: 'app', message: `The PCB's pads and holes could not be read: ${errorText(err).replace(/\s*\n\s*/g, ' ')}` });
      setLoaded({ id: board.id, njosn: null });
      unread.add(token);
      publishUnread();
    });
    return () => {
      live = false;
      if (unread.delete(token)) publishUnread();
    };
  }, [board]);
  return board && loaded?.id === board.id ? loaded.njosn : null;
}

/** One empty list for a half with no hole decided, and one empty map for a half with no name given, so its zones are
 * not made again on every render. */
const NONE: readonly never[] = [];
const NO_NAMES: Readonly<Record<string, string>> = {};

/** Whether the shown board is a PCB board shown with its PCB: a board of the PCB tier in PCB mode. */
export function useShowsPcbBoard(): boolean {
  const pcbTier = useBoardStore((s) => isPcbTierBoard(s.activeBoardId));
  return useKeyboardStore(selectIsPcbRendered) && pcbTier;
}

/** The name of the mark `zone` names, the board file's or the project's over it; null with none, or no zone. */
export function useMarkName(zone: SelectedZone | null): string | null {
  const board = useBoardStore((s) => s.activeBoard);
  const names = useKeyboardStore((s) => (board && zone ? s.markNamesByBoard[board.id]?.[zone.side] : undefined)) ?? NO_NAMES;
  return board && zone ? markNamesOf(board, zone.side, names).get(zone.id) ?? null : null;
}

/** The active board's zones on `body`'s half, marked by its file, the project's parts and the holes it set not built
 * or added, and named by its file and the project; none while there is no board or no njosn. */
export function usePcbZones(body: LykillSide): PcbZone[] {
  const board = useBoardStore((s) => s.activeBoard);
  const parts = useKeyboardStore((s) => s.parts);
  const unbuilt = useKeyboardStore((s) => (board ? s.unbuiltHolesByBoard[board.id]?.[body] : undefined)) ?? NONE;
  const added = useKeyboardStore((s) => (board ? s.addedHolesByBoard[board.id]?.[body] : undefined)) ?? NONE;
  const names = useKeyboardStore((s) => (board ? s.markNamesByBoard[board.id]?.[body] : undefined)) ?? NO_NAMES;
  const switchType = useKeyboardStore((s) => s.switchType);
  const seats = useKeyboardStore((s) => s.partSeatsByBoard);
  const njosn = useBoardNjosn(board);
  return useMemo(
    () => (board && njosn && board.topology.bodies.includes(body) ? pcbZonesOf(njosn, board, body, parts, { unbuilt, added }, switchType, names, seats) : []),
    [board, njosn, body, parts, unbuilt, added, switchType, names, seats],
  );
}

/** Every item of the active board's njosn on `body`'s half (`pcbItemsOf`); none while there is no board or no njosn. */
export function usePcbItems(body: LykillSide): PcbItem[] {
  const board = useBoardStore((s) => s.activeBoard);
  const njosn = useBoardNjosn(board);
  return useMemo(
    () => (board && njosn && board.topology.bodies.includes(body) ? pcbItemsOf(njosn, body) : []),
    [board, njosn, body],
  );
}

/** The items of the one selection, their half and ids (`selectedPcbItemsOf`); null with none. */
export function useMarkupPicks(): MarkupPicks | null {
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const selectedMembers = useKeyboardStore((s) => s.selectedMembers);
  return useMemo(() => selectedPcbItemsOf({ selectedKeyId, selectedMembers }), [selectedKeyId, selectedMembers]);
}
