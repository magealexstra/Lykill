/**
 * The Part Picker's drawn modal (`PartPickerModal.tsx` holds the state and hands it down): the header with its key
 * count and info popover, the held-parts line, the search field and chips, the cards, the info panel and strip, the
 * placement toggles, the corner selector and the foot with Cancel, the half selector, Add, Apply and Remove.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { Replace, Search } from 'lucide-react';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { InfoPopover } from '@/components/common/InfoPopover';
import { MixedTag } from '@/components/studio/edit/EditKeyTab.group';
import { TONE_BORDER, TONE_FRAME, TONE_HOVER, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { BOARD_PART_SPECS, partNameOn } from '@/data/wallPartKinds';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { PartComponents, PartInstance, PartMount } from '@/types/keyboardTypes.partSeat';
import type { PartBody } from '@/data/wallParts';
import { STANDARD_LABEL, STANDARD_ORDER, type PickerPart, type PickerSocket } from './partPicker.parts';
import { isWallCategory, type PickerCategory, type PickerEntry } from './partPicker.categories';
import type { PickerSelection, PickerSource } from './partPicker.selection';
import type { WallPartSelection } from './partPicker.wallParts';
import { faceLocked } from './partPicker.wallParts';
import type { PlacementView, WallPickerPart } from './partPicker.wallParts.types';
import type { CornerPick } from './partPicker.corner';
import type { SwitchFamily } from '@/types/keyboardTypes.catalogEnums';
import { INFO_TEXT, SOURCE_INFO_TEXT, WALL_INFO_TEXT } from './PartPickerModal.text';
import { CHIP_GROUP_CLASS, filterClass, ACTION_CLASS, CANCEL_CLASS, GRID_CLASS } from './PartPickerModal.cards';
import { HoleChipCard } from './PartPickerModal.hole';
import { InfoPanel, InfoStrip } from './PartPickerModal.info';
import { HalfSelector, PlacementToggles } from './PartPickerModal.placement';
import { CornerSelector } from './PartPickerModal.corner';

/** The picker wears the tool theme (`TOOL_THEME`): its frame the frame tone, Cancel, Add and Apply the action tone,
 * Remove the danger tone; its chosen entries are the active tone (`PartPickerModal.cards.tsx`). It takes no stage tone. */
const { frame: FRAME, action: ACTION, danger: DANGER } = TOOL_THEME;
const FRAME_BORDER = TONE_FRAME[FRAME];

/** The CREATE HOLE chip's id among the categories (`PartPickerModal.hole.tsx`). */
export const HOLE_CHIP = 'createHole';

type InfoPanelProps = React.ComponentProps<typeof InfoPanel>;

/** Everything the modal draws and calls, from the picker's state. */
export interface PartPickerViewProps {
  onClose: () => void;
  source: PickerSource | undefined;
  selection: PickerSelection;
  heldPart: PickerPart | undefined;
  heldSocket: PickerSocket | undefined;
  placeName: string;
  wall: Pick<WallPartSelection, 'parts' | 'encoderType'>;
  query: string;
  setQuery: (query: string) => void;
  searching: boolean;
  category: string;
  chooseCategory: (category: string) => void;
  categories: readonly PickerCategory[];
  standard: 'all' | SwitchFamily;
  chooseStandard: (standard: 'all' | SwitchFamily) => void;
  noMcuFit: string | null;
  shownEntries: readonly PickerEntry[];
  entryCard: (entry: PickerEntry) => React.ReactNode;
  categoryCard: (category: PickerCategory) => React.ReactNode;
  info: InfoPanelProps['info'];
  infoHeading: string;
  socketSlot: InfoPanelProps['slot'];
  capSlots: InfoPanelProps['capSlots'];
  shownSpacing: InfoPanelProps['spacing'];
  sizes: InfoPanelProps['sizes'];
  chosenWall: WallPickerPart | undefined;
  wallRefusal: string | null;
  placementView: PlacementView | null;
  chips: { mount: boolean; body: boolean; face: boolean };
  mountings: React.ComponentProps<typeof PlacementToggles>['mountings'];
  onMount: (value: PartMount) => void;
  onBody: (value: PartBody) => void;
  onComponents: (value: PartComponents) => void;
  cornerPick: CornerPick | null;
  onCorner: (pick: CornerPick) => void;
  shownHalves: BoardHalves;
  oneBody: boolean;
  onHalves: React.ComponentProps<typeof HalfSelector>['onChange'];
  adds: boolean;
  addWall: () => void;
  addTitle: string;
  differs: boolean;
  apply: () => void;
  applyTitle: string;
  removable: PartInstance | null;
  removeWall: () => void;
}

