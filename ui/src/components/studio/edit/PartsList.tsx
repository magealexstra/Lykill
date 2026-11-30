/**
 * PartsList -- THE ONE LIST OF PARTS WITH A SELECT: a row per part (its name on its half, the half where the list spans
 * both, "not seated" where its half has no drawn pose) and a Select that hands the part to the DOF card
 * (`selectPart`, by id: it needs no drawn body). The mark card lists the parts standing on its mark (`PartsOnMark`); the
 * Edit menu's parts card (`PartsList.card.tsx`) lists every part the board carries.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Crosshair } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import { usePartSeatPose } from '@/components/viewport/mountToWall';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partsOnMark } from '@/stores/keyboardStore/keyboardStore.markNames.uses';
import { partNameOn } from '@/data/wallPartKinds';
import { TONE_BORDER, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';

/** One part of the list on the half it is listed for. */
export interface ListedPart {
  part: PartInstance;
  side: HalfSide;
}

/** What a list's header (i) says. */
export interface PartsListInfo {
  title: string;
  content: string;
}

interface PartsListProps {
  title: string;
  info?: PartsListInfo;
  rows: readonly ListedPart[];
  /** The half's name on each row (a list that spans both halves). */
  showHalf?: boolean;
  /** The face the part mounts on, after its name. */
  showFace?: boolean;
}

const PartRow: React.FC<{ row: ListedPart; showHalf: boolean; showFace: boolean }> = ({ row, showHalf, showFace }) => {
  const { part, side } = row;
  const parts = useKeyboardStore((s) => s.parts);
  const selectPart = useKeyboardStore((s) => s.selectPart);
  const seated = usePartSeatPose(part.id, side) !== null;
  const face = showFace ? ` (${part.mount === 'bottom' ? 'underside' : 'top'})` : '';
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-pastel break-all">
        {`${showHalf ? `${side === 'left' ? 'Left' : 'Right'}: ` : ''}${partNameOn(parts, part.id, side)}${face}`}
        {!seated && <span className={`ml-1 ${TONE_TEXT.coral}`}>not seated</span>}
      </span>
      <button
        type="button"
        onClick={() => selectPart({ id: part.id, side })}
        title={__LYKILL_SITE__ ? 'Select the part: the DOF card moves it, and Export board file carries its pose' : 'Select the part: the DOF card moves it, and the header\'s Save writes its pose'}
        className={`py-1 px-2 rounded-md bg-forest ${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt} ${TONE_TEXT.cobalt} font-mono text-2xs transition flex items-center gap-1`}
      >
        <Crosshair className="w-3 h-3" />
        <span>Select</span>
      </button>
    </div>
  );
};

/** `rows`, each with its select; nothing for an empty list. */
export const PartsList: React.FC<PartsListProps> = ({ title, info, rows, showHalf = false, showFace = false }) => {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-wool/70 font-bold">
        <span>{title}</span>
        {info && <InfoPopover title={info.title} content={info.content} />}
      </div>
      {rows.map((row) => <PartRow key={`${row.side}:${row.part.id}`} row={row} showHalf={showHalf} showFace={showFace} />)}
    </div>
  );
};

/** The parts standing on `zone`, each with its face and a select that hands it to the DOF card. */
export const PartsOnMark: React.FC<{ zone: PcbZone }> = ({ zone }) => {
  const parts = useKeyboardStore((s) => s.parts);
  const hand: HalfSide = zone.side === 'right' ? 'right' : 'left';
  const rows = partsOnMark(parts, zone).map((part) => ({ part, side: hand }));
  return <PartsList title="Parts on it" rows={rows} showFace />;
};
