/**
 * The mark's Assign drop-down: ONE pick of what a mark is, on the shared dropdown frame
 * (`PresetSelectorDropdown.frame.tsx`). Part takes the mark's use off and opens the part picker with the mark
 * selected, whose Add places the part on it (`partPicker.footprint.ts`, the Add seam as it is); Mounting Hole (the
 * file's `board-mount`), Standoff, Cover Mount (`cover-mount`) and Unused are the mark's use (`assignMark`). An entry
 * that cannot apply is shown disabled with its reason as its subtitle, the reason the action itself refuses with
 * (`linkedUseRefusal`, which reads the mark's twin too on a board whose halves carry the same PCB). The trigger names
 * the mark's assignment: its use, Part where something stands on it, else Unassigned.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { PresetDropdownFrame } from '@/components/common/PresetSelectorDropdown.frame';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { PartPickerModal } from '@/components/viewport/PartPickerModal';
import { footprintRecordOf } from '@/components/viewport/mountToWall/mountToWall.pcbSeat';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { linkedHalfOf, linkedUseRefusal, MARK_USE_LABELS, partsOnMark, twinZoneOf } from '@/stores/keyboardStore/keyboardStore.markNames.uses';
import { usePcbZones } from '@/components/viewport/pcb/pcbZones.hooks';
import { LYKILL_MARK_USES } from '@/types/lykillBoard.marks';
import type { LykillBoard, LykillMarkUse } from '@/types/lykillBoard';
import { runMarkAction } from './PcbZoneCard.controls';

/** An entry of the drop-down: a part, or a use. */
type AssignChoice = 'part' | LykillMarkUse;

/** The entries, in the drop-down's order. */
const CHOICES: readonly AssignChoice[] = ['part', ...LYKILL_MARK_USES];

const labelOf = (choice: AssignChoice | null): string => (choice === null ? 'Unassigned' : choice === 'part' ? 'Part' : MARK_USE_LABELS[choice]);

const ASSIGN_INFO = {
  title: 'Assign',
  content: 'What this mark is. Part opens the part picker; its Add places the part on the mark, one on its top face and one on its underside. Mounting Hole builds its holes as the PCB\'s mounts, with the column and the drilled baseplate hole. Standoff marks it as a standoff: cut its faceplate hole with the picker\'s Create Hole. Cover Mount builds its holes as the cover\'s mounts. Unused sets it aside: no part takes its record, and its holes are not built. An entry that cannot apply says why under it.',
};

/** Why a part cannot stand on `zone`, or null where one can: any mark with a record or a plan on its half takes one. */
function partRefusal(board: LykillBoard, zone: PcbZone): string | null {
  if (!footprintRecordOf(board, zone.side, zone.id)) return `The ${zone.side} half has no record or plan on ${zone.id}: nothing can stand there.`;
  return null;
}

export const AssignDropdown: React.FC<{ zone: PcbZone }> = ({ zone }) => {
  const triggerId = useId();
  const board = useBoardStore((s) => s.activeBoard);
  const parts = useKeyboardStore((s) => s.parts);
  const assignMark = useKeyboardStore((s) => s.assignMark);
  const [pickerOpen, setPickerOpen] = useState(false);
  const linked = board ? linkedHalfOf(board, zone.side) : null;
  const linkedZones = usePcbZones(linked ?? zone.side);
  if (!board) return null;
  const twin = linked ? twinZoneOf(zone, linkedZones) : null;
  const current: AssignChoice | null = zone.use ?? (zone.mark !== null && (zone.kind === 'footprint' || partsOnMark(parts, zone).length > 0) ? 'part' : null);
  const reasonOf = (choice: AssignChoice): string | null => {
    if (choice === 'part') return partRefusal(board, zone);
    const why = linkedUseRefusal(board, parts, zone, twin, choice);
    return why ? `${why.charAt(0).toUpperCase()}${why.slice(1)}.` : null;
  };
  const pick = (choice: AssignChoice): void => {
    if (choice !== 'part') {
      runMarkAction(() => assignMark(zone.side, zone.id, choice));
      return;
    }
    runMarkAction(async () => {
      await assignMark(zone.side, zone.id, null);
      setPickerOpen(true);
    });
  };
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-wool/70">Assign</span>
        <InfoPopover title={ASSIGN_INFO.title} content={ASSIGN_INFO.content} />
      </div>
      <PresetDropdownFrame
        triggerId={triggerId}
        ariaLabel="Assign"
        tone="aurora"
        triggerClassName="py-2 px-3 rounded-lg bg-forest text-pastel text-xs font-mono"
        trigger={<span className={`font-semibold ${current ? TONE_TEXT.aurora : 'text-wool/70'}`}>{labelOf(current)}</span>}
      >
        {(close) => (
          <div role="listbox" aria-label="Assign" className="overflow-y-auto p-1.5 space-y-1">
            {CHOICES.map((choice) => {
              const reason = reasonOf(choice);
              const selected = choice === current;
              return (
                <button
                  key={choice}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-disabled={reason !== null}
                  disabled={reason !== null}
                  onClick={() => { pick(choice); close(); }}
                  className={`w-full flex items-center gap-2 p-2 rounded-md text-left transition font-mono disabled:opacity-50 disabled:cursor-not-allowed ${
                    selected ? `${TONE_SELECTED.aurora} ${TONE_TEXT.aurora}` : `cursor-pointer hover:bg-card/80 ${TONE_OPTION.aurora}`
                  }`}
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs">{labelOf(choice)}</span>
                    {reason && <span className="block text-2xs text-wool/70 leading-snug">{reason}</span>}
                  </span>
                  {selected && <Check className={`w-3.5 h-3.5 shrink-0 ${TONE_TEXT.aurora}`} />}
                </button>
              );
            })}
          </div>
        )}
      </PresetDropdownFrame>
      {pickerOpen && <PartPickerModal onClose={() => setPickerOpen(false)} />}
    </div>
  );
};