export const PartPickerView: React.FC<PartPickerViewProps> = (p) => {
  const { source, selection, wall, category, chosenWall, searching, placementView: view } = p;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="part-picker-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-void/75 backdrop-blur-xs"
      // Panning only: with pinch refused here a phone's browser does not zoom to a focused field (Blink does not zoom
      // into an editable whose touch-action forbids pinch-zoom, since the user could not zoom back out).
      style={{ touchAction: 'pan-x pan-y' }}
    >
      <div className={`relative flex flex-col w-full max-w-[86.8rem] h-[90vh] rounded-lg bg-forest-surface/80 backdrop-blur-md border ${FRAME_BORDER.card} shadow-sm font-mono overflow-hidden`}>
        <div className={`shrink-0 border-b ${FRAME_BORDER.card} px-3.5 py-3 flex items-start justify-between gap-3`}>
          <div className="flex items-center gap-2 min-w-0">
            <Replace className={`w-3.5 h-3.5 ${TONE_TEXT[FRAME]} shrink-0`} />
            <h2 id="part-picker-title" className="text-2xs font-bold uppercase tracking-wider text-pastel">
              {source || isWallCategory(category) || category === 'rotary' || chosenWall ? 'Change Part' : 'Change Switch'}
            </h2>
            {!source && (
              <span className={`px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border ${FRAME_BORDER.badge} ${TONE_TEXT[FRAME]} whitespace-nowrap`}>
                {selection.count === 0 ? 'No keys' : selection.count === 1 ? '1 key' : `${selection.count} keys`}
              </span>
            )}
            <InfoPopover title={source ? 'Change Part' : 'Change Switch or Part'} content={source ? SOURCE_INFO_TEXT : INFO_TEXT + WALL_INFO_TEXT} />
          </div>
          <OverlayCloseButton onClick={p.onClose} ariaLabel="Close" />
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            <div className="shrink-0 p-3.5 pb-0">
              <div className={`bg-forest/60 border ${FRAME_BORDER.group} rounded-lg p-3 space-y-3`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-wool">
                  {(!source || selection.count > 0) && (
                    <>
                      <span>{selection.count === 0 && selection.targetCount > 0 ? `${selection.targetCount} keys on the board hold:` : 'Holds:'}</span>
                      {selection.part.mixed ? (
                        <MixedTag />
                      ) : (
                        <span className="text-pastel">
                          {selection.targetCount === 0 ? 'nothing selected' : p.heldPart ? p.heldPart.name : 'no part'}
                          {p.heldSocket ? `, ${p.heldSocket.label}` : ''}
                        </span>
                      )}
                      {!selection.part.mixed && selection.socket.mixed && <MixedTag />}
                    </>
                  )}
                  <span>{source ? `On ${p.placeName}:` : 'The board holds:'}</span>
                  <span className="text-pastel">
                    {[
                      ...wall.parts.map((part) => partNameOn(wall.parts, part.id, 'center')),
                      ...(BOARD_PART_SPECS.pcbEncoder.optionOf(wall.encoderType) ? [`Encoder ${BOARD_PART_SPECS.pcbEncoder.optionOf(wall.encoderType)?.label}`] : []),
                    ].join(', ') || 'no parts'}
                  </span>
                </div>

                <label className="relative block">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-wool/60 pointer-events-none" />
                  <input
                    type="search"
                    value={p.query}
                    onChange={(event) => p.setQuery(event.target.value)}
                    placeholder="Search parts"
                    aria-label="Search parts"
                    className={`w-full pl-8 pr-2.5 py-1.5 rounded-md bg-void border ${FRAME_BORDER.field} text-pastel placeholder:text-wool/50 text-base font-mono font-medium ${TONE_FRAME[ACTION].focus} focus:outline-none`}
                  />
                </label>

                <div className={CHIP_GROUP_CLASS}>
                  <button type="button" className={filterClass(!searching && category === 'all')} onClick={() => p.chooseCategory('all')}>All</button>
                  {p.categories.map((c) => (
                    <button key={c.id} type="button" className={filterClass(!searching && category === c.id)} onClick={() => p.chooseCategory(c.id)}>
                      {c.name}
                    </button>
                  ))}
                  <button type="button" className={filterClass(!searching && category === HOLE_CHIP)} onClick={() => p.chooseCategory(HOLE_CHIP)}>Create Hole</button>
                </div>
                {!searching && category === 'keySwitches' && (
                  <div className={CHIP_GROUP_CLASS}>
                    <button type="button" className={filterClass(p.standard === 'all')} onClick={() => p.chooseStandard('all')}>All</button>
                    {STANDARD_ORDER.map((s) => (
                      <button key={s} type="button" className={filterClass(p.standard === s)} onClick={() => p.chooseStandard(s)}>
                        {STANDARD_LABEL[s]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
              {p.noMcuFit && (category === 'all' || category === 'microcontrollers') && (
                <div className="text-xs text-wool/70 font-sans" role="status">{p.noMcuFit}</div>
              )}
              {!searching && category === HOLE_CHIP ? (
                <HoleChipCard onClose={p.onClose} seam={source?.holes} />
              ) : p.shownEntries.length === 0 && (searching || category !== 'all') ? (
                <div className="text-xs text-wool/70 font-sans py-6 text-center">No part matches.</div>
              ) : (
                <div className={`bg-forest/60 border ${FRAME_BORDER.group} rounded-lg p-3 ${GRID_CLASS}`}>
                  {searching || category !== 'all' ? p.shownEntries.map(p.entryCard) : p.categories.map(p.categoryCard)}
                </div>
              )}

            </div>

          </div>

          <InfoPanel info={p.info} heading={p.infoHeading} slot={p.socketSlot} capSlots={p.capSlots} spacing={p.shownSpacing} sizes={p.sizes} />
        </div>

        <InfoStrip info={p.info} heading={p.infoHeading} slot={p.socketSlot} capSlots={p.capSlots} spacing={p.shownSpacing} sizes={p.sizes} />

        {!source && chosenWall && view && !p.wallRefusal && chosenWall.kind !== 'pcbEncoder' && (p.chips.mount || p.chips.body || p.chips.face || p.mountings) && (
          <div className={`shrink-0 border-t ${FRAME_BORDER.card} px-3.5 pt-3 flex flex-wrap items-center gap-x-4 gap-y-2`}>
            <PlacementToggles
              view={view}
              showMount={p.chips.mount}
              showBody={p.chips.body}
              showFace={p.chips.face}
              faceLocked={faceLocked(chosenWall)}
              mountings={p.mountings}
              onMount={p.onMount}
              onBody={p.onBody}
              onComponents={p.onComponents}
            />
          </div>
        )}

        {chosenWall && !p.wallRefusal && <CornerSelector part={chosenWall} seam={source?.corners ?? null} pick={p.cornerPick} onChange={p.onCorner} />}

        <div className={`shrink-0 border-t ${FRAME_BORDER.card} p-3.5 flex items-stretch gap-2`}>
          <button
            type="button"
            onClick={p.onClose}
            title="Close without changing anything"
            className={CANCEL_CLASS}
          >
            Cancel
          </button>
          {!source && chosenWall && view && !p.wallRefusal && <HalfSelector value={view.halves} oneBody={p.oneBody} shown={p.shownHalves} onChange={p.onHalves} />}
          <button type="button" disabled={!p.adds} onClick={p.addWall} title={p.addTitle} className={ACTION_CLASS}>
            Add
          </button>
          <button type="button" disabled={!p.differs} onClick={p.apply} title={p.applyTitle} className={ACTION_CLASS}>
            Apply
          </button>
          {p.removable && (
            <button
              type="button"
              onClick={p.removeWall}
              title={`Take the selected ${partNameOn(wall.parts, p.removable.id, 'center')} off ${p.placeName}`}
              className={`py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider ${TONE_BORDER[DANGER]} ${TONE_HOVER[DANGER]} ${TONE_TEXT[DANGER]} transition`}
            >
              Remove
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
