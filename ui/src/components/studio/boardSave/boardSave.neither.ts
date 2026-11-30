/**
 * boardSave.neither -- THE NEITHER KEYS' PLACES a Save writes (`lykillBoard.neither.ts`).
 *
 * A SAVE reads each neither key of the assignment it writes off the welled pose as the user sees it, untented (every
 * move laid on: the user's own move of the key), and writes its place on
 * its hand's anchor (`placeOnAnchor`), stamped with that anchor (`neitherPlacesToSave`). The key's move then leaves the
 * welled adjustments: the place holds it. So the Save writes every neither key in the place form, whatever form its file
 * had, and the board draws where it did; the places go into the active hand's set. A key the pose does not give (a
 * deleted key) keeps the place its file carried; the file's places are the ones the chain gives the hand in use
 * (`resolvedHandSetOf`: its own set's, its size's, the board's default). A board the app never poses welled keeps those
 * places as they are.
 *
 * A LOAD holds each place under the stamp of the set that gave it (`boardSave.stampHold.ts`). A file never carries a
 * neither key's move (the loader refuses one); a neither key with no place stands on the facing-edge seat until its
 * place is written.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillNeitherPlace, NeitherPlace } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { KeyNode } from '@/types/keyboardTypes';
import { handSetIdOf, resolvedHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { stampOf } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { placeOnAnchor } from '@/components/viewport/boardWellPose/boardWellPose.neitherPlace';
import { welledNodesOf } from './boardSave.riderMoves';
import type { SavedNeitherPlace } from './boardSave.request';

const RAD = Math.PI / 180;

/** A place rounded as a stamp is (0.0001 mm and degree). */
const roundedPlace = (p: NeitherPlace): NeitherPlace => stampOf(p.position, [p.rotationDeg[0] * RAD, p.rotationDeg[1] * RAD, p.rotationDeg[2] * RAD]);

/** The untented welled pose of `board` under `state`, as a Save reads it (no PCB drawn: a welled place is laid where none is). */
export const untentedNodes = (state: KeyboardState, board: LykillBoard): KeyNode[] => welledNodesOf({ ...state, useStandardPcb: false }, board, false);

/** Where `node` (an untented welled key) stands on its hand's anchor, rounded as a stamp is; `null` for a key the pose
 * gives no anchor. */
export function placeOnHandAnchor(node: KeyNode): NeitherPlace | null {
  const anchor = node.handAnchor?.untented;
  return anchor ? roundedPlace(placeOnAnchor(anchor, node)) : null;
}

/** The neither places the file gives `board` under the hand in use: each the first set of the chain that holds it gave
 * (`resolveHandSet`: the hand's own set, its size's, the board's default). */
function fileNeitherPlacesOf(state: KeyboardState, board: LykillBoard): Record<string, LykillNeitherPlace> {
  return Object.fromEntries(Object.entries(resolvedHandSetOf(board, handSetIdOf(state)).neitherPlaces).map(([id, pick]) => [id, pick.value]));
}

/** True when `board` is ever posed welled (a well refusal is the caller's to read). */
type PosedWelled = (state: KeyboardState, board: LykillBoard) => boolean;

/**
 * The neither places a Save of `board` writes (see the file's head), for the neither keys `neither` (the assignment the
 * Save writes), with their stamps when `stamped` (a Save and an export; the unsaved reader reads the places alone).
 */
export function neitherPlacesToSave(
  state: KeyboardState, board: LykillBoard, neither: ReadonlySet<string>, stamped: boolean, posedWelled: PosedWelled,
): Record<string, SavedNeitherPlace> {
  const file = fileNeitherPlacesOf(state, board);
  const kept = (id: string): SavedNeitherPlace | undefined => {
    const p = file[id];
    if (!p) return undefined;
    return stamped ? { position: p.position, rotationDeg: p.rotationDeg, stamp: p.stamp } : { position: p.position, rotationDeg: p.rotationDeg };
  };
  const out: Record<string, SavedNeitherPlace> = {};
  if (!posedWelled(state, board) || neither.size === 0) {
    for (const id of Object.keys(file)) {
      const p = kept(id);
      if (p) out[id] = p;
    }
    return out;
  }
  const byId = new Map(untentedNodes(state, board).map((n) => [n.keyId, n]));
  for (const id of neither) {
    const node = byId.get(id);
    const anchor = node?.handAnchor?.untented;
    if (node && anchor) {
      const place = roundedPlace(placeOnAnchor(anchor, node));
      out[id] = stamped ? { ...place, stamp: stampOf(anchor.position, anchor.rotation) } : place;
      continue;
    }
    const p = kept(id);
    if (p) out[id] = p;
  }
  return out;
}
