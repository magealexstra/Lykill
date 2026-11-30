/**
 * What the preset dropdown lists: a board id, a loaded board file, or a thumb cluster file.
 * A cluster entry carries its file and the hand its picture shows; its badges are read from the file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { ThumbClusterFile, ThumbClusterHandSide } from '@/types/thumbCluster';
import { useBoardStore } from '@/stores/boardStore';
import { type BoardBadge, boardListingOf, clusterBadges, generateBadges } from './boardBadges';

/** One thumb cluster as a dropdown entry. */
export interface PresetClusterItem {
  kind: 'cluster';
  file: ThumbClusterFile;
  /** The hand the entry's picture and key count show. */
  hand: ThumbClusterHandSide;
  /** Every key of the hand is level with no tilt. */
  isFlat: boolean;
}

export type PresetDropdownItem = string | LykillBoard | PresetClusterItem;

export const isPresetClusterItem = (item: unknown): item is PresetClusterItem =>
  typeof item === 'object' && item !== null && (item as { kind?: unknown }).kind === 'cluster';

export const presetItemId = (item: PresetDropdownItem): string =>
  typeof item === 'string' ? item : isPresetClusterItem(item) ? item.file.id : item.id;

/**
 * The badges of any dropdown entry, the one source of its row and of its filters: a cluster entry's from its file, a
 * board file's from the generator, a board id's from the loaded board of that id, else from the board index's listing
 * (a listed board that is not loaded has only its name, type, category, key and thumb counts and project).
 */
export function presetItemBadges(item: PresetDropdownItem): BoardBadge[] {
  if (isPresetClusterItem(item)) {
    return clusterBadges({
      name: item.file.name,
      keyCount: item.file.hands[item.hand]?.keys.length ?? 0,
      isFlat: item.isFlat,
    });
  }
  if (typeof item !== 'string') return generateBadges(item);
  const id = item.trim();
  const loaded = useBoardStore.getState().boards[id];
  if (loaded) return generateBadges(loaded);
  const listing = boardListingOf(id);
  if (!listing) throw new Error(`Board "${id}" is neither loaded nor in the board index.`);
  return generateBadges(listing);
}
