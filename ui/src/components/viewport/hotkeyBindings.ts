/**
 * The viewport's hotkey bindings: ONE TABLE, read by the key handler (`useViewportHotkeys.ts`), by the header's undo /
 * redo listener, by the craft's Delete key and by the Options menu's pages, each through the same match
 * (`matchHotkey`). No row is matched by a key written anywhere else.
 *
 * A row names the keys that run it (lower-case `KeyboardEvent.key` values), its chord (the modifiers it is pressed
 * with: Ctrl or Cmd, Shift, Alt), when it is live (always, only with a selection, only with none) and the group the
 * pages list it under. The user's override map (`hotkeyOverrides`, saved with the project) gives a row one key and
 * chord of its own over its defaults, or no key (`overridesWith`, `hotkeyBindings.edit.ts`).
 *
 * THE STEP ROWS are the cluster's: one physical cluster, read through the letters the user's own layout prints there
 * (the Options menu's choice, `userKeyboardLayout`), else the open board's keymap layout (`stepKeysOf`): the home-row
 * cluster, QWERTY's E D S F for plus and minus Y, minus and plus X, T G for plus and minus Z, W R for the turn about
 * Z (Workman prints R H S T, B G, D W). A layout that prints QWERTY's letters there takes W A S D, R F, Q E instead,
 * until Fix WASD (`fixWasd`) moves it to the home-row cluster. The turns about X and Y (pitch, roll) sit on the left
 * edge of the home-row cluster, QWERTY's Q A for minus and plus pitch, Z C for minus and plus roll (Workman prints
 * Q A Z M); the W A S D cluster has no place for them and they start with no key there. A
 * step row is live with a selection; Shift steps five times as far and Ctrl a fifth, the modifiers its chord does not
 * hold.
 *
 * THE MATCH: among the live rows whose key and chord the event carries, the row with the longest chord wins, and a
 * step row before a row of the table. A row with no chord leaves Shift to the key's character (a Shift-typed symbol
 * is the key, not a chord) and, unless it is `plain`, to the user; Alt and Ctrl or Cmd must be as the chord says.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import type { HotkeyBindId, HotkeyOverrides, HotkeyRowId, KeyChord, StepKeyAct } from '@/types/keyboardTypes';
import type { LykillKeymap } from '@/types/lykillBoard';
import { arrangementsOf, findLanguage, keymapLayoutIds, keymapLayoutName } from '@/data/layouts';
import { canonicalKey, keycapCharacters, placementOf } from '@/data/layouts/layouts.placement';
import { userLayoutKeymap } from '@/data/layouts/layouts.userChoice';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { useShownKeymap } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import { selectionMembersOf } from '@/stores/keyboardStore/selectionActions';
import { activeTipDotOf } from '@/types/keyboardTypes.tipDots';

type HotkeyAct =
  | 'deselect' | 'remove' | 'addFirst'
  | 'scopeKey' | 'scopeColumn' | 'scopeCluster' | 'scopeRow'
  | 'toolTranslate' | 'toolRotate' | 'toolSelect'
  | 'undo' | 'redo';

type HotkeyGroup = 'scope' | 'tool' | 'edit' | 'history';

const CHORD_NONE: KeyChord = { ctrl: false, shift: false, alt: false };
const CHORD_CTRL: KeyChord = { ctrl: true, shift: false, alt: false };
const CHORD_CTRL_SHIFT: KeyChord = { ctrl: true, shift: true, alt: false };

/** When a row is live: `always`, only with a selection, or only with nothing selected. */
export type HotkeyWhen = 'always' | 'selection' | 'none';

export const WHEN_LABELS: Readonly<Record<HotkeyWhen, string>> = {
  always: '',
  selection: 'with a selection',
  none: 'with nothing selected',
};

