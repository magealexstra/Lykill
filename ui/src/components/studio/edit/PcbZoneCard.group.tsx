/**
 * The Markup panel's cards of a selection of items: the GROUP CARD, while items are selected or several marks are,
 * lists every member of the one selection by its label, each with an X that takes it out (`togglePcbMember`); with
 * items selected it carries Make a Mark, on the Front or the Back (the members' face by default, `defaultMarkFaceOf`),
 * and with a mark the user made selected among them Add to Mark and Remove from Mark. The PAD'S CARD, while one pad is
 * the selection, gives its facts, its Name (`setPadName`) and Mirror Name (`mirrorPadName`; absent on a board whose
 * halves carry the same PCB, where the name goes to both). Make a Mark, Add to Mark and Remove from Mark act on both
 * halves there as well. Every action that cannot act is disabled with the reason the action itself refuses with (`keyboardStore.markNames.uses.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState } from 'react';
import { FlipHorizontal2, Group, ListMinus, ListPlus, X } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { useMarkupPicks, usePcbItems, usePcbZones } from '@/components/viewport/pcb/pcbZones.hooks';
import { itemsByIdOf } from '@/components/viewport/pcb/pcbZones.items';
import type { PcbItem } from '@/components/viewport/pcb/pcbZones.types';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { defaultMarkFaceOf, linkedHalfOf, linkedTakeRefusal, otherHalfOf } from '@/stores/keyboardStore/keyboardStore.markNames.uses';
import { selectedPcbOf } from '@/stores/keyboardStore/selectionActions/selectionActions.pcb';
import type { MarkupFace, MarkupPicks } from '@/types/keyboardTypes.markup';
import type { PcbMemberRef } from '@/types/keyboardTypes.selectionSet';
import { FactList, MarkButton, NameField, runMarkAction } from './PcbZoneCard.controls';

const GROUP_INFO = {
  title: 'Selected',
  content: 'Everything selected on the PCB: click an item to select it, Ctrl-click to add or take one out, drag a box over items to take them, or take one out here by its X. Make a Mark groups the items selected into a mark of your own on the face chosen; the marks of the import it takes items from are set Unused in the same step, and one Undo takes both back. Where the board\'s two halves carry the same PCB the same mark is made on the other half. With a mark you made selected among them, Add to Mark and Remove from Mark change its members.',
};

const PAD_INFO = {
  title: 'Pad',
  content: 'The pad selected: its name in the board\'s PCB file, its net and where it is. Give it a name of your own in the Name field; where the board\'s two halves carry the same PCB the name is given to the same pad of the other half too, and otherwise Mirror Name writes it there. ' + (__LYKILL_SITE__ ? 'Export board file carries the named pads.' : 'The header\'s Save writes the named pads into the board file.'),
};

const FACES: readonly { face: MarkupFace; label: string }[] = [{ face: 'front', label: 'Front' }, { face: 'back', label: 'Back' }];

/** The PCB members of the one selection, in the order selected. */
function usePcbSelection(): PcbMemberRef[] {
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const selectedMembers = useKeyboardStore((s) => s.selectedMembers);
  return useMemo(() => selectedPcbOf({ selectedKeyId, selectedMembers }), [selectedKeyId, selectedMembers]);
}

