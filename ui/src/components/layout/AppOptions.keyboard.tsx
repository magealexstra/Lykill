/**
 * The Options menu's Keyboard page: the hotkey table, every row rebound by click then tap. The step keys come first
 * (the cluster in use and the layout it is read through, the pick of the user's own layout, Fix WASD, then the step
 * rows), then every other row of `viewport/hotkeyBindings.ts` by group, then the step modifiers.
 *
 * A row clicked is armed (one at a time); the next key pressed, with its modifiers, is the row's key and chord
 * (`useKeyCapture`, `AppOptions.keyboard.row.tsx`). A key already on another row live at the same time moves to the
 * row being set; the row that lost it shows no key and the name of the row that took it (`overridesWith`). The
 * override map is saved with the project (`hotkeyOverrides`); Reset all, at the foot of the page, clears it, every row
 * back to its default. Two step rows on one cluster letter are marked shared: the first in the list runs.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useCallback, useState } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { HotkeyBindId, KeyChord } from '@/types/keyboardTypes';
import {
  HOTKEY_GROUPS,
  HOTKEY_GROUP_TITLES,
  STEP_CLUSTER_NAMES,
  STEP_GROUP_TITLE,
  STEP_MODIFIERS,
  rowNameOf,
  sameChord,
  useHotkeyTable,
  type BoundRow,
  type HotkeyTable,
} from '@/components/viewport/hotkeyBindings';
import { overridesWith } from '@/components/viewport/hotkeyBindings.edit';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { keyChipClass, sectionTitleClass } from './AppOptions.tips';
import { UserLayoutPick } from './AppOptions.keyboard.layoutPick';
import { HotkeyRow, useKeyCapture } from './AppOptions.keyboard.row';

const groupClass = 'bg-forest/60 border border-cobalt/20 rounded-lg p-3 space-y-2';

/** What the rows need of the page's one armed row. */
interface ArmedProps {
  table: HotkeyTable;
  armed: HotkeyBindId | null;
  onToggle: (id: HotkeyBindId) => void;
}

/** A row with its marks: shared with another step row, and the name of the row that took its key. */
const RowOf: React.FC<ArmedProps & { row: BoundRow }> = ({ table, armed, onToggle, row }) => {
  const shared = row.kind === 'step' && row.keys.length > 0
    && table.rows.some((other) => other.kind === 'step' && other.id !== row.id && other.keys.includes(row.keys[0]) && sameChord(other.chord, row.chord));
  const taker = row.takenBy === null ? undefined : table.rows.find((other) => other.id === row.takenBy);
  return (
    <HotkeyRow
      row={row}
      armed={armed === row.id}
      shared={shared}
      takenByName={taker ? rowNameOf(taker) : null}
      onToggle={() => onToggle(row.id)}
    />
  );
};

/** The step keys' section: the cluster in use, Fix WASD and the step rows. */
const StepKeysSection: React.FC<ArmedProps> = (props) => {
  const { table } = props;
  const { stepKeys } = table;
  const fixWasd = useKeyboardStore((s) => s.fixWasd);
  return (
    <section className={groupClass}>
      <h3 className={sectionTitleClass}>{STEP_GROUP_TITLE}</h3>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-wool">Cluster in use</span>
        <span className="text-pastel font-mono text-right">
          {`${STEP_CLUSTER_NAMES[stepKeys.cluster]}, read through ${stepKeys.layoutName ?? 'the US legends'}${stepKeys.ownLayout ? ' (your own layout)' : ''}`}
        </span>
      </div>
      <UserLayoutPick />
      <div className="flex items-center justify-between gap-3">
        <span className="text-wool">QWERTY on the home-row cluster</span>
        <button
          type="button"
          disabled={!stepKeys.printsQwerty}
          aria-pressed={fixWasd}
          title={stepKeys.printsQwerty
            ? 'W A S D, R F, Q E move to E D S F, T G, W R'
            : 'The layout does not print QWERTY on W A S D: its cluster is the home row'}
          onClick={() => useKeyboardStore.setState({ fixWasd: !fixWasd })}
          className={`min-h-9 px-3 rounded-lg bg-forest font-mono text-xs transition ${TONE_DISABLED} ${
            fixWasd ? `${TONE_SELECTED.cobalt} ${TONE_TEXT.cobalt} font-bold` : `${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt} text-wool hover:text-pastel`
          }`}
        >
          Fix WASD
        </button>
      </div>
      <ul className="space-y-1.5">
        {table.rows.filter((row) => row.kind === 'step').map((row) => <RowOf key={row.id} {...props} row={row} />)}
      </ul>
    </section>
  );
};

/** The page's Reset all: every row of the table back to its default; off while no row is overridden. */
const ResetAll: React.FC = () => {
  const overridden = useKeyboardStore((s) => Object.keys(s.hotkeyOverrides).length > 0);
  return (
    <div className="flex justify-end">
      <button
        type="button"
        disabled={!overridden}
        title="Every key of every row back to its default"
        onClick={() => useKeyboardStore.setState({ hotkeyOverrides: {} })}
        className={`min-h-9 px-3 rounded-lg bg-forest font-mono text-xs text-wool hover:text-coral transition ${TONE_BORDER.cobalt} ${TONE_HOVER.coral} ${TONE_DISABLED}`}
      >
        Reset all
      </button>
    </div>
  );
};

export const OptionsKeyboardPage: React.FC = () => {
  const table = useHotkeyTable();
  const [armed, setArmed] = useState<HotkeyBindId | null>(null);
  const onToggle = useCallback((id: HotkeyBindId) => setArmed((now) => (now === id ? null : id)), []);
  const onCancel = useCallback(() => setArmed(null), []);
  const onTap = useCallback((key: string, chord: KeyChord) => {
    if (armed === null) return;
    useKeyboardStore.setState((s) => ({ hotkeyOverrides: overridesWith(table, s.hotkeyOverrides, armed, key, chord) }));
    setArmed(null);
  }, [armed, table]);
  useKeyCapture(armed !== null, onTap, onCancel);
  const props: ArmedProps = { table, armed, onToggle };
  return (
    <div className="space-y-3 text-xs">
      <StepKeysSection {...props} />
      {HOTKEY_GROUPS.map((group) => (
        <section key={group} className={groupClass}>
          <h3 className={sectionTitleClass}>{HOTKEY_GROUP_TITLES[group]}</h3>
          <ul className="space-y-1.5">
            {table.rows.filter((row) => row.group === group).map((row) => <RowOf key={row.id} {...props} row={row} />)}
          </ul>
        </section>
      ))}
      <section className="bg-forest/60 border border-cobalt/20 rounded-lg p-3 space-y-1">
        <h3 className={sectionTitleClass}>Step modifiers</h3>
        <div className="flex justify-between gap-3">
          <span className={keyChipClass}>Shift</span>
          <span className="text-wool">{`${STEP_MODIFIERS.shift} times the step`}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className={keyChipClass}>Ctrl</span>
          <span className="text-wool">{`${STEP_MODIFIERS.ctrl} times the step`}</span>
        </div>
      </section>
      <ResetAll />
    </div>
  );
};
