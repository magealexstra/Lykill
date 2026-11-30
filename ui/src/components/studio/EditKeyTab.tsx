/**
 * Edit Key & 6-DOF Kinematics menu: the studio panel with no tab, shown while the store's `editMenuOpen` is set. It is
 * THE ONE EDIT MENU of every mode: while a craft is open the same menu and the same cards act on the craft's selected
 * part through the craft seam (`edit/EditKeyTab.group.tsx` `useCraftEditSource`): the DOF card names the part and its
 * panel and moves it on its panel's plane, Change Switch opens the one picker with the craft's source, Part fit reads
 * its catalog entry; what a craft has nothing for is greyed (Homing and Keymap) or reads n/a.
 *
 * The breadcrumb with "edit" last, at its top (Matrix's levels, or the open craft's), then the selected thing and the
 * tools to edit it:
 * - Change Switch (the part picker)
 * - Homing and Keymap, two buttons in one row: Homing opens the Assign panel (`edit/EditAssign.tsx`) in this
 *   menu's place, Keymap the keymap window over the canvas; each opens alone and closes on its own
 * - Show Removed Switches, on a board with removed default switches (never in a craft): the viewport shows them as
 *   ghosts, each put back by its own add (`KeyboardCanvas.ghosts.tsx`)
 * - Markup, on a PCB board alone (`edit/PcbZoneCard.markup.tsx`): the PCB shown alone with the marks left to mark, and
 *   the Markup panel in this menu's place, as Assign; leaving it puts the layers back
 * - the empty-state guide with nothing selected
 * - the DOF card (`edit/EditNudgeSection.tsx`): the part-info card first, then the frame selector, the steppers,
 *   Align and Zero, and the master Reset and Snap
 * - the Ergonomics card (`ergonomicsCard/ErgonomicsCard.tsx`), on a loaded board the hand poses, never in a craft, with
 *   the Tenting card above its sliders
 * - Part fit, the parts card (every carried part with a select, `edit/PartsList.card.tsx`) and the selected PCB mark's
 *   card (`edit/PcbZoneCard.tsx`)
 * - the viewport transform shortcut hints footer
 *
 * The selection scope is the edit bar's; the finger groups and the home keys are Homing's;
 * a key's cap size is set by the picker's Apply.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Replace, Keyboard, Home, SlidersHorizontal, ArchiveRestore } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectionMembersOf } from '@/stores/keyboardStore/selectionActions';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { activeTipDotOf } from '@/types/keyboardTypes.tipDots';
import { EditNudgeSection, useCraftEditSource } from './edit';
import { useEditTwin } from './edit/EditNudgeSection.twins';
import { PartFitCard } from './edit/PartFitCard';
import { EditWristRestPose } from './edit/EditWristRestPose';
import { PcbZoneCard } from './edit/PcbZoneCard';
import { PartsListCard } from './edit/PartsList.card';
import { MarkupPanel, MarkupTools } from './edit/PcbZoneCard.markup';
import { EditAssign } from './edit/EditAssign';
import { ErgonomicsCard } from './ergonomicsCard';
import { MatrixBreadcrumb } from './keymatrix/KeyMatrixTab.breadcrumb';
import { KeymapOverlay, HOMING_BUTTON_INFO, KEYMAP_BUTTON_INFO } from './edit/KeymapOverlay';
import { ActionButton } from './edit/EditNudgeSection.actions';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_HOVER_TEXT, TONE_TEXT } from '@/components/common/toneSteps';
import { PartPickerModal } from '@/components/viewport/PartPickerModal';
import { useBoardStore } from '@/stores/boardStore';
import { STEP_MODIFIERS, rowLabelsOf, useHotkeyTable } from '@/components/viewport/hotkeyBindings';
import { useCraftPickerSource } from './craft/craftPickerSource';
import { StudioCardColumn } from './studioCards';

// The breadcrumb's crumb after the Matrix levels: the menu itself, the current one.
const EDIT_TRAIL = [{ label: 'edit' }] as const;

export const EditKeyTab: React.FC = () => {
  const hotkeyTable = useHotkeyTable();
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const activeBoardId = useBoardStore((st) => st.activeBoardId);
  // While a craft is open: its selected part, what the menu shows and acts on (the craft seam).
  const craft = useCraftEditSource();
  const craftPart = craft?.selected ?? null;

  // A selected part on a wall (the MCU, the TRRS) or zone of a PCB's model: the guide is not shown with one.
  const partSelected = useKeyboardStore((s) => selectedPartOf(s) !== null);
  const selectedZone = useKeyboardStore((s) => s.selectedZone);
  // A foot of the baseplate or a wrist rest selected in the viewport: the DOF card acts on it (the plane seam).
  const footSelected = useKeyboardStore((s) => s.selectedFoot !== null || s.selectedWristRest !== null);
  // A fingertip dot selected in the viewport: the DOF card acts on it (the fingertip seam).
  const tipSelected = useKeyboardStore((s) => activeTipDotOf(s) !== null);

  // The part picker opens from the top of this tab as well as from the edit bar. Keys are added by the viewport's
  // plus markers.
  const [pickerOpen, setPickerOpen] = useState(false);
  // The picker's source in a craft (its chosen panel); undefined on a keyboard.
  const pickerSource = useCraftPickerSource();
  // Homing opens the Assign panel (the store's `assignOpen`) and Keymap the keymap window (this component's own
  // state), each alone; each closes on its own.
  const [keymapOpen, setKeymapOpen] = useState(false);
  const assignOpen = useKeyboardStore((s) => s.assignOpen);
  const openAssign = useKeyboardStore((s) => s.openAssign);
  // Markup on: its panel stands in the menu's place, as Assign does.
  const markupOn = useKeyboardStore((s) => s.markupLayers !== null);
  // This button is the twin of the bar's Change Switch, and reads as the bar's does: Add Switch with nothing
  // selected, Change Switch with a selection.
  const changeTwin = useEditTwin('changeSwitch');
  const hasSelection = useKeyboardStore((s) => selectionMembersOf(s).length > 0);
  const pickLabel = hasSelection ? 'Change Switch' : 'Add Switch';
  // The shown board's removed default switches: the button that shows them as ghosts to put back one by one.
  const removedCount = useKeyboardStore((s) => (activeBoardId ? s.removedNativeSwitchIdsByBoard[activeBoardId]?.length ?? 0 : 0));
  const showRemovedGhosts = useKeyboardStore((s) => s.showRemovedGhosts);

  // The keymap window is keyed so it stays mounted while the panel swaps between the menu and Assign.
  const keymapOverlay = keymapOpen && <KeymapOverlay key="keymap-overlay" onClose={() => setKeymapOpen(false)} />;

  // Assign shows in the menu's place.
  if (assignOpen) {
    return (
      <StudioCardColumn>
        <EditAssign />
        {keymapOverlay}
      </StudioCardColumn>
    );
  }

  // Markup shows in the menu's place.
  if (markupOn) {
    return (
      <StudioCardColumn>
        <MarkupPanel />
        {keymapOverlay}
      </StudioCardColumn>
    );
  }

  return (
    <StudioCardColumn>
      {/* The breadcrumb with "edit" last: every crumb before it closes this menu and shows its level (Matrix's, or in a
          craft the Craft tab's). */}
      <MatrixBreadcrumb trail={EDIT_TRAIL} />
      {/* The part picker (Change Switch), the same modal the edit bar opens, with the same source. */}
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        title={hasSelection
          ? 'Change Switch: browse every part; Apply sets the selected keys\' part, socket and cap size. The microcontroller and the TRRS jack are chosen and added here too'
          : 'Add Switch: browse every part; Apply adds it to the board. The microcontroller and the TRRS jack are chosen and added here too'}
        onPointerEnter={changeTwin.onPointerEnter}
        onPointerLeave={changeTwin.onPointerLeave}
        className={`${changeTwin.className} w-full py-2 px-3 rounded-lg bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} ${TONE_DISABLED} text-aurora shadow-sm font-mono font-semibold text-xs transition flex items-center justify-center gap-1.5`}
      >
        <Replace className="w-3.5 h-3.5" />
        <span>{pickLabel}</span>
      </button>
      {pickerOpen && <PartPickerModal onClose={() => setPickerOpen(false)} source={pickerSource} />}
      {/* Homing and Keymap, two buttons in one row, each half the width: Homing (cobalt, the home row's datum) opens the
          Assign panel alone, Keymap (aurora) the keymap window alone (the keys a keycap can carry, picked there and placed
          on a keycap); a craft has no keys, so both are off there. Each is the card's ActionButton (the (i) at the left,
          the name, the icon at the right), as the DOF card's foot has. */}
      <div className="flex items-stretch gap-2">
        <ActionButton
          label="Homing" title="Homing" text={HOMING_BUTTON_INFO} Icon={Home} iconClass={TONE_TEXT.cobalt}
          hoverClass={`${TONE_HOVER.cobalt} ${TONE_HOVER_TEXT.cobalt}`} onAct={openAssign} disabled={craft !== null}
          twinClass="flex-1"
        />
        <ActionButton
          label="Keymap" title="Keymap" text={KEYMAP_BUTTON_INFO} Icon={Keyboard} iconClass="text-aurora"
          hoverClass={`${TONE_HOVER.aurora} hover:text-aurora`} onAct={() => setKeymapOpen(true)} disabled={craft !== null}
          twinClass="flex-1"
        />
      </div>
      {keymapOverlay}
      {/* Show Removed Switches: only on a board with removed default switches, never in a craft (it has no keys). Clicked,
          they stand in the viewport as ghosts; a picked ghost carries the add that puts its switch back. */}
      {craft === null && removedCount > 0 && (
        <button
          type="button"
          onClick={showRemovedGhosts}
          title="Show the default switches you removed as ghosts in the viewport; pick one and click its add to put it back"
          className={`w-full py-2 px-3 rounded-lg bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} text-aurora shadow-sm font-mono font-semibold text-xs transition flex items-center justify-center gap-1.5`}
        >
          <ArchiveRestore className="w-3.5 h-3.5" />
          <span>{`Show Removed Switches (${removedCount})`}</span>
        </button>
      )}
      {/* Markup: on a PCB board alone, never in a craft. */}
      {craft === null && <MarkupTools />}
      {/* Empty State Guide (not with a part, a zone, a craft's part or a foot selected) */}
      {!selectedKeyId && !partSelected && !selectedZone && !craftPart && !footSelected && !tipSelected && (
        <div className="p-4 bg-forest-surface/80 rounded-xl border border-dashed border-glacier/30 text-wool text-xs space-y-2 font-mono text-center">
          <div className="flex items-center justify-center gap-2 text-pastel font-semibold">
            <span>Nothing Selected</span>
          </div>
          <p className="text-xs-plus text-wool/80 leading-relaxed max-w-sm mx-auto">
            Click a key or a part in the 3D viewport to see where it stands and move it.
          </p>
        </div>
      )}

      {/* The DOF card, always shown: the part-info card first, then the steppers; off or n/a with nothing selected */}
      <EditNudgeSection />

      {/* The selected wrist rest's pose as figures (nothing without a rest selected) */}
      <EditWristRestPose />

      {/* The Ergonomics card (the hand's settings for the board in hand, the Tenting card above its sliders): a loaded
          welled board's, or a flat board's the hand poses; never in a craft */}
      {craft === null && <ErgonomicsCard />}

      {/* The selected part's box and cuts, over the numbers its file declares; a key's selection shows none */}
      <PartFitCard />

      {/* Every part the board carries, drawn or not, each with a select */}
      <PartsListCard />

      {/* The selected mark of a PCB's model: its name, its facts, its assignment and the parts on it */}
      <PcbZoneCard />

      {/* Keyboard Shortcut Hints Footer */}
      <div className="pt-3 border-t border-glacier/25 text-2xs font-mono text-wool/80 space-y-1 leading-normal">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1">
            <SlidersHorizontal className="w-3 h-3 text-aurora" />
            <span className="font-semibold text-pastel">{hotkeyTable.rows.filter((row) => row.kind === 'step').flatMap(rowLabelsOf).join(' ')}</span>
          </span>
          <span className="text-aurora">Step keys</span>
        </div>
        <div className="flex items-center justify-between text-3xs text-wool/60">
          <span>{`Shift (${STEP_MODIFIERS.shift}x Step)`}</span>
          <span>{`Ctrl (${STEP_MODIFIERS.ctrl}x Fine Step)`}</span>
          <span>{`${hotkeyTable.rows.filter((row) => row.id === 'remove').flatMap(rowLabelsOf)[0] ?? 'No key'} (Remove Key)`}</span>
        </div>
      </div>
    </StudioCardColumn>
  );
};