interface HotkeyBinding {
  id: HotkeyRowId;
  act: HotkeyAct;
  keys: readonly string[];
  when: HotkeyWhen;
  group: HotkeyGroup;
  label: string;
  /** The modifiers the default keys are pressed with; absent on a plain key. */
  chord?: KeyChord;
  /** True when Shift held cancels the row (the scope and tool keys). */
  plain?: boolean;
}

/** The step keys' title on the pages, listed before the table's groups. */
export const STEP_GROUP_TITLE = 'Move and turn the selection';

export const HOTKEY_GROUP_TITLES: Readonly<Record<HotkeyGroup, string>> = {
  scope: 'Selection scope',
  tool: 'Transform tool',
  edit: 'Edit',
  history: 'History',
};

/** Every row but the step rows, which are the cluster's (`stepKeysOf`). */
const HOTKEYS: readonly HotkeyBinding[] = [
  { id: 'scopeKey', act: 'scopeKey', keys: ['k'], when: 'always', group: 'scope', label: 'Scope: key', plain: true },
  { id: 'scopeColumn', act: 'scopeColumn', keys: ['c'], when: 'always', group: 'scope', label: 'Scope: column', plain: true },
  { id: 'scopeCluster', act: 'scopeCluster', keys: ['l'], when: 'always', group: 'scope', label: 'Scope: cluster', plain: true },
  { id: 'scopeRow', act: 'scopeRow', keys: ['r'], when: 'none', group: 'scope', label: 'Scope: row' },
  { id: 'toolTranslate', act: 'toolTranslate', keys: ['g', 't'], when: 'always', group: 'tool', label: 'Tool: translate', plain: true },
  { id: 'toolRotate', act: 'toolRotate', keys: ['m'], when: 'always', group: 'tool', label: 'Tool: rotate', plain: true },
  { id: 'toolSelectNone', act: 'toolSelect', keys: ['q', 's'], when: 'none', group: 'tool', label: 'Tool: select' },
  { id: 'toolTranslateNone', act: 'toolTranslate', keys: ['w'], when: 'none', group: 'tool', label: 'Tool: translate' },
  { id: 'toolRotateNone', act: 'toolRotate', keys: ['e'], when: 'none', group: 'tool', label: 'Tool: rotate' },
  { id: 'addFirst', act: 'addFirst', keys: ['+', '='], when: 'always', group: 'edit', label: 'Add at the first free plus' },
  { id: 'remove', act: 'remove', keys: ['delete', 'backspace'], when: 'always', group: 'edit', label: 'Remove the selection' },
  { id: 'deselect', act: 'deselect', keys: ['escape'], when: 'always', group: 'edit', label: 'Clear the selection' },
  { id: 'undo', act: 'undo', keys: ['z'], when: 'always', group: 'history', label: 'Undo', chord: CHORD_CTRL },
  { id: 'redo', act: 'redo', keys: ['y'], when: 'always', group: 'history', label: 'Redo', chord: CHORD_CTRL },
  { id: 'redoShifted', act: 'redo', keys: ['z'], when: 'always', group: 'history', label: 'Redo (shifted)', chord: CHORD_CTRL_SHIFT },
];

/** What a mouse input does in the viewport: select (its drag on a member moves the selection), pan, orbit or zoom. */
export type MouseAct = 'select' | 'pan' | 'orbit' | 'zoom';

/** The mouse inputs the viewport reads. */
export type MouseInput = 'left' | 'middle' | 'right' | 'wheel';

/**
 * THE MOUSE MAP, read by the canvas's orbit (`canvasShell/canvasShell.scene.tsx`) and the Quick Tips page: left
 * selects, and a left drag on a key, a part or a foot moves the selection (`SelectionGizmo.directDrag.ts`); middle
 * pans, right orbits, the wheel zooms.
 */
export const MOUSE_ACTS: Readonly<Record<MouseInput, MouseAct>> = {
  left: 'select',
  middle: 'pan',
  right: 'orbit',
  wheel: 'zoom',
};

