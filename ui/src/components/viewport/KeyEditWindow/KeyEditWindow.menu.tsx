/**
 * KeyEditWindow.menu -- the viewport's right-click menu, opened by the pointer seat every pickable wears
 * (`keyModels.keyPointer.ts`) on the thing under the pointer, the selection already holding it:
 * - on a key: Edit (the key edit window on the selected keys), Select Matching (every key of the clicked key's spec:
 *   switch, socket, cap profile and cap size, `keysOfSameSpec`), Delete;
 * - on a part of the board: Edit (the part's own cards in the window), Delete;
 * - on a PCB's mark: Edit (the mark's card in the window);
 * - on a craft's part: Edit, Delete (every part of the craft's group, `deleteCraftGroup`).
 * DELETE is the members' Delete: exactly the selected keys (their twins under Both) and parts, whatever the edit scope,
 * one undo step (`removeSelectionMembers`); the Del key keeps the scope's Delete.
 * Each entry is the DOF card's action button (`ActionButton`: its description on the (i), the name, the icon). The menu
 * is a floating card on the info cards' portal root, standing at the pointer and kept inside the window; it closes on a
 * pick, Escape, a press outside it (its own (i) cards count as inside) or a right-click on empty canvas.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ListChecks, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isKeyInEditScope, selectionMembersOf } from '@/stores/keyboardStore/selectionActions';
import { deleteCraftGroup } from '../CraftCanvas/craftPanel.taps';
import { ActionButton } from '@/components/studio/edit/EditNudgeSection.actions';
import { getInfoPopoverPortalRoot } from '@/components/common/InfoPopover.portalStore';
import { TONE_FRAME, TONE_HOVER, TONE_HOVER_TEXT, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { keysOfSameSpec } from '../PartPickerModal/partPicker.selection';
import { useKeyEditWindowStore, type KeyEditTarget, type PickMenuTarget } from './KeyEditWindow.store';

const { frame: FRAME, action: ACTION, danger: DANGER } = TOOL_THEME;

/** The menu's gap from the window's edges, px. */
const EDGE_PX = 8;

const EDIT_KEYS_TEXT = 'Opens the key edit window on the selected keys: their switch, socket, cap style and cap size, set for those keys alone. Under Both halves each key\'s twin is set too; under Left or Right only the keys clicked. Nothing changes until Apply.';
const EDIT_PART_TEXT = 'Opens the window on this part: the socket of a rotary part, where it stands, and its fit and cut, the same cards the Edit menu shows.';
const EDIT_ZONE_TEXT = 'Opens the window on the selected mark of the PCB: its facts, its assignment and the parts on it.';
const MATCH_TEXT = 'Selects every key of the same spec as this one: the same switch, socket, cap style and cap size. A key on a half the header leaves out is not selected.';
const DELETE_TEXT = 'Removes what is selected: the selected keys (under Both halves their twins too) and the selected parts, and nothing else (a row or column scope does not widen it). A part\'s mount, joins and opening go with it, and its seat is kept, so adding one again puts it back where it sat. One undo step.';
const DELETE_CRAFT_TEXT = 'Takes the selected part, or every part of the group, off its panel. One undo step.';

/** One entry: its name, its description, its icon, its tone and its act. */
interface MenuEntry {
  label: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
  danger?: boolean;
  act: () => void;
}

/** What the window edits when Edit is picked on `target`: the selected keys (in the edit scope) for a key. */
function editTargetOf(target: PickMenuTarget): KeyEditTarget {
  if (target.kind !== 'key') return target;
  const keys = selectionMembersOf(useKeyboardStore.getState()).flatMap((m) => (m.kind === 'part' ? [] : [m.id]));
  return { kind: 'keys', keys: keys.length > 0 ? keys : [target.keyId] };
}

