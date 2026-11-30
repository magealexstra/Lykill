/**
 * The Options menu's Quick Tips page: the mouse map (the buttons as the viewport's orbit reads them, `MOUSE_ACTS`) and
 * the hotkeys, the step keys as the keymap's layout prints them, read from the one bindings table
 * (`viewport/hotkeyBindings.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import {
  HOTKEY_GROUPS, HOTKEY_GROUP_TITLES, MOUSE_ACTS, STEP_GROUP_TITLE, STEP_MODIFIERS,
  rowLabelsOf, useHotkeyTable, type HotkeyTable, type MouseAct, type MouseInput,
} from '@/components/viewport/hotkeyBindings';
import { TONE_TEXT } from '@/components/common/toneSteps';

type MapRow = { input: string; does: string };

const MOUSE_INPUTS: readonly MouseInput[] = ['left', 'middle', 'right', 'wheel'];
const BUTTON_NAMES: Readonly<Record<MouseInput, string>> = { left: 'Left', middle: 'Middle', right: 'Right', wheel: 'Wheel' };

/** The rows an input bound to `act` gives the page. */
function mouseRowsOf(input: MouseInput, act: MouseAct): MapRow[] {
  const name = BUTTON_NAMES[input];
  const drag = input === 'wheel' ? name : `${name} drag`;
  switch (act) {
    case 'select': return [
      { input: `${name} click`, does: 'Select a key, part or bumpon' },
      { input: `${name} drag on a key, part or bumpon`, does: 'Move the selection on its plane' },
    ];
    case 'pan': return [{ input: drag, does: 'Pan the view' }];
    case 'orbit': return [{ input: drag, does: 'Orbit the view' }];
    case 'zoom': return [{ input: drag, does: 'Zoom the view' }];
  }
}

const MOUSE_MAP: readonly MapRow[] = [
  ...MOUSE_INPUTS.flatMap((input) => mouseRowsOf(input, MOUSE_ACTS[input])),
  { input: 'Ctrl or Cmd + click', does: 'Add to, or take from, the selection' },
  { input: 'Esc during a drag', does: 'Cancel the move' },
];

const TOUCH_MAP: readonly MapRow[] = [
  { input: 'One finger drag', does: 'Orbit the view' },
  { input: 'Two finger drag or pinch', does: 'Pan and zoom the view' },
  { input: 'Tap a key or part', does: 'Select it' },
];

export const sectionTitleClass = `text-2xs font-mono font-bold uppercase tracking-wider ${TONE_TEXT.cobalt}`;
export const keyChipClass = 'px-1.5 py-0.5 rounded bg-void border border-cobalt/30 text-pastel font-mono font-semibold text-2xs';

const MapRows: React.FC<{ rows: readonly MapRow[] }> = ({ rows }) => (
  <dl className="space-y-1">
    {rows.map((row) => (
      <div key={row.input} className="flex items-baseline justify-between gap-3">
        <dt className="text-pastel font-mono">{row.input}</dt>
        <dd className="text-wool text-right">{row.does}</dd>
      </div>
    ))}
  </dl>
);

/** The step keys as the table binds them now (the layout's, or the user's); an act with no key shows none. */
const StepChips: React.FC<{ table: HotkeyTable }> = ({ table }) => (
  <div className="space-y-1">
    <div className="text-wool">{STEP_GROUP_TITLE}</div>
    <div className="flex flex-wrap gap-1">
      {table.rows.filter((row) => row.kind === 'step').flatMap((row) => rowLabelsOf(row).map((label) => (
        <span key={row.id} className={keyChipClass} title={row.label}>{label}</span>
      )))}
    </div>
  </div>
);

export const OptionsTipsPage: React.FC = () => {
  const table = useHotkeyTable();
  return (
  <div className="space-y-3 text-xs">
    <section className="bg-forest/60 border border-cobalt/20 rounded-lg p-3 space-y-2">
      <h3 className={sectionTitleClass}>Mouse</h3>
      <MapRows rows={MOUSE_MAP} />
    </section>
    <section className="bg-forest/60 border border-cobalt/20 rounded-lg p-3 space-y-2">
      <h3 className={sectionTitleClass}>Touch</h3>
      <MapRows rows={TOUCH_MAP} />
    </section>
    <section className="bg-forest/60 border border-cobalt/20 rounded-lg p-3 space-y-2">
      <h3 className={sectionTitleClass}>Hotkeys</h3>
      <StepChips table={table} />
      {HOTKEY_GROUPS.filter((group) => group !== 'history').map((group) => {
        const rows = table.rows.filter((row) => row.group === group && row.when !== 'none');
        return (
          <div key={group} className="space-y-1">
            <div className="text-wool">{HOTKEY_GROUP_TITLES[group]}</div>
            <div className="flex flex-wrap gap-1">
              {rows.flatMap((row) => rowLabelsOf(row).map((label) => (
                <span key={`${row.id}-${label}`} className={keyChipClass} title={row.label}>{label}</span>
              )))}
            </div>
          </div>
        );
      })}
      <p className="text-wool">
        Shift steps {STEP_MODIFIERS.shift} times as far, Ctrl {STEP_MODIFIERS.ctrl} times.
        The Keyboard page lists every binding.
      </p>
    </section>
  </div>
  );
};
