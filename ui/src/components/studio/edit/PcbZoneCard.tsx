/**
 * The mark's card: the card of the selected mark of a PCB's model (`selectedZone`), ONE component for the Edit menu and
 * the Markup panel (`PcbZoneCard.markup.tsx`). It carries the mark's NAME (`setMarkName`, the project's until the
 * header's Save writes it on the mark's record), the facts the board's njosn and file give (a footprint's reference,
 * library, value and face; a mounting hole's holes; a made mark's members), ONE Assign drop-down (`PcbZoneCard.assign.tsx`:
 * Part, Mounting Hole, Standoff, Cover Mount, Unused), and the parts standing on it, each with a select that hands it
 * to the DOF card. A MARK THE USER MADE (`LykillBoard.userMarks`) carries Flip (a pattern the same turned half a turn),
 * Mirror (its twin on the other half) and Unmake, and names the marks of the import it takes items from (set Unused
 * with it). On a board whose halves carry the same PCB (`linkedHalfOf`) every control acts on both halves' marks and
 * there is no Mirror: the button is absent. A control that cannot act is disabled with its reason under it; a refusal
 * of an action is logged to the collisions bar. A mark picked on a spot where marks stack says which of how many it is.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { FlipHorizontal2, Ungroup } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isMountUse, linkedHalfOf, otherHalfOf, partsOnMark, sameMembers } from '@/stores/keyboardStore/keyboardStore.markNames.uses';
import { usePcbZones } from '@/components/viewport/pcb/pcbZones.hooks';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import type { SelectedZone } from '@/types/keyboardTypes.partSeat';
import { TONE_TEXT } from '@/components/common/toneSteps';
import { AssignDropdown } from './PcbZoneCard.assign';
import { FactList, MarkButton, MarkSwitch, NameField, runMarkAction } from './PcbZoneCard.controls';
import { PartsOnMark } from './PartsList';

const INFO = {
  title: 'Mark',
  content: 'The selected mark of the PCB model: a footprint or a mounting hole as the board\'s njosn gives it, or a mark you made from its pads and holes. Where the board\'s two halves carry the same PCB, whatever you do to a mark is done to its twin on the other half too. Name it in the Name field. Assign says what it is: a Part (the picker opens and its Add places the part on it), a Mounting Hole (its holes are built as the PCB\'s mounts), a Standoff (cut its faceplate hole with the picker\'s Create Hole), a Cover Mount, or Unused (set aside). A mark with no assignment is left to mark, whatever its name. The parts standing on it are listed; Select hands one to the DOF card. ' + (__LYKILL_SITE__ ? 'Export board file carries all of it.' : 'The header\'s Save writes all of it into the board file.'),
};

const FLIP_INFO = {
  title: 'Flip',
  content: 'The members of this mark make the same pattern turned half a turn, so a part on it fits two ways. Flip stands it the other way. ' + (__LYKILL_SITE__ ? 'Export board file carries it.' : 'The header\'s Save writes it into the board file.'),
};

const MIRROR_INFO = {
  title: 'Mirror',
  content: 'Writes this mark on the other half, for a board whose halves carry different PCBs: the same pads and holes, its name, face, assignment and flip, and each part on it with its face. Where the other half already has a mark of the same members, that mark is overwritten. Unmake takes one half\'s mark only.',
};

/** A mark the user made: Flip, Mirror and Unmake, each disabled with its reason where it cannot act. */
const MadeMarkTools: React.FC<{ zone: PcbZone; zones: readonly PcbZone[] }> = ({ zone, zones }) => {
  const board = useBoardStore((s) => s.activeBoard);
  const parts = useKeyboardStore((s) => s.parts);
  const unmakeMark = useKeyboardStore((s) => s.unmakeMark);
  const flipMark = useKeyboardStore((s) => s.flipMark);
  const mirrorMark = useKeyboardStore((s) => s.mirrorMark);
  const other = board ? otherHalfOf(board, zone.side) : null;
  const linked = board ? linkedHalfOf(board, zone.side) !== null : false;
  const twinZones = usePcbZones(other ?? zone.side);
  if (!zone.made) return null;
  const made = zone.made;
  const twin = other ? twinZones.find((z) => z.made && z.side === other && sameMembers(z.made.members, made.members)) : undefined;
  const standing = partsOnMark(parts, zone);
  const twinHolds = linked && twin && partsOnMark(parts, twin).length > 0 ? twin : null;
  const taken = zones.filter((z) => !z.made && z.use === 'unused' && z.members.some((id) => made.members.includes(id)));
  return (
    <>
      {taken.length > 0 && <FactList facts={[{ label: 'Set Unused for it', value: taken.map((z) => z.name).join(', ') }]} />}
      <MarkSwitch
        label="Flip"
        info={FLIP_INFO}
        on={made.flip}
        onChange={() => runMarkAction(() => flipMark(zone.id))}
        reason={made.symmetric ? null : 'Its members\' pattern is not the same turned half a turn, so a part on it fits one way only.'}
      />
      {!linked && (
        <div className="flex items-start gap-1.5">
          <MarkButton
            icon={FlipHorizontal2}
            label={other ? `Mirror to ${other === 'left' ? 'Left' : 'Right'}${twin ? ` (overwrites ${twin.markName ?? twin.id})` : ''}` : 'Mirror'}
            onClick={() => runMarkAction(() => mirrorMark(zone.id))}
            reason={other ? null : 'The board has one body: there is no other half to mirror to.'}
          />
          <InfoPopover title={MIRROR_INFO.title} content={MIRROR_INFO.content} />
        </div>
      )}
      <MarkButton
        icon={Ungroup}
        label="Unmake"
        tone="coral"
        title="Take this mark out: its pads and holes are selected again"
        onClick={() => runMarkAction(() => unmakeMark(zone.id))}
        reason={standing.length > 0 ? 'A part stands on it: take the part off first.'
          : twinHolds ? `A part stands on its twin on the ${twinHolds.side} half: take the part off first.` : null}
      />
    </>
  );
};