/** The step multipliers a held modifier gives every step key. */
export const STEP_MODIFIERS = { shift: 5.0, ctrl: 0.2 } as const;

/** The groups the pages list, in order. */
export const HOTKEY_GROUPS: readonly HotkeyGroup[] = ['scope', 'tool', 'edit', 'history'];

// ---------------------------------------------------------------------------
// The step keys
// ---------------------------------------------------------------------------

/** The eight acts both clusters place (the W A S D test reads them); pitch and roll are placed by the home row alone. */
const CLUSTER_ACTS: readonly StepKeyAct[] = [
  'stepPlusY', 'stepMinusY', 'stepMinusX', 'stepPlusX', 'stepPlusZ', 'stepMinusZ', 'yawMinus', 'yawPlus',
];

/** The step acts, in the order the pages list them. */
const STEP_ACTS: readonly StepKeyAct[] = [...CLUSTER_ACTS, 'pitchMinus', 'pitchPlus', 'rollMinus', 'rollPlus'];

const STEP_LABELS: Readonly<Record<StepKeyAct, string>> = {
  stepPlusY: 'Step +Y',
  stepMinusY: 'Step -Y',
  stepMinusX: 'Step -X',
  stepPlusX: 'Step +X',
  stepPlusZ: 'Step +Z',
  stepMinusZ: 'Step -Z',
  yawMinus: 'Turn -Z (yaw)',
  yawPlus: 'Turn +Z (yaw)',
  pitchMinus: 'Turn -X (pitch)',
  pitchPlus: 'Turn +X (pitch)',
  rollMinus: 'Turn -Y (roll)',
  rollPlus: 'Turn +Y (roll)',
};

/** The two physical clusters: QWERTY's W A S D, R F, Q E, and the home row's E D S F, T G, W R with Q A, Z C for the
 * pitch and the roll. */
type StepCluster = 'wasd' | 'homeRow';

export const STEP_CLUSTER_NAMES: Readonly<Record<StepCluster, string>> = { wasd: 'W A S D', homeRow: 'Home row' };

/** A key's place on the layouts' grid: the top letter row (1), the home row (2) or the bottom row (3), by QWERTY's
 * columns (0 is Q, A, Z). */
interface GridPlace {
  row: 1 | 2 | 3;
  col: number;
}

const place = (row: 1 | 2 | 3, col: number): GridPlace => ({ row, col });

/** Each cluster's place for each act it places; an act a cluster leaves out starts with no key there. */
const CLUSTER_PLACES: Readonly<Record<StepCluster, Readonly<Partial<Record<StepKeyAct, GridPlace>>>>> = {
  wasd: {
    stepPlusY: place(1, 1), stepMinusY: place(2, 1), stepMinusX: place(2, 0), stepPlusX: place(2, 2),
    stepPlusZ: place(1, 3), stepMinusZ: place(2, 3), yawMinus: place(1, 0), yawPlus: place(1, 2),
  },
  homeRow: {
    stepPlusY: place(1, 2), stepMinusY: place(2, 2), stepMinusX: place(2, 1), stepPlusX: place(2, 3),
    stepPlusZ: place(1, 4), stepMinusZ: place(2, 4), yawMinus: place(1, 1), yawPlus: place(1, 3),
    pitchMinus: place(1, 0), pitchPlus: place(2, 0), rollMinus: place(3, 0), rollPlus: place(3, 2),
  },
};

/** QMK's key at each place of the clusters on a US board: what a position binds where the keymap names no layout. */
const US_KEYS: Readonly<Record<1 | 2 | 3, readonly string[]>> = {
  1: ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T'],
  2: ['KC_A', 'KC_S', 'KC_D', 'KC_F', 'KC_G'],
  3: ['KC_Z', 'KC_X', 'KC_C', 'KC_V', 'KC_B'],
};

/** The US letter at `at` (QMK's own legend). */
const usLetterAt = (at: GridPlace): string | null => US_KEYS[at.row][at.col]?.slice(3).toLowerCase() ?? null;

