/**
 * The part-info card: the DOF card's first part, the one place the app shows what the selection is and where it
 * stands, in every mode (a craft's selected part through the craft seam).
 * - The identity line: the name, the matrix seat (row and column), the body (a half, or a craft part's panel).
 * - The chart: six columns X, Y, Z, Pitch, Roll, Yaw, each in its axis's tone as the nudge buttons draw it
 *   (`common/toneSteps.ts`: X and Pitch coral, Y and Roll sage, Z and Yaw cobalt); the Board row (where the board declares the member), the Offset
 *   row (the manual delta over it) and a Reset per column (that axis's delta back to zero, `EditPartInfo.reset.ts`; a
 *   fingertip dot's tip offset through its seam, `EditKeyTab.tipDot.ts`).
 *   A cell shows the members' shared value, the mixed tag, or n/a where the axis does not apply.
 * - Auto Attach, for one selected part on a wall (hidden for a part in the faceplate or on a PCB): the part seated on
 *   the nearest wall where the most of its pads join (`EditPartInfo.attach.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Anchor, Hash, RefreshCw } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { MixedTag, useCraftEditSource, usePlaneEditSource } from './EditKeyTab.group';
import { CHART_AXES, usePartInfo, type ChartCell } from './EditPartInfo.read';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';
import { resetChartAxis } from './EditPartInfo.reset';
import { autoAttachPart } from './EditPartInfo.attach';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { MOUNT_REACH_MM } from '@/components/viewport/mountToWall/mountToWall.types';
import { AXIS_TONES } from './EditNudgeSection.axes';
import { useFlatLevelReason } from './EditNudgeSection.flatLevel';
import { useSelectionGroup } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

const CHART_TEXT = 'Where the selection stands, one column per axis: X, Y and Z in mm, Pitch, Roll and Yaw in degrees, in the half\'s own axes (X and Pitch red, Y and Roll green, Z and Yaw blue, as the gizmo draws them). Board is where the board declares it: a key\'s switch in the board file (Z and the tilts only where the file sets the pose; a flat file has none), a part\'s seat in the file, else the seat its case finds by default; a craft part\'s place on its panel. Offset is the manual delta over that: a key\'s adjustment, a part\'s move off its seat. Reset under a column puts that axis\'s offset back to zero on every selected member, the other axes kept, one undo step; under Both Halves each key\'s twin too. A part on a wall goes back as far as its wall lets it. On the Flat level a finger key holds no height and no tilt, so the Reset under Z, Pitch and Roll is off there. With several members a cell shows the value they share, MIXED where they differ. n/a: the axis does not apply to the mode, the board or the part (a PCB part moves on the board\'s plane; a craft part stands in its panel and has no offset). A fingertip dot: Offset is where you rest that fingertip against where the hand model rests it, in mm: spread under X (toward the board\'s centre), setback under Y (away from you) and height under Z (up); it has no Board row.';

/** A chart cell's text: a value, the mixed tag, or n/a. */
const Cell: React.FC<{ cell: ChartCell; axis: number; signed: boolean }> = ({ cell, axis, signed }) => (
  <div className={`py-1 px-0.5 rounded bg-forest text-center font-mono text-2xs min-w-0 ${TONE_BORDER[AXIS_TONES[axis]]}`}>
    {cell.kind === 'mixed' ? <MixedTag compact />
      : cell.kind === 'na' ? <span className="text-wool/40">n/a</span>
        : <span className={TONE_TEXT[AXIS_TONES[axis]]}>{signed && cell.value >= 0 ? '+' : ''}{cell.value.toFixed(2)}</span>}
  </div>
);

/** A row's six cells for a part with no seat read (its box cannot be made): one line in their place. */
const NotSeated: React.FC = () => (
  <div className="col-span-6 py-1 px-0.5 rounded bg-forest text-center font-mono text-2xs text-wool/40">not seated</div>
);

/** The chart columns of lift and tilt: Z, Pitch and Roll. */
const LIFT_TILT_AXES: ReadonlySet<number> = new Set([2, 3, 4]);

const ROW_LABEL ='text-3xs uppercase font-bold tracking-wider text-wool/70 self-center';

const ATTACH_TEXT = `Sets the selected part into the wall nearest where it stands now: square to that wall, its face flush with the wall's outer face as a snapped part stands, its height kept. It then slides along that wall, up to ${MOUNT_REACH_MM} mm either way, to the place where the most of its pads reach a wall, the nearest such place on a tie, clear of the other parts; a part with no pads stays where it stands on that wall. A notice says which wall and how many pads joined. Adjust from there with the gizmo. One undo step.`;

/**
 * The Auto Attach button (a `div` with `role="button"`: the InfoPopover's trigger inside is itself a button): (i) at the
 * left, the name, the icon at the right, on the Edit menu's tone steps. Enter and Space act only on the outer control.
 */
const AutoAttachButton: React.FC<{ part: SelectedPart }> = ({ part }) => (
  <div
    role="button"
    tabIndex={0}
    onClick={() => autoAttachPart(part)}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      autoAttachPart(part);
    }}
    className={`flex items-center gap-2 min-w-0 py-2 px-3 rounded-lg bg-forest font-mono text-xs font-semibold text-wool hover:text-pastel transition cursor-pointer select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-aurora/50 ${TONE_BORDER.aurora} ${TONE_HOVER.aurora}`}
  >
    <InfoPopover title="Auto Attach" content={ATTACH_TEXT} />
    <span className="flex-1 min-w-0 truncate text-left">Auto Attach</span>
    <Anchor className="w-3.5 h-3.5 shrink-0 text-aurora" />
  </div>
);