/** Make a Mark, with its face, and Add to Mark and Remove from Mark on a selected mark the user made. */
const GroupActions: React.FC<{ picks: MarkupPicks; items: readonly PcbItem[] }> = ({ picks, items }) => {
  const board = useBoardStore((s) => s.activeBoard);
  const parts = useKeyboardStore((s) => s.parts);
  const workFace = useKeyboardStore((s) => s.markupFace);
  const selectedZone = useKeyboardStore((s) => s.selectedZone);
  const makeMark = useKeyboardStore((s) => s.makeMark);
  const addToMark = useKeyboardStore((s) => s.addToMark);
  const removeFromMark = useKeyboardStore((s) => s.removeFromMark);
  const zones = usePcbZones(picks.side);
  const linked = board ? linkedHalfOf(board, picks.side) : null;
  const linkedZones = usePcbZones(linked ?? picks.side);
  const [chosen, setChosen] = useState<MarkupFace | null>(null);
  if (!board) return null;
  const takeReason = (ids: readonly string[]): string | null =>
    linkedTakeRefusal(board, parts, zones, linked ? { side: linked, zones: linkedZones } : null, ids);
  const face = chosen ?? defaultMarkFaceOf(items, picks.ids, workFace);
  const made = selectedZone?.side === picks.side ? zones.find((z) => z.made && z.id === selectedZone.id) : undefined;
  const fresh = made ? picks.ids.filter((id) => !made.members.includes(id)) : [];
  const members = made ? picks.ids.filter((id) => made.members.includes(id)) : [];
  const addReason = fresh.length === 0 ? 'Every item selected is a member of it already.' : takeReason(fresh);
  const removeReason = members.length === 0 ? 'No item selected is a member of it.'
    : made && members.length === made.members.length ? 'It would be made of nothing: Unmake it instead.' : null;
  return (
    <>
      <div role="radiogroup" aria-label="Face of the mark" className="p-1 bg-forest border border-aurora/25 rounded-lg flex items-center gap-1">
        {FACES.map((entry) => (
          <button
            key={entry.face}
            type="button"
            role="radio"
            aria-checked={face === entry.face}
            onClick={() => setChosen(entry.face)}
            className={`flex-1 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
              face === entry.face ? `${TONE_SELECTED.aurora} ${TONE_TEXT.aurora} font-bold shadow-sm` : TONE_OPTION.aurora
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <MarkButton
        icon={Group}
        label="Make a Mark"
        title="Make a mark of the pads and holes selected"
        onClick={() => runMarkAction(() => makeMark('', face))}
        reason={takeReason(picks.ids)}
      />
      {made && (
        <div className="flex items-start gap-1.5">
          <MarkButton icon={ListPlus} label="Add to Mark" onClick={() => runMarkAction(() => addToMark(made.id))} reason={addReason} />
          <MarkButton icon={ListMinus} label="Remove from Mark" onClick={() => runMarkAction(() => removeFromMark(made.id))} reason={removeReason} />
        </div>
      )}
    </>
  );
};

/** The group card: the selection's members with an X each, and the actions on its items. */
export const MarkupGroupCard: React.FC = () => {
  const refs = usePcbSelection();
  const picks = useMarkupPicks();
  const togglePcbMember = useKeyboardStore((s) => s.togglePcbMember);
  const side = refs[0]?.side ?? 'left';
  const items = usePcbItems(side);
  const zones = usePcbZones(side);
  const padNames = useBoardStore((s) => s.activeBoard?.padNames);
  const itemsById = useMemo(() => itemsByIdOf(items), [items]);
  if (!picks && refs.length < 2) return null;
  const labelOf = (ref: PcbMemberRef): string => {
    if (ref.pcb === 'mark') {
      const zone = zones.find((z) => z.kind === ref.kind && z.id === ref.id);
      return `Mark ${zone?.markName ?? zone?.name ?? ref.id}`;
    }
    const named = padNames?.find((pad) => pad.side === ref.side && pad.padId === ref.id)?.name;
    const label = itemsById.get(ref.id)?.label ?? ref.id;
    return named ? `${named}: ${label}` : label;
  };
  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-2 font-mono">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-cobalt font-bold">
        <span>{`Selected on the ${side}`}</span>
        <InfoPopover title={GROUP_INFO.title} content={GROUP_INFO.content} />
        <span className="ml-auto normal-case tracking-normal text-pastel">{refs.length}</span>
      </div>
      <ul className="space-y-0.5 max-h-48 overflow-y-auto">
        {refs.map((ref) => (
          <li key={`${ref.pcb}:${ref.id}`} className="flex items-center justify-between gap-2 text-xs">
            <span className={`break-all ${ref.pcb === 'mark' ? TONE_TEXT.aurora : 'text-pastel'}`}>{labelOf(ref)}</span>
            <button
              type="button"
              onClick={() => togglePcbMember(ref)}
              aria-label={`Take ${ref.id} out of the selection`}
              title="Take it out of the selection"
              className="p-0.5 rounded text-wool/70 hover:text-coral transition cursor-pointer flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {picks && <GroupActions key={picks.ids.join(',')} picks={picks} items={items} />}
    </div>
  );
};

/** The pad's card: one pad selected, its facts, its Name and Mirror Name. */
export const MarkupPadCard: React.FC = () => {
  const refs = usePcbSelection();
  const board = useBoardStore((s) => s.activeBoard);
  const setPadName = useKeyboardStore((s) => s.setPadName);
  const mirrorPadName = useKeyboardStore((s) => s.mirrorPadName);
  const first = refs.length === 1 ? refs[0] : undefined;
  const only = first && first.pcb === 'item' ? first : null;
  const items = usePcbItems(only?.side ?? 'left');
  const item = only ? items.find((i) => i.id === only.id) : undefined;
  if (!only || !item || item.kind === 'hole' || !board) return null;
  const name = board.padNames?.find((pad) => pad.side === only.side && pad.padId === item.id)?.name ?? null;
  const other = otherHalfOf(board, only.side);
  const linked = linkedHalfOf(board, only.side) !== null;
  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-2 font-mono">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-cobalt font-bold">
        <span>Pad</span>
        <InfoPopover title={PAD_INFO.title} content={PAD_INFO.content} />
      </div>
      <NameField key={`${only.side}:${item.id}`} id={item.id} name={name} placeholder="Name this pad" onCommit={(next) => runMarkAction(() => setPadName(only.side, item.id, next))} />
      <FactList facts={[
        { label: 'Pad', value: item.label },
        { label: 'Kind', value: item.kind === 'through' ? 'Pad on a drill' : 'Pad' },
        { label: 'Footprint', value: item.footprint },
        { label: 'Face', value: item.faces.length === 2 ? 'Both' : item.faces[0] === 'back' ? 'Back' : 'Front' },
        { label: 'Place', value: `${Number(item.x.toFixed(3))}, ${Number(item.y.toFixed(3))} mm` },
      ]}
      />
      {!linked && (
        <MarkButton
          icon={FlipHorizontal2}
          label={other ? `Mirror Name to ${other === 'left' ? 'Left' : 'Right'}` : 'Mirror Name'}
          title="Write this pad's name on the same pad of the other half"
          onClick={() => runMarkAction(() => mirrorPadName(only.side, item.id))}
          reason={other ? null : 'The board has one body: there is no other half to mirror to.'}
        />
      )}
    </div>
  );
};
