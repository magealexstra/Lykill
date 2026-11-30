/**
 * The Arc and Splay section of the Ergonomics card's Columns: two sliders for the arc of one column, the near rows' and
 * the far rows', -10 to +10 degrees per row step in whole degrees, and a third for its splay, -10 to +10 in half degrees,
 * each written to the column's finger (`fingerArcOffsetDeg`, `fingerSplayDeg`). An extended column always takes its
 * finger's arc, so its arc sliders are its finger's, named so; an unlinked one writes its own splay
 * (`extendedSplayDeg`, started from its finger's where it has none). Above them
 * a chip per finger column the open board has, each showing the degrees per row that column's rows now turn
 * (`columnArcDegPerRow`, read from the keys as the well placed them). The chip lit is the column the sliders set: picked
 * by a click, or by the column selection tool, which picks the selected key's column. The three sliders are the
 * picked column's, each marked at the value the card's Reset returns it to (`resetTo`, the profile's arcs and splays):
 * the splay mark read as the slider reads its value (`columnSplayDeg`), so an unlinked extended column's is its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import { extendedColumnN, type AnatomicalColumnType, type ExtendedColumnCode } from '@/types/keyboardTypes.anatomicalColumn';
import { chainOrder } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { ARC_OFFSET_SIDES, SKRA_ARC_OFFSET_RANGE_DEG, SKRA_SPLAY_RANGE_DEG, SKRA_SPLAY_STEP_DEG, type ArcOffsetDeg } from '@/types/lykillSkra';
import type { FingerKey } from '@/data/handKinematics';
import type { SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import {
  columnArcDegPerRow, columnSplayDeg, isUnlinkedExtended,
} from '@/components/viewport/boardWellPose';
import { anatomicalColumnFamily } from '@/components/viewport/fingerColumnTypes';
import { useLivePoseSource } from '@/components/viewport/validation/poseReadout';
import type { HandKnobFields } from '@/stores/keyboardStore/keyboardStore.poseDefaults';

const ARC_INFO =
  'How much each row of a column turns toward the hand, from the home key outward, in degrees per row, and how far the whole column is turned about its home key as seen from above. The two arc sliders offset the picked column from its finger\'s own curve in whole degrees, one for the rows nearer you than the home key and one for the rows further away: positive curls the rows more, negative flattens them, never below a flat column, and the home key stays where it is. The splay slider turns the picked column about its home key. An extended column always takes its finger\'s arc, so its arc sliders set its finger\'s; a linked one takes its finger\'s splay too, an unlinked one (its fingertip dot unlinked) has its own splay, starting from its finger\'s. Each chip reads its column\'s degrees per row as the well places it now; a click or the column selection tool picks the column.';
const SPLAY_INFO =
  'Turns the whole picked column about its home key, in half degrees, as seen from above: positive swings its far rows away from the pointer side (toward the pinky side of the hand) and its near rows the other way, negative the reverse, and the home key stays where it is. Under Edge Meet an extended column meets the column beside it where that column now stands; an unlinked one\'s own splay then turns it further by its difference from its finger\'s. The mark is the profile\'s splay for the column, the value Reset returns it to.';
const ARC_SIDE_INFO: Record<keyof ArcOffsetDeg, string> = {
  near: 'Added to every row step from the home key toward you, in degrees: 0 leaves the finger\'s own curve, negative flattens those rows (never below flat), positive curls them more. The mark is the profile\'s offset, the value Reset returns it to.',
  far: 'Added to every row step from the home key away from you, in degrees: 0 leaves the finger\'s own curve, negative flattens those rows (never below flat), positive curls them more. The mark is the profile\'s offset, the value Reset returns it to.',
};
const SIDE_LABEL: Record<keyof ArcOffsetDeg, string> = { near: 'Near', far: 'Far' };

/** A finger column the open board has: its name, its chip label and the degrees per row its keys read. */
interface ArcColumn {
  id: AnatomicalColumnType;
  label: string;
  finger: FingerKey;
  degPerRow: number | null;
}

const FINGER_LABEL: Record<FingerKey, string> = { pinky: 'Pinky', ring: 'Ring', middle: 'Middle', pointer: 'Pointer' };

/** The chip label of a column: a finger's name, or an extended column's number after it, and the column's code
 * beside it ("Pinky (pi)", "Ext Pinky 1 (xpi)"). */
const labelOf = (id: AnatomicalColumnType, finger: FingerKey): string => {
  const n = extendedColumnN(id);
  return `${n === 0 ? FINGER_LABEL[finger] : `Ext ${FINGER_LABEL[finger]} ${n}`} (${id})`;
};

/** The order across the hand: the extended pinky columns outermost, then pinky to pointer, the extended pointer
 * columns last (`chainOrder`). */
const orderOf = (id: AnatomicalColumnType): number => chainOrder(id) ?? 0;

/** The finger columns of the nodes' first drawn hand (the two halves mirror), each with its degrees per row. */
const arcColumnsOf = (nodes: ReadonlyArray<KeyNode>): ArcColumn[] => {
  const fingerKeys = nodes.filter((n) => !n.isThumb && n.anatomicalCol !== undefined);
  const side = fingerKeys[0]?.side;
  const byColumn = new Map<AnatomicalColumnType, KeyNode[]>();
  for (const node of fingerKeys) {
    if (node.side !== side || node.anatomicalCol === undefined) continue;
    byColumn.set(node.anatomicalCol, [...(byColumn.get(node.anatomicalCol) ?? []), node]);
  }
  return [...byColumn.entries()]
    .map(([id, keys]): ArcColumn => {
      const finger = anatomicalColumnFamily(id) as FingerKey;
      return { id, label: labelOf(id, finger), finger, degPerRow: columnArcDegPerRow(keys) };
    })
    .sort((a, b) => orderOf(a.id) - orderOf(b.id));
};

