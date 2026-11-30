/**
 * pushClear.store.ts -- the bar's Push clear as the session makes it (`pushClear.ts` for what it is): the click's act,
 * which slides each hand the card names by its own solve and writes the slide into the hand's own cluster move (the
 * session's working copy, `thumbSwitchDeltas`, composed by the one move rule, `composeMove`) as one undo step, the
 * per-key moves untouched; and the act's refusal, which the card shows while the moves stand as they were.
 *
 * A card of both halves pushes both or neither: where one hand finds no clear place, nothing moves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { resolveLoadedBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { composeMove } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { readThumbDelta, writeThumbDelta, type ThumbAdjustTarget } from '@/stores/keyboardStore/selectionActions/selectionActions.thumbDeltas';
import { pushClearSolveOf } from './pushClear';

type Hand = 'left' | 'right';

/** The last Push clear that moved nothing, and the moves it read: shown while they stand. */
interface PushClearRefusal {
  boardId: string;
  hands: readonly Hand[];
  message: string;
  thumbSwitchDeltas: KeyboardState['thumbSwitchDeltas'];
  boardThumbMoves: KeyboardState['boardThumbMoves'];
}

export const usePushClearStore = create<{ refusal: PushClearRefusal | null }>(() => ({ refusal: null }));

const sameHands = (a: readonly Hand[], b: readonly Hand[]): boolean => a.length === b.length && a.every((h) => b.includes(h));

/**
 * The Push clear of the hands `hands` (a card's, both halves of a mirrored one): each hand's slide solved on the store as
 * it stands, then all written at once, one undo step. A hand that finds no clear place, or none to push, moves nothing,
 * and neither does any other: the refusal names it. Returns the refusal's words, or null when the clusters moved.
 */
export function pushThumbClustersClear(hands: readonly Hand[]): string | null {
  const state = useKeyboardStore.getState();
  const board = resolveLoadedBoard();
  const refuse = (message: string): string => {
    usePushClearStore.setState({
      refusal: board
        ? { boardId: board.id, hands: [...hands], message, thumbSwitchDeltas: state.thumbSwitchDeltas, boardThumbMoves: state.boardThumbMoves }
        : null,
    });
    return message;
  };
  if (!board) return refuse('Push clear: no board is loaded; nothing moved');
  const slides: Array<{ hand: Hand; slideMm: [number, number] }> = [];
  for (const hand of hands) {
    const solve = pushClearSolveOf(state, board, hand);
    if (solve.kind === 'refused') return refuse(`Push clear, ${hand} hand: ${solve.why}`);
    if (solve.kind === 'clear') {
      return refuse(`Push clear, ${hand} hand: the pose's own test reads the cluster clear of every finger key as it stands; nothing moved`);
    }
    slides.push({ hand, slideMm: solve.slideMm });
  }
  let deltas = state.thumbSwitchDeltas;
  for (const { hand, slideMm } of slides) {
    const target: ThumbAdjustTarget = { boardId: board.id, kind: 'cluster', side: hand };
    deltas = writeThumbDelta(deltas, target, composeMove(readThumbDelta(deltas, target), { offsetX: slideMm[0], offsetY: slideMm[1] }));
  }
  usePushClearStore.setState({ refusal: null });
  state.updateParams({ thumbSwitchDeltas: deltas });
  return null;
}

/** The last Push clear's refusal on the shown board while the moves it read stand, followed: the words for a card
 * whose hands are `hands` (null: none for it). */
export function usePushClearRefusal(): (hands: readonly Hand[]) => string | null {
  const refusal = usePushClearStore((s) => s.refusal);
  const standing = useKeyboardStore((s) => refusal !== null
    && s.thumbSwitchDeltas === refusal.thumbSwitchDeltas && s.boardThumbMoves === refusal.boardThumbMoves);
  const shown = standing && refusal !== null && resolveLoadedBoard()?.id === refusal.boardId ? refusal : null;
  return (hands) => (shown && sameHands(shown.hands, hands) ? shown.message : null);
}
