/**
 * PartPickerModal.placement -- the picker's placement toggles for a part of the board: the half it goes to (Left, Both,
 * Right), the face of the PCB it mounts to (Mount: Top, Bottom; a PCB part on a PCB board only), the body it stands in
 * (Body: Wall, Faceplate; shown for a part offered both, `bodiesOf`, on a board whose parts stand on its walls) and which way its
 * components point (Face: Up, Down; greyed on a single-faced part, its stance following Mount). Each group is a chip
 * group (design system 5.2 B); the values are the picker's own until Apply.
 *
 * A part whose folder declares its variants as mountings (`variantsAre: 'mountings'`, the VIK breakout's Rear and Bottom)
 * has a Mounting group first: one entry per face, choosing which part of the card the pick is.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_DISABLED, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import type { PartComponents, PartHalves, PartMount } from '@/types/keyboardTypes.partSeat';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { PartBody } from '@/data/wallParts';
import type { PlacementView } from './partPicker.wallParts.types';

const GROUP_CLASS = 'flex items-center gap-1 p-1 bg-card/80 rounded-lg border border-glacier/20';

const chipClass = (active: boolean): string =>
  `px-3 py-1.5 text-xs font-mono font-medium rounded-md transition ${TONE_DISABLED} ${
    active
      ? `bg-forest ${TONE_SELECTED[TOOL_THEME.active]} ${TONE_TEXT[TOOL_THEME.active]} shadow-sm font-semibold`
      : `bg-transparent ${TONE_OPTION[TOOL_THEME.action]} hover:bg-card`
  }`;

interface ToggleProps<T extends string> {
  label: string;
  info: string;
  options: readonly { value: T; label: string }[];
  value: T;
  /** Values that cannot be chosen. */
  disabled?: readonly T[];
  onChange: (value: T) => void;
}

export function Toggle<T extends string>({ label, info, options, value, disabled = [], onChange }: ToggleProps<T>): React.ReactElement {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-wool">{label}</span>
      <InfoPopover title={label} content={info} />
      <div className={GROUP_CLASS} role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            disabled={disabled.includes(o.value)}
            onClick={() => onChange(o.value)}
            className={chipClass(value === o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const HALVES: readonly { value: PartHalves; label: string }[] = [
  { value: 'left', label: 'Left' }, { value: 'both', label: 'Both' }, { value: 'right', label: 'Right' },
];

interface HalfSelectorProps {
  value: PartHalves;
  /** A board of one body: Both only. */
  oneBody: boolean;
  /** The halves the viewport shows: with one half shown, that half only. */
  shown: BoardHalves;
  /** The halves that can be chosen, in place of what `oneBody` and `shown` allow (Save As: a one-half file offers its half and Both). */
  offered?: readonly PartHalves[];
  /** What choosing a half does, in the chip's title: `Apply the part to` (the picker's), or another verb. */
  action?: string;
  onChange: (value: PartHalves) => void;
}

/** The half the part goes to, beside Apply. */
export const HalfSelector: React.FC<HalfSelectorProps> = ({ value, oneBody, shown, offered, action = 'Apply the part to', onChange }) => (
  <div className={GROUP_CLASS} role="group" aria-label="Half">
    {HALVES.map((o) => {
      const off = offered ? !offered.includes(o.value) : oneBody ? o.value !== 'both' : shown !== 'both' && o.value !== shown;
      const offTitle = offered ? 'The board has no such half' : oneBody ? 'This board has one body' : `The ${shown} half alone is shown`;
      return (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          disabled={off}
          title={off ? offTitle : `${action} the ${o.label.toLowerCase()} ${o.value === 'both' ? 'halves' : 'half'}`}
          onClick={() => onChange(o.value)}
          className={chipClass(value === o.value)}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

interface PlacementTogglesProps {
  view: PlacementView;
  /** Mount applies: a PCB part on a PCB board. */
  showMount: boolean;
  /** Body applies: the part is offered both a wall and the faceplate (`bodiesOf`). */
  showBody: boolean;
  /** Face applies: every option but a bored part's (`takesPlacementChips`), whose face is the surface it is set in. */
  showFace: boolean;
  /** The faces the part is mounted by, where its folder declares several (`variantsAre: 'mountings'`); absent: one. */
  mountings?: { options: readonly { value: string; label: string }[]; value: string; onChange: (value: string) => void };
  /** A single-faced part: Face shows its declared stance, greyed, and cannot be changed. */
  faceLocked: boolean;
  onMount: (value: PartMount) => void;
  onBody: (value: PartBody) => void;
  onComponents: (value: PartComponents) => void;
}

const FACES: readonly { value: PartComponents; label: string }[] = [{ value: 'up', label: 'Up' }, { value: 'down', label: 'Down' }];

const BODIES: readonly { value: PartBody; label: string }[] = [{ value: 'wall', label: 'Wall' }, { value: 'faceplate', label: 'Faceplate' }];

/** The Mount, Body and Face toggles of the selected part. */
export const PlacementToggles: React.FC<PlacementTogglesProps> = ({ view, showMount, showBody, showFace, faceLocked, mountings, onMount, onBody, onComponents }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
    {mountings && (
      <Toggle
        label="Mounting"
        info="The face of the part that meets the wall. Each is a mount of its own: how deep it is set into the wall and the pads that reach the wall are the part's, per face."
        options={mountings.options}
        value={mountings.value}
        onChange={mountings.onChange}
      />
    )}
    {showMount && (
      <Toggle
        label="Mount"
        info="Top: the part mounts to the top face of the PCB. Bottom: to the underside, turned over through the PCB, its pins up through the board."
        options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]}
        value={view.mount}
        onChange={onMount}
      />
    )}
    {showBody && (
      <Toggle
        label="Body"
        info={`Wall: the part is set through a wall of the case, its front flush with the wall's outside. Faceplate: it is a socket of the faceplate, its band's top flush with the faceplate's top and its footprint the plate's hole, moved by its gizmo in the faceplate's plane and kept clear of every key by its keep-out box (Part Fit).`}
        options={BODIES}
        value={view.body}
        onChange={onBody}
      />
    )}
    {showFace && (
      <Toggle
        label="Face"
        info={faceLocked
          ? 'This part mounts one way only: its components point up on the top face of the PCB and down on the underside, so its face follows Mount.'
          : 'Up: components away from the PCB. Down: components toward it.'}
        options={FACES}
        value={view.components}
        disabled={faceLocked ? FACES.map((f) => f.value) : []}
        onChange={onComponents}
      />
    )}
  </div>
);
