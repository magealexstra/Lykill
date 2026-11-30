/**
 * The Thumb view of Custom's Flat and Welled levels: where a thumb cluster is saved from a board and swapped onto a
 * board.
 * - The Thumb Cluster card (the cluster dropdown with a picture per entry, the key count chips): the swap
 * - The Thumb Shape card (Suggest arrangement, the Thumb Row Step slider, Re-seed from flat)
 * - Save As Thumb Cluster, last: the board's thumb, as edited, saved as a cluster file the swap list offers; the
 *   repository version's alone (the card is its save, and the site version writes no file)
 *
 * A PCB board has no Thumb view: its thumb is its own, and Save As makes the hand-wired copy that has one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { ThumbClusterCard } from '../../thumb/ThumbClusterCard';
import { ThumbClusterSave } from '../../thumb/ThumbClusterSave';
import { ThumbShapeTools } from '../../thumb/ThumbShapeTools';

export const ThumbView: React.FC = () => (
  <>
    {/* The cluster file swapped in for a loaded hand-wired board's own thumb keys. */}
    <ThumbClusterCard />

    {/* The welled cluster's shape tools: Suggest arrangement, the row step, Re-seed from flat. */}
    <ThumbShapeTools />

    {/* The board's thumb, as edited, saved as a cluster file the cluster card lists: the last card. */}
    {!__LYKILL_SITE__ && <ThumbClusterSave />}
  </>
);