/** Select Matching: the keys of `keyId`'s spec on the halves the edit scope allows selected, `keyId` the primary (the last). */
function selectMatching(keyId: string): void {
  const store = useKeyboardStore.getState();
  const others = keysOfSameSpec(keyId).slice(1).filter((id) => isKeyInEditScope(store, id));
  const [first, ...rest] = [...others, keyId];
  store.setSelectedKey(first);
  rest.forEach((id) => useKeyboardStore.getState().toggleSelectedKey(id));
}

/** The entries of the menu on `target`. */
function entriesOf(target: PickMenuTarget): MenuEntry[] {
  const { openWindow } = useKeyEditWindowStore.getState();
  const edit = (text: string): MenuEntry => ({ label: 'Edit', text, Icon: SlidersHorizontal, act: () => openWindow(editTargetOf(target)) });
  const remove: MenuEntry = { label: 'Delete', text: DELETE_TEXT, Icon: Trash2, danger: true, act: () => useKeyboardStore.getState().removeSelectionMembers() };
  switch (target.kind) {
    case 'key':
      return [
        edit(EDIT_KEYS_TEXT),
        { label: 'Select Matching', text: MATCH_TEXT, Icon: ListChecks, act: () => selectMatching(target.keyId) },
        remove,
      ];
    case 'part':
      return [edit(EDIT_PART_TEXT), remove];
    case 'zone':
      return [edit(EDIT_ZONE_TEXT)];
    case 'craftPart':
      return [edit(EDIT_PART_TEXT), { label: 'Delete', text: DELETE_CRAFT_TEXT, Icon: Trash2, danger: true, act: deleteCraftGroup }];
  }
}

/** The menu while one is open. */
export const PickMenu: React.FC = () => {
  const menu = useKeyEditWindowStore((s) => s.menu);
  const closeMenu = useKeyEditWindowStore((s) => s.closeMenu);
  const cardRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // The card at the pointer, moved back inside the window where it would run past an edge.
  useLayoutEffect(() => {
    if (!menu) return;
    const card = cardRef.current;
    const width = card?.offsetWidth ?? 0;
    const height = card?.offsetHeight ?? 0;
    setPlace({
      left: Math.max(EDGE_PX, Math.min(menu.x, window.innerWidth - width - EDGE_PX)),
      top: Math.max(EDGE_PX, Math.min(menu.y, window.innerHeight - height - EDGE_PX)),
    });
  }, [menu]);

  // Escape, or a press outside the card and its (i) cards, closes it.
  useEffect(() => {
    if (!menu) return undefined;
    // Escape is the menu's while it is open: the viewport's own Escape does not also clear the selection.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeMenu();
    };
    const onPress = (event: MouseEvent) => {
      const target = event.target as Node;
      if (cardRef.current?.contains(target) || getInfoPopoverPortalRoot().contains(target)) return;
      closeMenu();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPress);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPress);
    };
  }, [menu, closeMenu]);

  if (!menu) return null;
  return createPortal(
    <div
      ref={cardRef}
      role="menu"
      aria-label="Selection"
      onContextMenu={(event) => event.preventDefault()}
      style={{ left: place?.left ?? menu.x, top: place?.top ?? menu.y }}
      className={`fixed z-[900] w-56 p-1.5 flex flex-col gap-1 rounded-lg bg-forest-surface/95 backdrop-blur-md border ${TONE_FRAME[FRAME].card} shadow-xl font-mono`}
    >
      {entriesOf(menu.target).map((entry) => {
        const tone = entry.danger ? DANGER : ACTION;
        return (
          <ActionButton
            key={entry.label}
            label={entry.label}
            title={entry.label}
            text={entry.text}
            Icon={entry.Icon}
            iconClass={TONE_TEXT[tone]}
            hoverClass={`${TONE_HOVER[tone]} ${TONE_HOVER_TEXT[tone]}`}
            onAct={() => {
              closeMenu();
              entry.act();
            }}
          />
        );
      })}
    </div>,
    getInfoPopoverPortalRoot(),
  );
};