export const EditPartInfo: React.FC = () => {
  const info = usePartInfo();
  const group = useSelectionGroup();
  const craft = useCraftEditSource();
  // A fingertip dot's Reset puts that axis of its tip offset back to zero.
  const plane = usePlaneEditSource();
  const tip = plane?.tip ?? null;
  // A finger key on the Flat level holds no height and no tilt: the Reset of Z, Pitch and Roll is off with the stepper's reason.
  const flatReason = useFlatLevelReason(plane || craft ? [] : group.members);
  // A column's Reset acts where a member is off on its axis; a craft part has no offset, so none acts there.
  const resetOf = (axis: number): void => {
    if (!tip) resetChartAxis(axis, group.isGroup ? group.ids : null, group.parts);
    else if (axis <= 2) tip.resetAxis(axis as 0 | 1 | 2);
  };
  // Auto Attach is one wall part's: the list is read so the button follows a part moved between a wall and the faceplate.
  useKeyboardStore((s) => s.parts);
  const wallPart = !craft && !group.isGroup && group.parts.length === 1 && partCategoryOf(useKeyboardStore.getState(), group.parts[0]) === 'wall' ? group.parts[0] : null;

  return (
    <div className="space-y-2">
      {/* The identity line */}
      <div className="p-2 rounded-lg bg-forest/60 border border-cobalt/20 flex items-center gap-2 text-xs font-mono min-w-0">
        <Hash className="w-3.5 h-3.5 text-aurora flex-shrink-0" />
        <span className={`truncate ${info.name === null ? 'text-wool/70' : 'font-bold text-aurora'}`}>
          {info.name ?? (craft ? 'No Part Selected' : 'Nothing Selected')}
        </span>
        {info.memberIds && (
          <InfoPopover
            title="Selected Members"
            content={`${info.memberIds.join(', ')}. Ctrl-click (Cmd-click on a Mac) a key or a part to add it or take it out; a plain click selects one. A selection holds one kind of connection: keys and faceplate parts, parts on a wall, or PCB parts. The gizmo moves the selected members only, by the same offset, and turns them about their centre; the Column, Row and Thumb buttons do not apply to a group. Under Both Halves each key's mirror follows; under one half only that half's keys can be selected. One drag is one undo step.`}
          />
        )}
        <span className="ml-auto flex items-center gap-1 text-2xs text-wool whitespace-nowrap">
          <span>Row</span>
          {info.row.kind === 'mixed' ? <MixedTag compact /> : <span className="text-pastel">{info.row.kind === 'value' ? info.row.value : 'n/a'}</span>}
          <span className="ml-1">Col</span>
          {info.col.kind === 'mixed' ? <MixedTag compact /> : <span className="text-pastel">{info.col.kind === 'value' ? info.col.value : 'n/a'}</span>}
        </span>
        <span className="bg-forest border border-cobalt/25 text-wool text-2xs font-semibold uppercase px-2 py-0.5 rounded whitespace-nowrap">
          {info.body}
        </span>
      </div>

      {/* The chart */}
      <div className="p-2 rounded-lg bg-forest/60 border border-cobalt/20 grid grid-cols-[auto_repeat(6,minmax(0,1fr))] gap-1">
        <span className={`${ROW_LABEL} flex items-center gap-1`}>
          <InfoPopover title="Board and Offset" content={CHART_TEXT} />
        </span>
        {CHART_AXES.map(({ label }, i) => (
          <span key={label} className={`text-center font-mono text-2xs font-bold ${TONE_TEXT[AXIS_TONES[i]]}`}>
            {label}
          </span>
        ))}
        <span className={ROW_LABEL}>Board</span>
        {info.unseated ? <NotSeated />
          : info.board.map((cell, i) => <Cell key={CHART_AXES[i].label} cell={cell} axis={i} signed={false} />)}
        <span className={ROW_LABEL}>Offset</span>
        {info.unseated ? <NotSeated />
          : info.offset.map((cell, i) => <Cell key={CHART_AXES[i].label} cell={cell} axis={i} signed />)}
        <span className={ROW_LABEL}>Reset</span>
        {CHART_AXES.map(({ label }, i) => {
          const flatOff = flatReason !== null && LIFT_TILT_AXES.has(i);
          return (
            <button
              key={label}
              type="button"
              disabled={craft !== null || flatOff || !info.offAxis[i]}
              onClick={() => resetOf(i)}
              title={flatOff ? flatReason : `Put the ${label} offset back to zero`}
              className={`py-1 rounded bg-forest flex items-center justify-center transition hover:bg-forest-surface ${TONE_DISABLED} ${TONE_BORDER[AXIS_TONES[i]]} ${TONE_HOVER[AXIS_TONES[i]]} ${TONE_TEXT[AXIS_TONES[i]]}`}
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          );
        })}
      </div>

      {wallPart && <AutoAttachButton part={wallPart} />}
    </div>
  );
};
