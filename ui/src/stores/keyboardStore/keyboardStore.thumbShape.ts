/**
 * A hand-wired board's own welled thumb cluster shape in the store: the setter, the add's write, and the shown
 * cluster shape that Save As Thumb Cluster reads.
 *
 * `boardThumbShapes[boardId][hand]` is the working copy of the board file's `thumbShape` block. The welled
 * cluster is placed from it (`resolveShownBoard` lays it on the shown board); a flat edit never touches it and
 * nothing here writes the flat layout. The geometry is in `fingerColumnKinematics.thumbOwnShape.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';
import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import { ownThumbShapeWithKeys, shownThumbShapeOf } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbOwnShape';
import { thumbClusterSeatOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { welledThumbShapeOf, withWelledThumbShape } from '@/types/lykillBoard.welled';
import { swappedThumbKeyId } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap';
import { resolveShownThumbCluster } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { resolveLoadedBoard, resolveShownBoard } from './keyboardStore.offPcbSwitches';
import { posedThumbDeltasOf, withThumbMovesChanged, withoutThumbSwitches } from './keyboardStore.thumbMoves';
import { useBoardStore } from '@/stores/boardStore';
import { KEY_MOVE_FIELDS } from './selectionActions/selectionActions.boardAdjustments';
import type { ThumbClusterShape } from '@/types/thumbCluster.shape';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { LykillThumbShape, LykillThumbShapes } from '@/types/lykillBoard.welledLayout';

const HANDS: readonly LykillHand[] = ['left', 'right'];

/** `shapes` with `hand` set to `shape` (removed for null). */
function withHandShape(shapes: LykillThumbShapes | undefined, hand: LykillHand, shape: LykillThumbShape | null): LykillThumbShapes {
  const next = { ...shapes };
  if (shape) next[hand] = shape;
  else delete next[hand];
  return next;
}

/** The hand whose assigned thumbs include `keyId` on the shown board. */
const handOfThumb = (board: LykillBoard, keyId: string): LykillHand | undefined =>
  HANDS.find((h) => board.assignment?.hands[h]?.thumbs.includes(keyId));

/** The per-key adjustments the shape reads, off the store (the posed thumb moves, then `keyOverrides`). */
const adjustmentsOf = (state: KeyboardState) =>
  [posedThumbDeltasOf(state)[useBoardStore.getState().activeBoardId ?? '']?.switches, state.keyOverrides] as const;

/** The per-key welled moves of `ids` (the board's and the user's, and their key moves) gone: the place now held in the shape is where each key sits. */
function movesBakedInto(
  state: KeyboardState, boardId: string, ids: readonly string[],
): Pick<Partial<KeyboardState>, 'keyOverrides' | 'thumbSwitchDeltas' | 'boardThumbMoves'> {
  const keyOverrides = { ...state.keyOverrides };
  for (const id of ids) {
    const current = keyOverrides[id];
    if (!current) continue;
    const rest: KeyOverride = { ...current };
    for (const field of KEY_MOVE_FIELDS) delete rest[field];
    keyOverrides[id] = rest;
  }
  return { ...withThumbMovesChanged(state, boardId, withoutThumbSwitches(ids), withoutThumbSwitches(ids)), keyOverrides };
}

/**
 * What an add of thumb keys (`ids`, the new switches) writes: `state` is the store as the add leaves it. A new key
 * carries no move: the well stands it in its ghost cell, read live from the keys around it
 * (`boardWellPose.thumbShape.ts`). On a hand whose cluster the board holds a shape for (not a swapped-in cluster, whose
 * shape is a file) the key is also held in the shape as a member of its own, at the place the cluster as shown puts it,
 * so a Save writes it there; while it is a key the user added the well reads its ghost cell, not that place. Null when
 * no added key is a thumb key on such a hand.
 */
export function thumbShapeWritesForAdd(
  state: KeyboardState, ids: readonly string[],
): Pick<Partial<KeyboardState>, 'boardThumbShapes' | 'keyOverrides' | 'thumbSwitchDeltas' | 'boardThumbMoves'> | null {
  const loaded = resolveLoadedBoard();
  if (!loaded) return null;
  const shown = resolveShownBoard(state, loaded);
  const switchOf = new Map(shown.switches.map((s) => [s.id, s]));
  const byHand = new Map<LykillHand, string[]>();
  for (const id of ids) {
    const hand = handOfThumb(shown, id);
    if (hand) byHand.set(hand, [...(byHand.get(hand) ?? []), id]);
  }
  if (byHand.size === 0) return null;
  let shapes = state.boardThumbShapes[loaded.id] ?? welledThumbShapeOf(loaded) ?? {};
  const held: string[] = [];
  for (const [hand, handIds] of byHand) {
    const base = shapes[hand];
    const swapped = (shown.assignment?.hands[hand]?.thumbs ?? []).some((id) => {
      const sw = switchOf.get(id);
      return sw ? thumbClusterSeatOf(sw) !== undefined : false;
    });
    if (!base || swapped) continue;
    const baked = shownThumbShapeOf(withWelledThumbShape(shown, { ...welledThumbShapeOf(shown), [hand]: base }), hand,
      [...adjustmentsOf(state)], base.primaryKeyId);
    if (!baked) continue;
    shapes = withHandShape(shapes, hand, ownThumbShapeWithKeys(base, baked, handIds));
    held.push(...handIds);
  }
  return held.length > 0
    ? { boardThumbShapes: { ...state.boardThumbShapes, [loaded.id]: shapes }, ...movesBakedInto(state, loaded.id, held) }
    : null;
}

/**
 * `hand`'s thumb cluster as SHOWN, base shape and per-key adjustments baked (the board's own or a swapped
 * cluster), in the hand's primary's frame. Key ids: a swapped cluster's are the cluster file's own key ids; the
 * board's own are its switch ids.
 */
export function selectShownThumbShape(state: KeyboardState, hand: LykillHand): ThumbClusterShape | undefined {
  const loaded = resolveLoadedBoard();
  if (!loaded) return undefined;
  const shape = shownThumbShapeOf(resolveShownBoard(state, loaded), hand, [...adjustmentsOf(state)]);
  const shown = resolveShownThumbCluster(state);
  if (!shape || !shown?.hands[hand]) return shape;
  const ownId = (id: string): string => {
    const k = shown.hands[hand]!.keys.find((c) => swappedThumbKeyId(hand, shown.id, c.keyId) === id);
    return k ? k.keyId : id;
  };
  return { ...shape, primaryKeyId: ownId(shape.primaryKeyId), keys: shape.keys.map((k) => ({ ...k, keyId: ownId(k.keyId) })) };
}

export interface ThumbShapeActions {
  setBoardThumbShape: KeyboardState['setBoardThumbShape'];
}

export function createThumbShapeActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
): ThumbShapeActions {
  return {
    setBoardThumbShape: (boardId, hand, shape) => {
      const all = get().boardThumbShapes;
      set({ boardThumbShapes: { ...all, [boardId]: withHandShape(all[boardId], hand, shape) } });
    },
  };
}
