/**
 * The Thumb view's "Thumb Cluster" card, on the shared slider card (`common/SliderCard`): ONE dropdown of every cluster
 * available, each entry with its picture drawn from its file, and under it the Keys per Hand
 * slider, whose named stops (All and the counts some listed cluster has) filter the list.
 *
 * The groups are the board itself (a board has a name and a thumb cluster, so its own cluster is the entry
 * carrying the board's name, picked when nothing is swapped in), the built-in styles, then the saved files. On a
 * board shown flat only the flat clusters are offered. The pick sets the project setting `thumbClusterId`
 * (null is the board's own); the swap is applied where the layout is built (`viewport/thumbClusterSwap/thumbClusterSwap.view.ts`).
 *
 * Not drawn where a swap cannot apply: on a PCB build, on a board whose file sets its pose, and with no board loaded. On
 * a board with no assignment as shown (the file's, with the session's edit of it) it is drawn with the dropdown disabled
 * and the reason in the card's info. A swap the app refuses is named in the collisions bar (`withShownThumbCluster`'s
 * refusal), and the board shows its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { PresetSelectorDropdown, type DropdownOptionGroup } from '@/components/common/PresetSelectorDropdown';
import type { PresetClusterItem } from '@/components/common/presetItem';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { isThumbClusterFlat, listThumbClusters } from '@/data/thumbClusterLoader';
import { thumbClusterOfSetting, thumbClusterSwapContextOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import type { ThumbClusterFile } from '@/types/thumbCluster';
import { fileSetsPose } from '@/types/lykillBoard';

const DESCRIPTION =
  "Replaces this board's thumb keys with a " + (__LYKILL_SITE__ ? '' : 'saved ') + "thumb cluster, keeping the cluster's full shape. The board's "
  + "own entry, named for the board, keeps its thumb keys. The cluster's primary key goes on this board's primary "
  + "thumb key and its row runs along this board's thumb row, flat or welled; on a flat board only flat clusters are "
  + 'offered. The choice is saved with the project '
  + "and never changes the board file. Reset returns the board's own and the key count to All.";
const NO_ASSIGNMENT = 'This board has no finger assignment. Assign it with Homing in the Edit menu first.';

const KEY_COUNT_INFO =
  'Shows only the clusters with this many keys per hand. All lists every cluster. It filters the list; it does '
  + 'not change the board.';
const ALL = 'All';

/** A cluster file as a dropdown entry: the left hand's picture, else the right's. */
const itemOf = (file: ThumbClusterFile): PresetClusterItem => ({
  kind: 'cluster',
  file,
  hand: file.hands.left ? 'left' : 'right',
  isFlat: isThumbClusterFlat(file),
});

export const ThumbClusterCard: React.FC = () => {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const thumbClusterId = useKeyboardStore((s) => s.thumbClusterId);
  const setThumbClusterId = useKeyboardStore((s) => s.setThumbClusterId);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const isCustomErgoUnlocked = useKeyboardStore((s) => s.isCustomErgoUnlocked);
  const removedNativeSwitchIdsByBoard = useKeyboardStore((s) => s.removedNativeSwitchIdsByBoard);
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  // The key count chips filter the list; null is "All".
  const [countFilter, setCountFilter] = useState<number | null>(null);

  const ctx = thumbClusterSwapContextOf({
    ergonomicMode, useStandardPcb, isCustomErgoUnlocked, removedNativeSwitchIdsByBoard,
  }, activeBoard?.id ?? null);

  // A swap that cannot apply here: the card is not drawn.
  const cannotApply = !activeBoard || ctx.pcbRendered || activeBoard.sourceFormat === 'kicad' || fileSetsPose(activeBoard);
  const disabledReason = activeBoard && !cannotApply && shownAssignmentOf(assignmentEditsByBoard, activeBoard) === undefined ? NO_ASSIGNMENT : null;

  // Every cluster (flat ones only on a flat board), before the count filter.
  const listings = useMemo(
    () => listThumbClusters().filter((c) => !ctx.isFlat || c.isFlat),
    [ctx.isFlat],
  );

  const availableCounts = useMemo(
    () => new Set(listings.flatMap((c) => Object.values(c.keyCount))),
    [listings],
  );

  // The key counts the filter offers: All, then each count some listed cluster has. A held count no listed cluster has
  // (after a change of style) reads as All.
  const counts = useMemo(() => [...availableCounts].sort((x, y) => x - y), [availableCounts]);
  const activeCount = countFilter !== null && availableCounts.has(countFilter) ? countFilter : null;

  const groups = useMemo((): DropdownOptionGroup[] => {
    const shown = listings.filter((c) => activeCount === null || Object.values(c.keyCount).includes(activeCount));
    const itemsOf = (builtIn: boolean): PresetClusterItem[] => shown
      .filter((c) => c.builtIn === builtIn)
      .flatMap((c) => {
        const file = thumbClusterOfSetting(c.id);
        return file ? [itemOf(file)] : [];
      });
    return [
      ...(activeBoard ? [{ label: 'This Board', items: [activeBoard] }] : []),
      { label: 'Built-in Styles', items: itemsOf(true) },
      { label: __LYKILL_SITE__ ? 'Cluster Files' : 'Saved Files', items: itemsOf(false) },
    ];
  }, [listings, activeCount, activeBoard]);

  const swappedFile = disabledReason ? null : thumbClusterOfSetting(thumbClusterId);
  // The swapped-in cluster stays resolvable for the trigger's picture when the style or count filter hides it.
  const lookup = useMemo(
    () => [...(activeBoard ? [activeBoard] : []), ...(swappedFile ? [itemOf(swappedFile)] : [])],
    [activeBoard, swappedFile],
  );

  // The board's own is the entry named for the board; a cluster file is its own id.
  const value = !activeBoard ? '' : swappedFile ? swappedFile.id : activeBoard.id;

  const keyCountSlider: SliderCardSlider = {
    id: 'keyCount', label: 'Keys per Hand', value: activeCount === null ? 0 : 1 + counts.indexOf(activeCount), min: 0, max: counts.length, step: 1,
    declared: 0, stops: [ALL, ...counts.map(String)], info: { title: 'Keys per Hand', content: KEY_COUNT_INFO },
    onChange: (stop) => setCountFilter(stop < 1 ? null : counts[stop - 1] ?? null),
  };

  // The board's own cluster, the key count back to All.
  const resetCard = (): void => {
    setThumbClusterId(null);
    setCountFilter(null);
  };

  if (cannotApply) return null;

  return (
    <SliderCard
      title="Thumb Cluster"
      icon={Layers}
      info={{ content: disabledReason ?? DESCRIPTION }}
      colorTheme="amethyst"
      lead={
        <PresetSelectorDropdown
          tone="amethyst"
          id="thumb-cluster-file-selector"
          value={value}
          options={lookup}
          groups={groups}
          disabled={disabledReason !== null}
          onChange={(id) => setThumbClusterId(activeBoard && id === activeBoard.id ? null : id)}
          placeholder="No board loaded"
          triggerClassName="bg-forest text-pastel text-sm rounded-lg p-2"
        />
      }
      sliders={disabledReason === null && counts.length > 0 ? [keyCountSlider] : []}
      onReset={resetCard}
    />
  );
};
