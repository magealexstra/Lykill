/**
 * Floating Transform Toolbar for 3D Viewport Interaction.
 *
 * Stands against the canvas's left edge; its flyouts open toward the canvas. It wears the tool theme (`TOOL_THEME` in
 * `common/toneSteps.ts`, shared with the DOF card and the part picker). Implements 3D interaction toolbar with:
 * - Scope Selector: Single Key (K), Row (R), Column (C), Layer / Cluster (L)
 * - Tool Selector: Select / Click (Q/S), Translate (G/T/W), Rotate (M/E)
 * - Actions: Snap to Surface (Magnet), then Add Switch, Change Switch with a selection (Replace; opens the part picker; keys are added by the
 *   viewport's plus markers). Delete is the Del key and the viewport's right-click menu.
 * - The Edit menu button, the bar's last item: shows the Edit menu in the left sidebar
 *
 * The Translate and Rotate tools show the Edit menu in the left sidebar. The actions read the one selection's
 * members (keys and parts); a tool whose act the Group pill cannot give the set as one piece is greyed with the
 * reason (`groupRefusalOf`).
 *
 * IN A CRAFT the bar is the same bar, every button where it is: the tools are the same tools (the gizmo moves a craft
 * part along its panel and turns it about its normal), and the craft seam (`useCraftEditSource`) supplies what the
 * functions act on: Change Switch opens the one picker with the craft's source (`useCraftPickerSource`). The scope
 * buttons are the keyboard's own: the craft reads the set they name from where its switches stand
 * (`craftStore.scope.ts`); Snap is the card's Snap (`snapSelectedCraftParts`), on with a craft part selected.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  MousePointer,
  Move,
  Rotate3d,
  Square,
  Rows,
  Columns,
  Layers,
  Magnet,
  Replace,
  SlidersHorizontal,
} from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectionMembersOf } from '@/stores/keyboardStore/selectionActions';
import { groupRefusalOf } from './SelectionGizmo';
import { PartPickerModal } from './PartPickerModal';
import { barButtonOutline } from '@/components/studio/edit/EditNudgeSection.twins';
import { partCategoryOf } from './mountToWall/mountToWall.standing';
import { useCraftPickerSource } from '@/components/studio/craft/craftPickerSource';
import { useCraftEditSource } from '@/components/studio/edit/EditKeyTab.group';
import { snapSelectedCraftParts } from '@/components/studio/craft/craftPlacing';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';

/** The bar wears the tool theme (`TOOL_THEME`): its groups the frame tone, its actions the action tone. */
const { frame: FRAME, action: ACTION } = TOOL_THEME;

/** A bar button's step: the chosen one of a group is selected, the others faint; a refused or absent act is disabled. */
const barOption = (chosen: boolean): string =>
  `bg-forest ${TONE_DISABLED} ${chosen ? `${TONE_SELECTED[FRAME]} ${TONE_TEXT[FRAME]} shadow-sm` : TONE_OPTION[FRAME]}`;

/** A lone action button of the bar, resting and hover in the action tone. */
const BAR_ACTION = `bg-forest ${TONE_BORDER[ACTION]} ${TONE_HOVER[ACTION]} ${TONE_DISABLED} ${TONE_TEXT[ACTION]} shadow-sm active:scale-[0.97]`;

const SNAP_OFF_TITLE = 'Snap to Surface: wall parts only; Reset Overrides returns a key or a faceplate part to its slot';

const SNAP_OFF_CRAFT_TITLE = 'Snap to Surface: select a part of the box';

