/**
 * The Part Picker's grid cards from the state of each entry: a part's own card (a category chip's and the search's) and
 * a category's card in the All view (`PartPickerModal.tsx` computes the state of each entry).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { BOARD_PART_SPECS } from '@/data/wallPartKinds';
import type { PickerCategory, PickerEntry } from './partPicker.categories';
import type { PickerPart } from './partPicker.parts';
import { choosesMountings, type WallPickerGroup } from './partPicker.wallParts';
import type { WallPickerPart } from './partPicker.wallParts.types';
import { PickerCard } from './PartPickerModal.cards';

/** What the card of an entry shows and does, from the selection and the board. */
export interface EntryState {
  thumbPath: string;
  /** The card is lit: tapped, else (nothing tapped) the one the keys or the board hold. */
  selected: boolean;
  /** The card's part is tapped. */
  tapped: boolean;
  current: boolean;
  /** Why the card cannot be picked; null when it can. */
  reason: string | null;
  fits: boolean;
  onPick: () => void;
}

/** A part's own card: a category chip's, and the search's. */
export function entryCardOf(
  e: PickerEntry,
  keyState: (part: PickerPart) => EntryState,
  wallState: (group: WallPickerGroup) => EntryState & { part: WallPickerPart },
  pickVariant: (group: WallPickerGroup, id: string) => void,
): React.ReactElement {
  if (e.source === 'key') {
    const s = keyState(e.part);
    return <PickerCard key={e.id} name={e.name} thumbPath={s.thumbPath} selected={s.selected} current={s.current} reason={s.reason} fits={s.fits} onPick={s.onPick} />;
  }
  const g = e.group;
  const s = wallState(g);
  const mountings = choosesMountings(g);
  const several = g.parts.length > 1 && !mountings;
  return (
    <PickerCard
      key={e.id}
      name={several || mountings ? g.name : s.part.name}
      caption={BOARD_PART_SPECS[g.kind].name}
      thumbPath={s.thumbPath}
      selected={s.selected}
      current={s.current}
      reason={s.reason}
      fits={s.fits}
      onPick={s.onPick}
      variants={several ? g.parts.map((q) => ({ value: q.id, label: q.option.group?.variantLabel ?? q.name })) : undefined}
      variant={s.part.id}
      onVariant={(id) => pickVariant(g, id)}
    />
  );
}

/** A category's card in the All view: its image, and a dropdown of its parts that selects the part picked. */
export function categoryCardOf(
  c: PickerCategory,
  stateOf: (entry: PickerEntry) => EntryState,
  entryPick: Record<string, string>,
  pickEntry: (category: PickerCategory, id: string) => void,
): React.ReactElement {
  const states = c.entries.map((e) => ({ e, s: stateOf(e) }));
  const chosen = states.find(({ e }) => e.id === entryPick[c.id])
    ?? states.find(({ s }) => s.selected) ?? states.find(({ s }) => s.reason === null) ?? states[0];
  const several = states.length > 1;
  return (
    <PickerCard
      key={c.id}
      name={c.name}
      caption={several ? undefined : chosen.e.name}
      thumbPath={c.imagePath}
      selected={states.some(({ s }) => s.selected)}
      current={chosen.s.current}
      reason={chosen.s.reason}
      fits={chosen.s.fits}
      onPick={chosen.s.onPick}
      variants={several ? states.map(({ e, s }) => ({ value: e.id, label: e.name, disabled: s.reason !== null })) : undefined}
      variant={chosen.e.id}
      onVariant={(id) => pickEntry(c, id)}
      variantsLabel={`Part in ${c.name}`}
    />
  );
}
