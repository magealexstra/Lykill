/**
 * acceptedCautions.store.ts -- the open board's accepted cautions as the session holds them: the session's edit of a
 * board's list over its file's (`LykillBoard.acceptedCautions`), which the header's Save writes; the Accept and
 * Un-accept of the bar's cards, each made for every line the card holds (a mirrored caution is one card, accepted for
 * both halves at one press, `barCards.ts`); the twin rule's reading of the shown board's keys (`shownTwinOf`); and the
 * bodies of the accepted card the pointer is over, which the viewport marks faintly.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { create } from 'zustand';
import type { LykillAcceptedCaution, LykillBoard } from '@/types/lykillBoard';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { getEffectiveSwitches, loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { mirrorPartnerOf } from '@/stores/keyboardStore/selectionActions/selectionActions.mirrorPair';
import { acceptedEntryOf, cautionIdentityOf, isEntryOf, type CautionLine } from './acceptedCautions';

interface AcceptedCautionsState {
  /** Each board's list as the session edited it, by board id; a board with no entry shows its file's. */
  edits: Readonly<Record<string, readonly LykillAcceptedCaution[]>>;
  /** The bodies of the accepted card the pointer is over, marked faintly in the viewport; empty: none. */
  hoveredBodies: readonly string[];
}

export const useAcceptedCautionsStore = create<AcceptedCautionsState>(() => ({ edits: {}, hoveredBodies: [] }));

const NONE: readonly LykillAcceptedCaution[] = [];

/** The accepted cautions `board` shows: the session's edit, else its file's. */
function acceptedCautionsOf(board: LykillBoard | null, edits: AcceptedCautionsState['edits']): readonly LykillAcceptedCaution[] {
  if (!board) return NONE;
  return edits[board.id] ?? board.acceptedCautions ?? NONE;
}

/** The loaded board's accepted cautions now, for the save and the acts. */
export function shownAcceptedCautions(): readonly LykillAcceptedCaution[] {
  return acceptedCautionsOf(loadedBoardOf(useBoardStore.getState()), useAcceptedCautionsStore.getState().edits);
}

/** The loaded board's accepted cautions, followed. */
export function useAcceptedCautions(): readonly LykillAcceptedCaution[] {
  const board = useBoardStore(loadedBoardOf);
  const edits = useAcceptedCautionsStore((s) => s.edits);
  return useMemo(() => acceptedCautionsOf(board, edits), [board, edits]);
}

/** The bodies the viewport marks faintly while an accepted card is hovered, followed. */
export const useHoveredAcceptedBodies = (): readonly string[] => useAcceptedCautionsStore((s) => s.hoveredBodies);

/** The pointer is over an accepted card naming `bodies`, or over none (`[]`). */
export function setHoveredAcceptedBodies(bodies: readonly string[]): void {
  const held = useAcceptedCautionsStore.getState().hoveredBodies;
  if (held.length === bodies.length && held.every((b, i) => b === bodies[i])) return;
  useAcceptedCautionsStore.setState({ hoveredBodies: [...bodies] });
}

/** The twin of a body across the mirror on the loaded board as it is shown now (`mirrorPartnerOf` over its keys), a
 * body with none standing for itself: what the bar's cards pair the halves' lines by (`barCards.ts`). */
export function shownTwinOf(): (body: string) => string {
  const board = loadedBoardOf(useBoardStore.getState());
  const switches = board ? getEffectiveSwitches(useKeyboardStore.getState(), board) : [];
  return (body) => mirrorPartnerOf(body, switches)?.id ?? body;
}

/** The loaded board's list, with `lines` (a card's, its twin's with them: `cardActLines`) accepted (`accept`) or taken
 * off, written as the session's entry for the board. A line that is no caution changes nothing. */
function editList(lines: readonly CautionLine[], accept: boolean): void {
  const board = loadedBoardOf(useBoardStore.getState());
  if (!board) return;
  const identities = lines.flatMap((l) => {
    const identity = cautionIdentityOf(l);
    return identity ? [identity] : [];
  });
  if (identities.length === 0) return;
  const { edits } = useAcceptedCautionsStore.getState();
  // An earlier acceptance of the same caution, at another figure, gives way to this one.
  const rest = acceptedCautionsOf(board, edits).filter((entry) => !identities.some((identity) => isEntryOf(identity, entry)));
  const next = accept ? [...rest, ...identities.map(acceptedEntryOf)] : rest;
  useAcceptedCautionsStore.setState({ edits: { ...edits, [board.id]: next }, hoveredBodies: [] });
}

/** The Accept of a caution's card: each of its lines accepted at its figure, both halves of a mirrored one. */
export function acceptCaution(lines: readonly CautionLine[]): void {
  editList(lines, true);
}

/** The Un-accept of an accepted card: each of its lines' acceptance taken off, both halves of a mirrored one. */
export function unacceptCaution(lines: readonly CautionLine[]): void {
  editList(lines, false);
}