/**
 * The lower-case character the keymap's layout prints at each place: the key its layout binds there (a Latin
 * arrangement moves the keys, `placementOf`) as the language's host prints it. A keymap that names no layout, or one
 * no layout has, prints QMK's own legends: the US letters.
 */
function printedLettersOf(keymap: LykillKeymap | undefined): (at: GridPlace) => string | null {
  const ids = keymapLayoutIds(keymap);
  const language = ids ? findLanguage(ids.language) : undefined;
  const arrangement = language && ids?.arrangement ? arrangementsOf(language).find((a) => a.id === ids.arrangement) : undefined;
  if (!language || (ids?.arrangement && !arrangement)) return usLetterAt;
  const characters = keycapCharacters(language, arrangement ?? null);
  const placement = arrangement ? placementOf(language, arrangement) : null;
  return (at) => {
    const key = placement ? placement[at.row]?.[at.col] : US_KEYS[at.row][at.col];
    const printed = key ? characters.get(canonicalKey(key)) : undefined;
    return printed ? printed.toLowerCase() : null;
  };
}

/** The step keys in use: the cluster, its letter for each act, and the key each act runs on. */
interface StepKeys {
  /** The layout the letters are read through, by name; null where it names none (the US legends). */
  layoutName: string | null;
  /** True when that layout is the user's own (the Options menu's choice), false when it is the shown keymap's. */
  ownLayout: boolean;
  cluster: StepCluster;
  /** True when the layout prints QWERTY's letters on the W A S D cluster, the one case Fix WASD changes. */
  printsQwerty: boolean;
  /** The letter the layout prints at each act's place in the cluster; null where it prints none, or the cluster gives
   * the act no place (pitch and roll in W A S D). */
  clusterKeys: Readonly<Record<StepKeyAct, string | null>>;
  /** The key each act runs on: the override's key, else the cluster's; null with none. */
  keys: Readonly<Record<StepKeyAct, string | null>>;
  /** The chord each act's key is pressed with: the override's, else none. */
  chords: Readonly<Record<StepKeyAct, KeyChord>>;
}

const recordOf = <T>(value: (act: StepKeyAct) => T): Record<StepKeyAct, T> =>
  Object.fromEntries(STEP_ACTS.map((act) => [act, value(act)])) as Record<StepKeyAct, T>;

/**
 * The step keys for the layout in use, Fix WASD and the override map. The layout is the user's own (`userLayout`, the
 * Options menu's choice) when it names one the app has, else `keymap`'s, the open board's.
 */
function stepKeysOf(
  keymap: LykillKeymap | undefined,
  userLayout: string | null | undefined,
  fixWasd: boolean,
  overrides: HotkeyOverrides,
): StepKeys {
  const own = userLayoutKeymap(userLayout);
  const read = own ?? keymap;
  const printed = printedLettersOf(read);
  const wasd = CLUSTER_PLACES.wasd;
  const printsQwerty = CLUSTER_ACTS.every((act) => { const at = wasd[act]; return at !== undefined && printed(at) === usLetterAt(at); });
  const cluster: StepCluster = printsQwerty && !fixWasd ? 'wasd' : 'homeRow';
  const places = CLUSTER_PLACES[cluster];
  const clusterKeys = recordOf((act) => { const at = places[act]; return at ? printed(at) : null; });
  return {
    layoutName: keymapLayoutName(read),
    ownLayout: own !== undefined,
    cluster,
    printsQwerty,
    clusterKeys,
    keys: recordOf((act) => {
      const override = overrides[act];
      return override ? override.key : clusterKeys[act];
    }),
    chords: recordOf((act) => overrides[act]?.chord ?? CHORD_NONE),
  };
}

// ---------------------------------------------------------------------------
// The table, as bound now
// ---------------------------------------------------------------------------

