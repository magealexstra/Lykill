/**
 * useEnclosureGeometries.fastenerPublish.ts -- what a flat half publishes about its screw holes for the other half and
 * for the gizmos. Each half solves its own screws on its own outline (`useEnclosureGeometries.sideBuilder.read.ts`,
 * `planMetHalf`); the halves share only their floor.
 *   - THE KEEP-OUT CHECK AND THE MEET AGAIN (`useEnclosureGeometries.boardScrews.hook.ts`): each half publishes the
 *     keep-out raise its own screws' bosses ask on its met floor, and its need for a meet again (`flatScrewShort{Side}`),
 *     and reads the other half's, so both halves decide the meet again on the same two values.
 *   - THE KEY: each is published under the key of the board, every setting both halves are given, the growth and the
 *     placement (`useEnclosureGeometries.fasteners.hook.ts`), with the two halves' needs of its meet (`boardScrewsKey`),
 *     and read only under the reader's own: a half never decides its floor on another board's, setting's or meet's
 *     check. A half whose key's check from the other half is not in builds nothing meanwhile (the case on screen stays).
 *   - THE FAILURES: a half whose plan threw publishes the failure under the key in its check's place; the other half,
 *     whose floor is met with it, is then not built and names why, in the collisions bar.
 *   - THE LAYOUT: each half publishes its anchors, defaults and boss sizes for the two gizmos.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { useGeometryStore, type FlatScrewShort } from '@/stores/geometryStore';
import type { SideEnclosureResult } from './useEnclosureGeometries.sideBuilder';

/** Why a half cannot be built when the other half, whose floor it is met with, could not make its plan. */
export const BLOCKED_BY_RIGHT = "its floor is met with the right half's, and the right half's walls failed to build";
export const BLOCKED_BY_LEFT = "its floor is met with the left half's, and the left half's walls failed to build";

/** The key the halves' checks are made under: the halves' own key (`carryKey`) and the two halves' needs of the meet,
 * the left's first. */
export const boardScrewsKey = (halvesKey: string, leftNeedMm: number, rightNeedMm: number): string =>
  `${halvesKey}|needs:${leftNeedMm},${rightNeedMm}`;

/** A half's keep-out check of its first plan, as it publishes it: the value, or why it has none. */
export type BoardScrewShort = Omit<FlatScrewShort, 'key'> | { failure: string };

/** The check of a half the board does not mount: no raise, no need. */
const NO_OTHER_SHORT: BoardScrewShort = { shortMm: 0, needMm: 0 };

/**
 * Publishes the half's keep-out check of its first plan under `key` (`null`: nothing for the key: the half's input is
 * held, or the board is still loading), and reads the other half's for the same key. `null`: the other half's is not
 * in yet. A board with no other half (`hasOtherHalf` false) has a fixed check of 0 mm, and nothing to wait for.
 */
export function useBoardScrewShorts(
  side: 'left' | 'right', key: string | null, own: BoardScrewShort | null, hasOtherHalf: boolean,
): BoardScrewShort | null {
  const ownKey = own ? JSON.stringify(own) : null;
  useEffect(() => {
    if (key === null || own === null) return;
    const value = { key, ...own };
    useGeometryStore.setState(side === 'right' ? { flatScrewShortRight: value } : { flatScrewShortLeft: value });
    // `ownKey` is the value identity of `own`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, key, ownKey]);
  const other = useGeometryStore((st) => (side === 'right' ? st.flatScrewShortLeft : st.flatScrewShortRight));
  if (!hasOtherHalf) return NO_OTHER_SHORT;
  if (key === null || !other || other.key !== key) return null;
  if ('failure' in other) return { failure: other.failure };
  return { shortMm: other.shortMm, needMm: other.needMm };
}

/** Publishes the half's screw layout for the gizmos, keyed on the layout itself, so an unchanged build does not write
 * the store. */
export function usePublishHalfLayout(side: 'left' | 'right', enclosure: SideEnclosureResult): void {
  const layoutKey = JSON.stringify(enclosure.fastenerLayout);
  useEffect(() => {
    const layout = enclosure.fastenerLayout;
    useGeometryStore.setState(side === 'right' ? { fastenerLayoutRight: layout } : { fastenerLayoutLeft: layout });
    // `layoutKey` is the value identity of the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, layoutKey]);
}
