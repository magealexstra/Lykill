/**
 * collisionLinePick.ts -- a click on a card of the collisions bar: the bodies its lines name go into the viewport's one
 * selection through the store's own select actions (so the selection's highlight is the card's), a card of both halves
 * taking both halves' bodies. The camera stays where it is. A card on a half outside the header's edit scope first
 * switches the scope to that half (to both for a card of both), then selects. A second click on the same card clears
 * the selection. A line that names nothing selectable does nothing. A name the line's
 * prose carries (`lineNames`) is a pick of its own (`pickBody`): that one body alone, and a second click on the same name
 * clears it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { MutableRefObject } from 'react';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore, type KeyboardState } from '@/stores/keyboardStore';
import { isPartInEditScope } from '@/stores/keyboardStore/selectionActions';
import { selectHalvesInPlay } from '@/stores/keyboardStore/helpers';
import { getEffectiveSwitches, resolveLoadedBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { partNameOn, partOnHalf } from '@/data/wallPartKinds';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { faceplateBodyName } from '../mountToWall/mountToWall.faceplate';
import type { KeycapCollisionResult, ThinWebbingWarning } from './types';

/** A line of the bar as the pick reads it: a pair's, a thin web's or a case failure's. */
export type PickableLine = Pick<KeycapCollisionResult, 'keyIdA' | 'keyIdB' | 'labelA' | 'labelB' | 'side' | 'bodyNames' | 'partId'>
  | Pick<ThinWebbingWarning, 'keyIdA' | 'keyIdB' | 'labelA' | 'labelB' | 'side'>;

/** One body of a line that the viewport can select now, with every name the line's prose may call it by. */
type LineBody =
  | { kind: 'key'; id: string; names: string[] }
  | { kind: 'part'; id: string; part: SelectedPart; names: string[] };

/** A name in a line's prose and the body it stands for (`bodyKey` of it), for the bar to draw as a link. */
export interface LineName {
  text: string;
  body: string;
}

/** A body's identity inside a pick: a key and a part never share one. */
const bodyKey = (body: Pick<LineBody, 'kind' | 'id'>): string => `${body.kind}:${body.id}`;

/** What the last pick selected, to tell a second click on the same line: the line and the stored selection it wrote. */
export interface LastPick {
  line: string;
  members: KeyboardState['selectedMembers'];
}

/** The bodies a line names, once each: its two bodies and, for a case failure, every body it lists. */
function bodiesOfLine(line: PickableLine): string[] {
  const names = [line.keyIdA, line.keyIdB, ...('bodyNames' in line ? line.bodyNames ?? [] : [])];
  return [...new Set(names.filter((name) => name !== ''))];
}

/** The line's own part instance, if any: a part's line names it by id, so it is selectable with or without a drawn body. */
const partIdOf = (line: PickableLine): string | undefined => ('partId' in line ? line.partId : undefined);

/** Whether the line's half generates: a Matrix-tab choice of one half leaves the other out, with nothing to select. */
function lineHalfGenerates(line: PickableLine): boolean {
  const halves = selectHalvesInPlay(useKeyboardStore.getState(), useBoardStore.getState().activeBoard);
  return halves === 'both' || halves === line.side;
}

/** The label a pair's or a thin web's prose calls a body by when it differs from the id: the pair's two bodies carry
 * theirs (`labelA`, `labelB`); a case failure's `labelA` is its keys joined, never a name, so it has none. */
function labelOfBody(line: PickableLine, name: string): string | null {
  if ('bodyNames' in line && line.bodyNames !== undefined) return null;
  if (name === line.keyIdA) return line.labelA;
  return name === line.keyIdB ? line.labelB : null;
}

/** The line's bodies that the viewport can select now, each with every name the line's prose may call it by: the shown
 * board's keys by id (and a pair's label) and the board's parts by the name the report lists them (the part's, or
 * `faceplateBodyName` of it in the faceplate; the part's own name is what the prose says), and the part instance the line
 * is about (`partId`: an unseated part has no drawn body, so it is named by its id), each on the line's own half whatever
 * the edit scope (`pickLine` brings the scope to that half). Keys first, then parts. `withKeys` false leaves the keys
 * out (a caller that wants the parts alone skips reading the board's switches). */