/** A row of the table as bound now: its keys and chord (the override's, else the default's), and what it was given. */
interface BoundRowBase {
  id: HotkeyBindId;
  label: string;
  when: HotkeyWhen;
  /** True when Shift held cancels the row. */
  plain: boolean;
  /** The keys that run it now; none when it has no key. */
  keys: readonly string[];
  chord: KeyChord;
  defaultKeys: readonly string[];
  defaultChord: KeyChord;
  overridden: boolean;
  /** The row that took this row's key, while this row has none because of it. */
  takenBy: HotkeyBindId | null;
}

export type BoundRow =
  | (BoundRowBase & { kind: 'step'; act: StepKeyAct; group: null })
  | (BoundRowBase & { kind: 'table'; act: HotkeyAct; group: HotkeyGroup });

/** The table as bound now: the step keys in use and every row, the step rows first. */
export interface HotkeyTable {
  stepKeys: StepKeys;
  rows: readonly BoundRow[];
}

/** The whole table for the layout in use, Fix WASD and the override map. */
function hotkeyTableOf(
  keymap: LykillKeymap | undefined,
  userLayout: string | null | undefined,
  fixWasd: boolean,
  overrides: HotkeyOverrides,
): HotkeyTable {
  const stepKeys = stepKeysOf(keymap, userLayout, fixWasd, overrides);
  const stepRows: BoundRow[] = STEP_ACTS.map((act) => {
    const key = stepKeys.keys[act];
    const clusterKey = stepKeys.clusterKeys[act];
    return {
      kind: 'step', id: act, act, group: null, label: STEP_LABELS[act], when: 'selection', plain: false,
      keys: key === null ? [] : [key],
      chord: stepKeys.chords[act],
      defaultKeys: clusterKey === null ? [] : [clusterKey],
      defaultChord: CHORD_NONE,
      overridden: overrides[act] !== undefined,
      takenBy: overrides[act]?.takenBy ?? null,
    };
  });
  const tableRows: BoundRow[] = HOTKEYS.map((row) => {
    const override = overrides[row.id];
    return {
      kind: 'table', id: row.id, act: row.act, group: row.group, label: row.label, when: row.when, plain: row.plain === true,
      keys: override ? (override.key === null ? [] : [override.key]) : row.keys,
      chord: override ? override.chord : row.chord ?? CHORD_NONE,
      defaultKeys: row.keys,
      defaultChord: row.chord ?? CHORD_NONE,
      overridden: override !== undefined,
      takenBy: override?.takenBy ?? null,
    };
  });
  return { stepKeys, rows: [...stepRows, ...tableRows] };
}

/** The table in use now: the user's layout else the open board's keymap layout, Fix WASD and the override map. */
export function useHotkeyTable(): HotkeyTable {
  const keymap = useShownKeymap();
  const userLayout = useKeyboardStore((s) => s.userKeyboardLayout);
  const fixWasd = useKeyboardStore((s) => s.fixWasd);
  const overrides = useKeyboardStore((s) => s.hotkeyOverrides);
  return useMemo(() => hotkeyTableOf(keymap, userLayout, fixWasd, overrides), [keymap, userLayout, fixWasd, overrides]);
}

/** The step keys in use now (`useHotkeyTable`). */
export function useStepKeys(): StepKeys {
  return useHotkeyTable().stepKeys;
}

// ---------------------------------------------------------------------------
// The match
// ---------------------------------------------------------------------------

/** The parts of a key event the match reads. */
export interface KeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** A character that is not a cased letter or a space: Shift made it, so the character is the key and Shift no chord. */
const isShiftedSymbol = (key: string): boolean => key.length === 1 && key !== ' ' && key.toLowerCase() === key.toUpperCase();

/** The key an event carries, as the table names keys. */
export const keyOf = (event: Pick<KeyEventLike, 'key'>): string => event.key.toLowerCase();

