/**
 * selectionActions.mirror -- the Both-halves rule: which keys a write also makes on the other half (whatever a move
 * makes is made across both halves unless one half alone is selected). The twin of a key is the one pairing rule
 * (`mirrorPartnerOf`); the value the twin takes is the writer's (`groupMoveWrites`: the quaternion reflection).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from '../types';
import { resolveLoadedBoard, getEffectiveSwitches, bothHalvesInScope } from '../keyboardStore.offPcbSwitches';
import type { ThumbAdjustTarget } from './selectionActions.thumbDeltas';
import { mirrorPartnerOf } from './selectionActions.mirrorPair';

/** The key last reported as having no twin, so a drag (one write per frame) or a run of nudges reports it once. */
let lastUnpairedKeyId: string | null = null;

/** Says on the console (the surface a refused mirror add uses) that a Both-halves move reached no twin: it is made on its own half only. */
function reportUnpaired(keyId: string): void {
  if (lastUnpairedKeyId === keyId) return;
  lastUnpairedKeyId = keyId;
  console.warn(`[selectionActions] no mirror key for ${keyId}: moved on its half only`);
}

/**
 * The twins a write also makes under the Both half selector: for each of `ids` its twin on the other half
 * (`mirrorPartnerOf` over the board's keys), none of them in `ids` already, as `[id, twin]` pairs. Empty with one
 * half selected, on a one-body board, with no board loaded, or when no key has a twin. A group move reads the pairs,
 * so a selected key whose twin is selected too moves with the group and is not mirrored.
 */
export function mirrorKeyPairs(state: KeyboardState, ids: readonly string[]): [string, string][] {
  const board = resolveLoadedBoard();
  if (!board || !bothHalvesInScope(state, board)) return [];
  const all = getEffectiveSwitches(state, board);
  const own = new Set(ids);
  const seen = new Set<string>();
  const pairs: [string, string][] = [];
  for (const id of ids) {
    const mirror = mirrorPartnerOf(id, all)?.id;
    if (!mirror) reportUnpaired(id);
    if (mirror && !own.has(mirror) && !seen.has(mirror)) {
      seen.add(mirror);
      pairs.push([id, mirror]);
    }
  }
  return pairs;
}

/**
 * The thumb target that mirrors `target` under the Both half selector: the other half's thumb cluster, or
 * the thumb key that is its twin (`mirrorPartnerOf`). Null with one half selected, on a one-body board, or
 * when the key has no twin (said once on the console).
 */
export function mirrorThumbTarget(state: KeyboardState, target: ThumbAdjustTarget): ThumbAdjustTarget | null {
  const board = resolveLoadedBoard();
  if (!board || !bothHalvesInScope(state, board)) return null;
  const side = target.side === 'left' ? 'right' : 'left';
  if (target.kind === 'cluster') return { boardId: target.boardId, kind: 'cluster', side };
  const key = mirrorPartnerOf(target.switchId, getEffectiveSwitches(state, board), { thumbOnly: true });
  if (!key) reportUnpaired(target.switchId);
  return key ? { boardId: target.boardId, kind: 'switch', switchId: key.id, side } : null;
}