function selectableOf(line: PickableLine, state: KeyboardState, withKeys = true): LineBody[] {
  if (!lineHalfGenerates(line)) return [];
  const loaded = withKeys ? resolveLoadedBoard() : null;
  const shownKeys = new Map((loaded ? getEffectiveSwitches(state, loaded) : []).map((sw) => [sw.id, sw.side === 'right' ? 'right' : 'left']));
  const board = useBoardStore.getState().activeBoard;
  const body = board?.topology.bodies.includes(line.side) ? line.side : 'center';
  const named = state.parts.filter((part) => partOnHalf(part, body)).map((part) => {
    const name = partNameOn(state.parts, part.id, body);
    return { part: { id: part.id, side: line.side }, names: [name, faceplateBodyName(name)] };
  });
  const found: LineBody[] = [];
  const note = (made: LineBody, ...names: (string | null)[]): void => {
    const have = found.find((entry) => bodyKey(entry) === bodyKey(made));
    const target = have ?? made;
    for (const name of names) if (name !== null && name !== '' && !target.names.includes(name)) target.names.push(name);
    if (!have) found.push(target);
  };
  for (const name of bodiesOfLine(line)) {
    const entry = named.find((candidate) => candidate.names.includes(name));
    if (entry) {
      note({ kind: 'part', id: entry.part.id, part: entry.part, names: [] }, ...entry.names, labelOfBody(line, name));
    } else if (shownKeys.get(name) === line.side) {
      note({ kind: 'key', id: name, names: [] }, name, labelOfBody(line, name));
    }
  }
  const own = partIdOf(line);
  if (own && state.parts.some((part) => part.id === own && partOnHalf(part, body))) {
    note({ kind: 'part', id: own, part: { id: own, side: line.side }, names: [] }, partNameOn(state.parts, own, body));
  }
  return [...found.filter((entry) => entry.kind === 'key'), ...found.filter((entry) => entry.kind === 'part')];
}

/** Whether a click on `line` would select anything now. */
function lineSelects(line: PickableLine): boolean {
  return selectableOf(line, useKeyboardStore.getState()).length > 0;
}

/** The ids of the part instances `line` names on its own half, by the same reading a click on the line uses (its
 * `partId`, and the part names its bodies carry): the lines of a part, for the part's marks in the viewport. */
export function partIdsOfLine(line: PickableLine): string[] {
  return selectableOf(line, useKeyboardStore.getState(), false).flatMap((entry) => (entry.kind === 'part' ? [entry.id] : []));
}

/** The names the line's prose may carry as links, each with the body a click on it selects: every selectable body of
 * the line under each name the prose calls it by. None where the line selects nothing now. */
export function lineNames(line: PickableLine): LineName[] {
  return selectableOf(line, useKeyboardStore.getState()).flatMap((entry) => entry.names.map((text) => ({ text, body: bodyKey(entry) })));
}

/**
 * The bodies `picked` (a click on a card, or on one name of its line) makes the whole selection, after the header's
 * edit scope is brought to the halves they stand on when it leaves one out (one half, or both for a card of both
 * halves; a one-body board has no halves to switch); a second click with that selection standing clears it. `id`
 * tells the click, `last` holds the pick between clicks.
 */
function selectOnly(picked: { side: PickableLine['side']; bodies: LineBody[] }[], id: string, last: MutableRefObject<LastPick | null>): void {
  const store = useKeyboardStore.getState();
  if (last.current?.line === id && store.selectedMembers === last.current.members) {
    store.setSelectedKey(null);
    last.current = null;
    return;
  }
  const halves = picked.filter((half) => half.bodies.length > 0);
  if (halves.length === 0) return;
  const sides = [...new Set(halves.map((half) => half.side))];
  if (sides.some((side) => !isPartInEditScope(store, side))) store.setActiveBorderSide(sides.length > 1 ? 'both' : sides[0]);
  store.setSelectedKey(null);
  const bodies = halves.flatMap((half) => half.bodies);
  for (const entry of bodies) if (entry.kind === 'key') store.toggleSelectedKey(entry.id);
  for (const entry of bodies) if (entry.kind === 'part') store.toggleSelectedPart(entry.part);
  last.current = { line: id, members: useKeyboardStore.getState().selectedMembers };
}

/** Whether a click on a card of `lines` (one line, or a line and its twin on the other half) would select anything now. */
export function cardSelects(lines: readonly PickableLine[]): boolean {
  return lines.some(lineSelects);
}

/** A click on a card of `lines`: every selectable body each line names, on each line's own half, becomes the whole
 * selection (a card of both halves selects both halves' bodies); a second click on the card clears it. */
export function pickCard(lines: readonly PickableLine[], last: MutableRefObject<LastPick | null>): void {
  const store = useKeyboardStore.getState();
  const id = lines.map((line) => `${line.side}|${partIdOf(line) ?? ''}|${bodiesOfLine(line).join('|')}`).join('||');
  selectOnly(lines.map((line) => ({ side: line.side, bodies: selectableOf(line, store) })), id, last);
}

/** A click on one name of `line` (`LineName.body`): that body alone becomes the whole selection; a second click on the
 * same name clears it. */
export function pickBody(line: PickableLine, body: string, last: MutableRefObject<LastPick | null>): void {
  const bodies = selectableOf(line, useKeyboardStore.getState()).filter((entry) => bodyKey(entry) === body);
  selectOnly([{ side: line.side, bodies }], `${line.side}|body|${body}`, last);
}