/** The faults of `zone` the card shows in the fault tone: a mount use none of whose holes is built. */
function faultsOf(zone: PcbZone): string[] {
  if (isMountUse(zone.use) && !zone.holes.some((hole) => hole.built === true)) {
    return [__LYKILL_SITE__
      ? 'None of its holes is built: Export board file refuses a mount with nothing built. Assign it again to build them.'
      : 'None of its holes is built: the Save refuses a mount with nothing built. Assign it again to build them.'];
  }
  return [];
}

const ZoneBody: React.FC<{ zone: SelectedZone }> = ({ zone }) => {
  const setMarkName = useKeyboardStore((s) => s.setMarkName);
  const zones = usePcbZones(zone.side);
  const found = zones.find((z) => z.kind === zone.kind && z.id === zone.id);
  if (!found) return null;
  const kind = found.made ? 'Mark made' : found.kind === 'footprint' ? 'Footprint' : 'Mounting hole';
  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-2 font-mono">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-cobalt font-bold">
        <span>{kind}</span>
        <InfoPopover title={INFO.title} content={INFO.content} />
        {zone.stack && <span className="ml-auto normal-case tracking-normal text-aurora">{`${zone.stack.at} of ${zone.stack.of} here`}</span>}
      </div>
      <NameField id={zone.id} name={found.markName} placeholder="Name this mark" onCommit={(name) => runMarkAction(() => setMarkName(zone.side, zone.id, name))} />
      <FactList facts={found.facts} />
      <AssignDropdown zone={found} />
      {faultsOf(found).map((fault) => <p key={fault} className={`text-2xs ${TONE_TEXT.coral} leading-snug`}>{fault}</p>)}
      <PartsOnMark zone={found} />
      <MadeMarkTools zone={found} zones={zones} />
    </div>
  );
};

/** The selected mark's card; nothing while a key is selected or no mark is. */
export const PcbZoneCard: React.FC = () => {
  const zone = useKeyboardStore((s) => (s.selectedKeyId ? null : s.selectedZone));
  if (!zone) return null;
  return <ZoneBody key={`${zone.kind}:${zone.id}:${zone.side}`} zone={zone} />;
};