/** `resetTo`: the values the sliders are marked at. */
export const ColumnArc: React.FC<{ resetTo: HandKnobFields }> = ({ resetTo }) => {
  const {
    arcOffsets, splays, extendedSplays, tipOffsets, selectedKeyId, selectionScope, updateParams,
  } = useKeyboardStore(
    useShallow((s) => ({
      arcOffsets: s.fingerArcOffsetDeg,
      splays: s.fingerSplayDeg,
      extendedSplays: s.extendedSplayDeg,
      tipOffsets: s.tipOffsets,
      selectedKeyId: s.selectedKeyId,
      selectionScope: s.selectionScope,
      updateParams: s.updateParams,
    })),
  );
  const nodes = useLivePoseSource()?.nodes;
  const columns = useMemo(() => arcColumnsOf(nodes ?? []), [nodes]);

  // The column selection tool picks the chip of the selected key's column.
  const selectedColumn = selectionScope === 'column' && selectedKeyId !== null
    ? nodes?.find((n) => n.keyId === selectedKeyId)?.anatomicalCol
    : undefined;
  const [picked, setPicked] = useState<AnatomicalColumnType | null>(null);
  const [seenSelectedColumn, setSeenSelectedColumn] = useState<AnatomicalColumnType | undefined>(selectedColumn);
  if (selectedColumn !== seenSelectedColumn) {
    setSeenSelectedColumn(selectedColumn);
    if (selectedColumn !== undefined) setPicked(selectedColumn);
  }

  const active = columns.find((c) => c.id === picked) ?? columns[0];
  // A board with no finger columns drawn has no arc to set.
  if (!active) return null;

  const range = SKRA_ARC_OFFSET_RANGE_DEG;
  // Every column's arc is its finger's, an extended column's too: its sliders set the finger's and say so.
  const pair = arcOffsets[active.finger];
  const arcLabel = extendedColumnN(active.id) > 0 ? FINGER_LABEL[active.finger] : active.label;
  const write = (side: keyof ArcOffsetDeg, deg: number): void => {
    updateParams({ fingerArcOffsetDeg: { ...arcOffsets, [active.finger]: { ...pair, [side]: deg } } });
  };
  // An unlinked extended column writes its own splay; any other column its finger's.
  const ownColumn = isUnlinkedExtended(tipOffsets, active.id) ? (active.id as ExtendedColumnCode) : undefined;
  const splayRange = SKRA_SPLAY_RANGE_DEG;
  const splayDeg = columnSplayDeg({ fingerSplayDeg: splays, extendedSplayDeg: extendedSplays, tipOffsets }, active.finger, active.id);
  // Reset leaves the tip offsets, so the column links as it does now.
  const declaredSplayDeg = columnSplayDeg(
    { fingerSplayDeg: resetTo.fingerSplayDeg, extendedSplayDeg: resetTo.extendedSplayDeg, tipOffsets }, active.finger, active.id,
  );
  const writeSplay = (deg: number): void => {
    updateParams(ownColumn
      ? { extendedSplayDeg: { ...extendedSplays, [ownColumn]: deg } }
      : { fingerSplayDeg: { ...splays, [active.finger]: deg } });
  };
  const splaySlider: SliderCardSlider = {
    id: 'splay', label: `${active.label} Splay`, value: splayDeg, min: splayRange.min, max: splayRange.max,
    step: SKRA_SPLAY_STEP_DEG, unit: 'deg', decimals: 1, declared: declaredSplayDeg, fillOrigin: 'center',
    info: { title: 'Splay', content: SPLAY_INFO },
    onChange: writeSplay,
  };
  return (
    <SliderCardSection title="Arc and Splay" info={ARC_INFO} colorTheme="amethyst">
      <div role="radiogroup" aria-label="Column" className="flex flex-wrap items-stretch gap-1">
        {columns.map((column) => {
          const chosen = column.id === active.id;
          return (
            <button
              key={column.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => setPicked(column.id)}
              className={`flex flex-col items-center px-2 py-1 rounded bg-forest text-2xs font-mono transition cursor-pointer ${
                chosen ? `${TONE_SELECTED.amethyst} ${TONE_TEXT.amethyst} font-bold shadow-sm` : TONE_OPTION.amethyst
              }`}
            >
              <span>{column.label}</span>
              <span className="font-normal text-wool/80">{column.degPerRow === null ? '--' : `${column.degPerRow.toFixed(1)} deg`}</span>
            </button>
          );
        })}
      </div>
      <SliderCardSliders
        colorTheme="amethyst"
        sliders={[...ARC_OFFSET_SIDES.map((side) => ({
          id: `arc-${side}`, label: `${arcLabel} ${SIDE_LABEL[side]} Arc`, value: pair[side], min: range.min, max: range.max,
          step: 1, unit: 'deg', decimals: 0, declared: resetTo.fingerArcOffsetDeg[active.finger][side], fillOrigin: 'center' as const,
          info: { title: `${SIDE_LABEL[side]} Arc`, content: ARC_SIDE_INFO[side] },
          onChange: (deg: number) => write(side, deg),
        })), splaySlider]}
      />
    </SliderCardSection>
  );
};
