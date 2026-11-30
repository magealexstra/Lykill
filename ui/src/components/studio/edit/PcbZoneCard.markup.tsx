/**
 * Markup, the PCB board's markup tool, on the Edit menu: the Markup button (`MarkupTools`, on a PCB board alone, never
 * in a craft) and the MARKUP PANEL (`MarkupPanel`), which takes the Edit menu's place while Markup is on, as Assign does
 * (`EditKeyTab.tsx`). Markup on shows the PCB alone (every other layer of the HUD off, the set it found kept) and draws
 * the dirty marks and every item; leaving it puts the layers back (`toggleMarkup`): the X at the right of the panel's
 * title row, the "edit" crumb (back to the menu), or any crumb, tab or close that leaves the menu.
 *
 * The panel, top to bottom: the breadcrumb with "markup" last; the title row; the VIEW CARD (Left to mark, the marks
 * with no assignment; Show Clean, which draws the assigned marks too; Faces, the working face the clicks, the box drag
 * and the stack cycle reach); the group card and the pad's card of a selection of items (`PcbZoneCard.group.tsx`); the
 * selected mark's card (`PcbZoneCard.tsx`, the Edit menu's own); and the DOF card while a part is selected (a part on a
 * mark, handed over by its card's Select).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { ScanSearch } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { ActionButton } from './EditNudgeSection.actions';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { usePcbZones, useShowsPcbBoard } from '@/components/viewport/pcb/pcbZones.hooks';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import type { MarkupFace } from '@/types/keyboardTypes.markup';
import { MatrixBreadcrumb } from '../keymatrix/KeyMatrixTab.breadcrumb';
import { EditNudgeSection } from './EditNudgeSection';
import { PcbZoneCard } from './PcbZoneCard';
import { MarkSwitch } from './PcbZoneCard.controls';
import { MarkupGroupCard, MarkupPadCard } from './PcbZoneCard.group';

const MARKUP_INFO = 'Markup shows the PCB alone, with every pad and hole of it and every mark the board has not assigned yet. Click a mark to select it and its items; a click on a spot where marks stack selects the next one there. Click an item to select it, Ctrl-click to add or take one out, or drag a box over items. The selected mark\'s card names it and assigns it; the items selected make a mark of your own. Leave Markup by the X or the edit crumb: the layers you had are put back. Where the board\'s two halves carry the same PCB, what you do to a mark or a pad\'s name on one half is done on the other too. ' + (__LYKILL_SITE__ ? 'Export board file carries everything.' : 'The header\'s Save writes everything into the board file.');

const VIEW_INFO = {
  title: 'View',
  content: 'Left to mark counts the marks with no assignment: no part stands on them and they have no use, whatever their name. Show Clean draws the assigned marks with them, selectable and editable as they are. Faces sets the face of the PCB you work on: the clicks, the box drag and the stack of a spot reach the marks and items on that face alone (a hole and a pad on a drill are on both).',
};

const SHOW_CLEAN_INFO = {
  title: 'Show Clean',
  content: 'Draws the marks the board has assigned with the ones left to mark, so you can see where you are; they select and edit as the others do.',
};

const FACES: readonly { face: MarkupFace; label: string }[] = [{ face: 'front', label: 'Front' }, { face: 'back', label: 'Back' }];

/** The Markup button, on a PCB board alone; the panel stands in the menu's place once it is on. */
export const MarkupTools: React.FC = () => {
  const pcbBoard = useShowsPcbBoard();
  const toggleMarkup = useKeyboardStore((s) => s.toggleMarkup);
  if (!pcbBoard) return null;
  return (
    // The card's one action button, the (i) inside at the left (flex, as every control here is).
    <ActionButton
      label="Markup" title="Markup" text={MARKUP_INFO} Icon={ScanSearch} iconClass={TONE_TEXT.aurora}
      hoverClass={`${TONE_HOVER.aurora} hover:text-aurora`} onAct={toggleMarkup}
    />
  );
};

/** The view card: Left to mark, Show Clean and the working face. */
const MarkupViewCard: React.FC = () => {
  const showClean = useKeyboardStore((s) => s.markupShowClean);
  const setMarkupShowClean = useKeyboardStore((s) => s.setMarkupShowClean);
  const face = useKeyboardStore((s) => s.markupFace);
  const setMarkupFace = useKeyboardStore((s) => s.setMarkupFace);
  const left = usePcbZones('left');
  const right = usePcbZones('right');
  const center = usePcbZones('center');
  const dirty = [...left, ...right, ...center].filter((zone) => !zone.clean).length;
  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-2 font-mono">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-cobalt font-bold">
        <span>View</span>
        <InfoPopover title={VIEW_INFO.title} content={VIEW_INFO.content} />
      </div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-wool/70">Left to mark</span>
        <span className={`font-semibold ${dirty > 0 ? TONE_TEXT.aurora : 'text-pastel'}`}>{dirty}</span>
      </div>
      <MarkSwitch label="Show Clean" info={SHOW_CLEAN_INFO} on={showClean} onChange={setMarkupShowClean} />
      <div className="space-y-1">
        <span className="text-xs text-wool/70">Faces</span>
        <div role="radiogroup" aria-label="Working face" className="p-1 bg-forest border border-aurora/25 rounded-lg flex items-center gap-1">
          {FACES.map((entry) => (
            <button
              key={entry.face}
              type="button"
              role="radio"
              aria-checked={face === entry.face}
              onClick={() => setMarkupFace(entry.face)}
              className={`flex-1 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                face === entry.face ? `${TONE_SELECTED.aurora} ${TONE_TEXT.aurora} font-bold shadow-sm` : TONE_OPTION.aurora
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/** The Markup panel, in the Edit menu's place while Markup is on. */
export const MarkupPanel: React.FC = () => {
  const toggleMarkup = useKeyboardStore((s) => s.toggleMarkup);
  const partSelected = useKeyboardStore((s) => selectedPartOf(s) !== null);
  return (
    <div className="space-y-3">
      {/* The breadcrumb with "edit" and "markup" last: "edit" leaves Markup for the menu, the levels before it close the
          menu (and leave Markup) and show Matrix. */}
      <MatrixBreadcrumb trail={[{ label: 'edit', onSelect: toggleMarkup }, { label: 'markup' }]} />
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-aurora font-bold font-mono">
        <span>Markup</span>
        <InfoPopover title="Markup" content={MARKUP_INFO} />
        <span className="flex-1" />
        <OverlayCloseButton onClick={toggleMarkup} ariaLabel="Close Markup" title="Close Markup: the layers you had are put back" />
      </div>
      <MarkupViewCard />
      <MarkupPadCard />
      <MarkupGroupCard />
      <PcbZoneCard />
      {partSelected && <EditNudgeSection />}
    </div>
  );
};