export const FloatingTransformToolbar: React.FC = () => {
  const {
    selectionScope,
    setSelectionScope,
    transformTool,
    setTransformTool,
    wallPartSelected,
    hasSelection,
    moveRefusal,
    turnRefusal,
    snapSelectedToSurface,
    openEditMenu,
    hoveredEditTool,
    setHoveredEditTool,
  } = useKeyboardStore(
    useShallow((s) => ({
      selectionScope: s.selectionScope,
      setSelectionScope: s.setSelectionScope,
      transformTool: s.transformTool,
      setTransformTool: s.setTransformTool,
      wallPartSelected: selectionMembersOf(s).some((m) => m.kind === 'part' && partCategoryOf(s, { id: m.id, side: m.side }) === 'wall'),
      hasSelection: selectionMembersOf(s).length > 0,
      moveRefusal: groupRefusalOf(s, 'move'),
      turnRefusal: groupRefusalOf(s, 'turn'),
      snapSelectedToSurface: s.snapSelectedToSurface,
      openEditMenu: s.openEditMenu,
      hoveredEditTool: s.hoveredEditTool,
      setHoveredEditTool: s.setHoveredEditTool,
    }))
  );

  // What the picker acts on: the craft's selected part while a craft is open (the seam), else the keyboard's selection.
  const pickerSource = useCraftPickerSource();
  // In a craft Snap is the card's own: each selected part onto the panel its face points at (`snapSelectedCraftParts`).
  const craft = useCraftEditSource();
  const snapOn = craft ? craft.selected !== null : wallPartSelected;

  // The part picker, opened by the picker button: Add Switch with nothing selected, Change Switch with a selection.
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickLabel = hasSelection ? 'Change Switch' : 'Add Switch';

  return (
    <div data-edit-bar className="absolute left-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-start gap-2.5 select-none pointer-events-auto">
      {/* Main Tool & Scope Palette */}
      <div className="relative bg-card/90 backdrop-blur-md p-1 rounded-xl border border-glacier/20 shadow-2xl flex flex-col items-center gap-1 w-10">
        {/* TOOL SELECTOR SECTION */}
        <button
          type="button"
          onClick={() => setTransformTool('select')}
          onMouseEnter={() => setHoveredEditTool('tool_select')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Select / Click Mode (Q / S)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barOption(transformTool === 'select')}`}
        >
          <MousePointer className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setTransformTool('translate');
            openEditMenu();
          }}
          onMouseEnter={() => setHoveredEditTool('tool_translate')}
          onMouseLeave={() => setHoveredEditTool(null)}
          disabled={moveRefusal !== null}
          title={moveRefusal ?? 'Translate Mode (G / T / W)'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barButtonOutline(hoveredEditTool, 'tool_translate')} ${barOption(transformTool === 'translate')}`}
        >
          <Move className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setTransformTool('rotate');
            openEditMenu();
          }}
          onMouseEnter={() => setHoveredEditTool('tool_rotate')}
          onMouseLeave={() => setHoveredEditTool(null)}
          disabled={turnRefusal !== null}
          title={turnRefusal ?? 'Rotate Mode (M / E)'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barButtonOutline(hoveredEditTool, 'tool_rotate')} ${barOption(transformTool === 'rotate')}`}
        >
          <Rotate3d className="w-4 h-4" />
        </button>

        {/* SECTION DIVIDER */}
        <div className="w-5 h-[1px] bg-glacier/20 my-0.5" />

        {/* SCOPE SELECTOR SECTION */}
        <button
          type="button"
          onClick={() => setSelectionScope('key')}
          onMouseEnter={() => setHoveredEditTool('scope_key')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Single Key Mode (K)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barOption(selectionScope === 'key')}`}
        >
          <Square className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectionScope('row')}
          onMouseEnter={() => setHoveredEditTool('scope_row')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Row Mode (R)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barOption(selectionScope === 'row')}`}
        >
          <Rows className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectionScope('column')}
          onMouseEnter={() => setHoveredEditTool('scope_column')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Column Mode (C)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barOption(selectionScope === 'column')}`}
        >
          <Columns className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectionScope('layer')}
          onMouseEnter={() => setHoveredEditTool('scope_cluster')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Layer Mode (L)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barOption(selectionScope === 'layer')}`}
        >
          <Layers className="w-4 h-4" />
        </button>

        {/* SECTION DIVIDER */}
        <div className="w-5 h-[1px] bg-glacier/20 my-0.5" />

        {/* ACTIONS SECTION: Snap is for the keyboard's wall parts */}
        <button
          type="button"
          disabled={!snapOn}
          onClick={craft ? snapSelectedCraftParts : snapSelectedToSurface}
          onMouseEnter={() => setHoveredEditTool('action_snap')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title={snapOn ? 'Snap to Surface' : craft ? SNAP_OFF_CRAFT_TITLE : SNAP_OFF_TITLE}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barButtonOutline(hoveredEditTool, 'action_snap')} ${BAR_ACTION}`}
        >
          <Magnet className="w-4 h-4" />
        </button>

        {/* The part picker, below Snap. */}
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          onMouseEnter={() => setHoveredEditTool('action_change')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title={hasSelection ? 'Change Switch: browse every part; Apply sets the selected keys\' part, socket and cap size' : 'Add Switch: browse every part; Apply adds it to the board'}
          aria-label={pickLabel}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${barButtonOutline(hoveredEditTool, 'action_change')} ${BAR_ACTION}`}
        >
          <Replace className="w-4 h-4" />
        </button>

        {/* The Edit menu is the bar's last item. */}
        <button
          type="button"
          onClick={openEditMenu}
          onMouseEnter={() => setHoveredEditTool('action_edit_menu')}
          onMouseLeave={() => setHoveredEditTool(null)}
          title="Edit Menu: show the selection's controls in the left sidebar"
          aria-label="Edit Menu"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${BAR_ACTION}`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* FLYOUT SHORTCUT TOOLTIP HELPER: opens toward the canvas */}
      {hoveredEditTool && (
        <div className="absolute left-12 top-0 bg-card/95 backdrop-blur-md border border-glacier/30 rounded-lg px-2.5 py-1.5 shadow-2xl text-xs font-mono whitespace-nowrap text-pastel pointer-events-none transition-opacity">
          {hoveredEditTool === 'tool_select' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[FRAME]}`}>Select Mode</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">Q / S</span>
            </div>
          )}
          {hoveredEditTool === 'tool_translate' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[FRAME]}`}>Translate Mode</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">G / T / W</span>
            </div>
          )}
          {hoveredEditTool === 'tool_rotate' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[FRAME]}`}>Rotate Mode</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">M / E</span>
            </div>
          )}
          {hoveredEditTool === 'scope_key' && (
            <div>
              <span className="font-semibold text-pastel">Single Key</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">K</span>
            </div>
          )}
          {hoveredEditTool === 'scope_row' && (
            <div>
              <span className="font-semibold text-pastel">Row Scope</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">R</span>
            </div>
          )}
          {hoveredEditTool === 'scope_column' && (
            <div>
              <span className="font-semibold text-pastel">Column Scope</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">C</span>
            </div>
          )}
          {hoveredEditTool === 'scope_cluster' && (
            <div>
              <span className="font-semibold text-pastel">Layer</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">L</span>
            </div>
          )}
          {hoveredEditTool === 'action_snap' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[ACTION]}`}>Snap to Surface</span>
            </div>
          )}
          {hoveredEditTool === 'action_change' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[ACTION]}`}>{pickLabel}</span>
            </div>
          )}
          {hoveredEditTool === 'action_edit_menu' && (
            <div>
              <span className={`font-semibold ${TONE_TEXT[ACTION]}`}>Edit Menu</span>{' '}
              <span className="text-wool text-2xs bg-forest px-1 py-0.5 rounded border border-glacier/20 ml-1">left sidebar</span>
            </div>
          )}
        </div>
      )}

      {pickerOpen && <PartPickerModal onClose={() => setPickerOpen(false)} source={pickerSource} />}
    </div>
  );
};