/** The chord an event carries: Ctrl or Cmd, Shift (not the Shift that typed a symbol), Alt. */
export function chordOf(event: KeyEventLike): KeyChord {
  return { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey && !isShiftedSymbol(event.key), alt: event.altKey };
}

export const sameChord = (a: KeyChord, b: KeyChord): boolean => a.ctrl === b.ctrl && a.shift === b.shift && a.alt === b.alt;

const chordLength = (chord: KeyChord): number => Number(chord.ctrl) + Number(chord.shift) + Number(chord.alt);

/** True when a row is live: its `when` against the selection. */
const isLive = (when: HotkeyWhen, hasSelection: boolean): boolean => when === 'always' || (when === 'selection') === hasSelection;

/** True when `row` runs on the event's key and modifiers. */
function rowMatches(row: BoundRow, key: string, held: KeyChord): boolean {
  if (!row.keys.includes(key) || held.alt !== row.chord.alt) return false;
  // A step row holds the modifiers its chord names; Shift and Ctrl beyond them are the step's multipliers.
  if (row.kind === 'step') return (!row.chord.ctrl || held.ctrl) && (!row.chord.shift || held.shift);
  if (held.ctrl !== row.chord.ctrl) return false;
  return row.chord.shift ? held.shift : !held.shift || (!row.plain && !row.chord.ctrl);
}

/** The row the event runs now, or undefined (see the header for the order). */
export function matchHotkey(event: KeyEventLike, hasSelection: boolean, table: HotkeyTable): BoundRow | undefined {
  const key = keyOf(event);
  const held = chordOf(event);
  let found: BoundRow | undefined;
  for (const row of table.rows) {
    if (!isLive(row.when, hasSelection) || !rowMatches(row, key, held)) continue;
    if (!found || chordLength(row.chord) > chordLength(found.chord)) found = row;
  }
  return found;
}

/** The multiplier a step key's held modifiers give: Shift's, else Ctrl's, else 1, the modifiers its chord does not hold. */
export function stepMultiplierOf(event: KeyEventLike, chord: KeyChord): number {
  const held = chordOf(event);
  if (held.shift && !chord.shift) return STEP_MODIFIERS.shift;
  if (held.ctrl && !chord.ctrl) return STEP_MODIFIERS.ctrl;
  return 1.0;
}

/** True when something is selected for the keys: while a craft is open any part of its selection set; otherwise a
 * fingertip dot, or any member of the keyboard's selection. */
export function hasHotkeySelection(): boolean {
  const craft = useCraftStore.getState();
  if (craft.open !== null) return craftGroupIdsOf(craft).length > 0;
  const state = useKeyboardStore.getState();
  return activeTipDotOf(state) !== null || selectionMembersOf(state).length > 0;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

const KEY_NAMES: Readonly<Record<string, string>> = {
  escape: 'Esc', delete: 'Del', backspace: 'Backspace', ' ': 'Space', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left',
  arrowright: 'Right', enter: 'Enter', tab: 'Tab', pageup: 'Page Up', pagedown: 'Page Down',
};

/** A key as the pages print it: a letter upper-case, a named key by its short name. */
function keyLabelOf(key: string): string {
  return KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** A key with its chord as the pages print it: Ctrl/Cmd, Shift and Alt, then the key. */
export function bindingLabelOf(key: string, chord: KeyChord): string {
  return [chord.ctrl ? 'Ctrl/Cmd' : '', chord.shift ? 'Shift' : '', chord.alt ? 'Alt' : '', keyLabelOf(key)].filter(Boolean).join('+');
}

/** A row's keys as the pages print them, each with the row's chord; empty with no key. */
export function rowLabelsOf(row: BoundRow): string[] {
  return row.keys.map((key) => bindingLabelOf(key, row.chord));
}

/** A row's name where another row names it: its label and, where it is not always live, when. */
export function rowNameOf(row: BoundRow): string {
  return WHEN_LABELS[row.when] ? `${row.label}, ${WHEN_LABELS[row.when]}` : row.label;
}
