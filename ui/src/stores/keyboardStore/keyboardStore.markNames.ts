/**
 * The marks of a PCB board in the markup tool: the names the user gives its marks (`keyboardTypes.markup.ts`
 * `markNamesByBoard`) over the names its file holds (`LykillBoard.marks`), the marks the user makes from pads and holes
 * (`LykillBoard.userMarks`), what the user assigns each mark as (`LykillMarkRecord.use`, `LykillUserMarkRecord.use`),
 * and the names the user gives pads (`LykillBoard.padNames`).
 *
 * The names are by board, as the holes' (`keyboardStore.pcbHoles.ts`), so a board change leaves another board's names
 * where they are and a project load puts the open board's back. The marks made, the uses and the pads' names are by
 * board too (`markEditsByBoard`, whole, in the undo snapshot and the project file, as the assignment edits are): every
 * action writes the field as one edit, with the holes an assignment builds and the parts a mirror writes in the same
 * write, and the open board's file in the board store is set from it (`syncMarks`), its plans made again from the
 * board's njosn (`withNjosnFootprintPlans`), so every reader sees the marks at once and the part on one stands by its
 * members. The sync runs whenever the field or the open board changes, so an undo, a redo, a project load and a Reset
 * Board need no code of their own. A board with no entry shows the marks its file had when the first entry was applied
 * (`fileMarks`); the header's Save writes the marks and takes the entry off (`forgetMarkEdit`). A mark is made on the
 * half its items were picked on, and named on its own record.
 *
 * ONE PCB, TWO HALVES (`linkedHalfOf`): on a board of two bodies with an njosn, both halves carry the PCB (the njosn
 * draws one half and the loader makes the other its mirror, so the items have the same ids on both), and a mark act on
 * one half acts on the other in the same write and the same undo step: a mark made (a twin made of the same items on the
 * other half, with its own id), its name, its members, its flip, its assignment and Unused, Unmake, and a pad's name; an
 * import's mark is the same id on the other half. An act refuses, with the half named, where it cannot act on either.
 * Mirror writes the twin of a board whose halves are apart, and refuses on a board whose halves are linked.
 *
 * The rules each action keeps (what cannot be assigned, what a mark made takes from the import, the holes a use builds)
 * are `keyboardStore.markNames.uses.ts`'s, the card's own reading: an action refuses with the reason the card shows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { loadBoardNjosn } from '@/data/boardLoader';
import { withNjosnFootprintPlans } from '@/data/boardLoader.njosn';
import { njosnItemsOf } from '@/data/njosnMarks';
import { newPartId } from '@/data/wallPartKinds';
import { useBoardStore } from '@/stores/boardStore';
import { appendLog } from '@/stores/logStore';
import { pcbZonesOf } from '@/components/viewport/pcb/pcbZones.algorithms';
import { pcbItemsOf } from '@/components/viewport/pcb/pcbZones.items';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import type { BoardMarkEdit, BoardMarkNames, MarkUseEdit, MarkupState } from '@/types/keyboardTypes.markup';
import type { LykillBoard, LykillMarkRecord, LykillMarkUse, LykillPadNameRecord, LykillUserMarkRecord } from '@/types/lykillBoard';
import type { LykillNjosn } from '@/types/lykillNjosn';
import { SEAT_ENGINES, type PartInstance } from '@/types/keyboardTypes.partSeat';
import type { KeyboardState } from './types';
import { selectedPcbItemsOf } from './selectionActions/selectionActions.pcb';
import { applyStackFloors } from './keyboardStore.floorClamps';
import {
  defaultMarkFaceOf, isMountUse, linkedHalfOf, linkedTakeRefusal, linkedUseRefusal, MARK_USE_LABELS, marksTakenFrom, otherHalfOf,
  partsOnMark, sameMembers, takeRefusal, twinZoneOf, withMarkHolesBuilt, type HoleMaps,
} from './keyboardStore.markNames.uses';
import { engineSeatsOf, withoutPartSeats } from './keyboardStore.partSeatMap';
import type { LykillSide } from '@/types/lykillBoard.side';

export type MarkNameActions = Pick<MarkupState,
  | 'setMarkName' | 'makeMark' | 'addToMark' | 'removeFromMark' | 'unmakeMark' | 'flipMark' | 'mirrorMark' | 'assignMark'
  | 'setPadName' | 'mirrorPadName'>;

/** The longest name a mark or a pad takes, characters. */
export const MARK_NAME_MAX = 48;

/** A pad's id: its footprint's id and its place in the footprint's pads (`TRRS1.p3`); a hole's (`.h3`) takes no name. */
const PAD_ID = /\.p\d+$/;

/**
 * The map `all` with `boardId`'s `side` name of `njosn` set to `name`, or taken out (`null`); a half or a board that
 * holds no name after the write has no entry.
 */
function withName(
  all: Readonly<Record<string, BoardMarkNames>>, boardId: string, side: LykillSide, njosn: string, name: string | null,
): Record<string, BoardMarkNames> {
  const half: Record<string, string> = { ...all[boardId]?.[side] };
  if (name === null) delete half[njosn];
  else half[njosn] = name;
  const board: Partial<Record<LykillSide, Readonly<Record<string, string>>>> = { ...all[boardId] };
  if (Object.keys(half).length) board[side] = half;
  else delete board[side];
  const rest = { ...all };
  if (Object.keys(board).length) rest[boardId] = board;
  else delete rest[boardId];
  return rest;
}

/** The open board, or the error naming `command`. */
function openBoardFor(command: string): LykillBoard {
  const board = useBoardStore.getState().activeBoard;
  if (!board) throw new Error(`${command}: no board is open`);
  return board;
}

/** The marks edits a reader holds: by board id. */
type MarkEdits = Readonly<Record<string, BoardMarkEdit>>;

/** `next` set as its board's file: the board store's entry and, while it is open, the open file. */
function setBoard(next: LykillBoard): void {
  useBoardStore.setState((s) => ({
    boards: { ...s.boards, [next.id]: next },
    activeBoard: s.activeBoard?.id === next.id ? next : s.activeBoard,
  }));
}

const markUseKeyOf = (use: Pick<MarkUseEdit, 'side' | 'njosn'>): string => `${use.side}:${use.njosn}`;
const padKey = (pad: Pick<LykillPadNameRecord, 'side' | 'padId'>): string => `${pad.side}:${pad.padId}`;

/** `list` in a fixed order by `key`. */
const ordered = <T>(list: readonly T[], key: (item: T) => string): T[] => [...list].sort((a, b) => key(a).localeCompare(key(b)));

/** The marks `board` shows, as an edit: the marks made, and the uses and pads' names in a fixed order. */
function markEditOf(board: LykillBoard): BoardMarkEdit {
  const uses = (board.marks ?? []).flatMap((m): MarkUseEdit[] => (m.use ? [{ side: m.side, njosn: m.njosn, use: m.use }] : []));
  return { userMarks: board.userMarks ?? [], uses: ordered(uses, markUseKeyOf), padNames: ordered(board.padNames ?? [], padKey) };
}

/** `edit` with its uses and pads' names in a fixed order. */
const orderedEdit = (edit: BoardMarkEdit): BoardMarkEdit => ({
  userMarks: edit.userMarks, uses: ordered(edit.uses, markUseKeyOf), padNames: ordered(edit.padNames, padKey),
});

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** `board` with its import's marks assigned `uses`; a record that holds no name and no use goes. */
function withUses(board: LykillBoard, uses: readonly MarkUseEdit[]): LykillBoard {
  const wanted = new Map(uses.map((u) => [markUseKeyOf(u), u]));
  const marks: LykillMarkRecord[] = [];
  for (const held of board.marks ?? []) {
    const use = wanted.get(markUseKeyOf(held))?.use;
    wanted.delete(markUseKeyOf(held));
    if (!held.name && !use) continue;
    marks.push({ side: held.side, njosn: held.njosn, ...(held.name ? { name: held.name } : {}), ...(use ? { use } : {}) });
  }
  for (const { side, njosn, use } of wanted.values()) marks.push({ side, njosn, use });
  const next: LykillBoard = { ...board, marks };
  if (marks.length === 0) delete next.marks;
  return next;
}

/** `board` showing the uses and the pads' names of `edit`. */
function withShown(board: LykillBoard, edit: BoardMarkEdit): LykillBoard {
  const next: LykillBoard = { ...withUses(board, edit.uses), padNames: [...edit.padNames] };
  if (edit.padNames.length === 0) delete next.padNames;
  return next;
}

/** `board` showing every mark of `edit`, its plans not yet made again. */
function withEdit(board: LykillBoard, edit: BoardMarkEdit): LykillBoard {
  const next: LykillBoard = { ...withShown(board, edit), userMarks: [...edit.userMarks] };
  if (edit.userMarks.length === 0) delete next.userMarks;
  return next;
}

/** The marks a board showed when the first entry of the session was applied to it: what no entry means. */
const fileMarks = new Map<string, BoardMarkEdit>();

/** The marks board `boardId` is to show: its entry, else the marks its file had; undefined when it never had an entry. */
function wantedMarksOf(boardId: string, edits: MarkEdits): BoardMarkEdit | undefined {
  return edits[boardId] ?? fileMarks.get(boardId);
}

/** Forgets the marks the file of `boardId` had: the header's Save has made what the board shows its file. */
export function forgetMarkEdit(boardId: string): void {
  fileMarks.delete(boardId);
}

/** The collisions bar's log line of a sync that failed. */
function reportSyncFailure(err: unknown): void {
  appendLog({ level: 'error', source: 'engine', message: `The marks of the open board could not be set: ${err instanceof Error ? err.message : String(err)}` });
}

/** The njosn of `board`, or the error naming `command`. */
async function njosnFor(board: LykillBoard, command: string): Promise<LykillNjosn> {
  const njosn = await loadBoardNjosn(board);
  if (!njosn) throw new Error(`${command}: the ${board.id} has no njosn, so it has no pads or holes to mark`);
  return njosn;
}

/**
 * Sets the open board's file to show its wanted marks (`wantedMarksOf`). A change of the uses and the pads' names alone
 * is made at once; one of the marks made loads the njosn and makes the plans again, and the board then open is the one
 * written, so a newer edit made while it loads is the one shown.
 */
async function reconcileMarks(read: () => MarkEdits): Promise<void> {
  const board = useBoardStore.getState().activeBoard;
  if (!board) return;
  const want = wantedMarksOf(board.id, read());
  if (!want) return;
  const have = markEditOf(board);
  if (sameJson(have, orderedEdit(want))) return;
  if (!fileMarks.has(board.id)) fileMarks.set(board.id, have);
  if (sameJson(have.userMarks, want.userMarks)) {
    setBoard(withShown(board, want));
    return;
  }
  const njosn = await njosnFor(board, 'the marks made');
  const open = useBoardStore.getState().activeBoard;
  if (open?.id !== board.id) return;
  const now = wantedMarksOf(open.id, read());
  if (now) setBoard(withNjosnFootprintPlans(withEdit(open, now), njosn));
}

let syncing: Promise<void> | null = null;
let syncAgain = false;

/**
 * Brings the open board's marks to what the store's entry says, once the board shows them; a call while one runs asks
 * for another pass after it. The uses-and-names half of a change is made before the first await, so a caller that
 * does not wait sees it.
 */
function syncMarks(read: () => MarkEdits): Promise<void> {
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    try {
      do {
        syncAgain = false;
        await reconcileMarks(read);
      } while (syncAgain);
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** Holds the open board's marks on the store's entry for the life of the store: a change of the field (an action, an
 * undo, a redo, a project load, a Reset Board) or of the open board is followed. */
export function holdMarksInSync(store: {
  getState: () => KeyboardState;
  subscribe: (listener: (state: KeyboardState, prev: KeyboardState) => void) => () => void;
}): void {
  const follow = () => { syncMarks(() => store.getState().markEditsByBoard).catch(reportSyncFailure); };
  store.subscribe((state, prev) => {
    if (state.markEditsByBoard !== prev.markEditsByBoard) follow();
  });
  useBoardStore.subscribe((state, prev) => {
    if (state.activeBoard !== prev.activeBoard) follow();
  });
}

/** The first id `mark-<n>` that no footprint, pad or hole of the njosn and none of `marks` has, and its `n`. */
function freeMarkIdOf(njosn: LykillNjosn, marks: BoardMarkEdit): { id: string; n: number } {
  const taken = new Set([...njosn.footprints.map((fp) => fp.id), ...njosnItemsOf(njosn).keys(), ...marks.userMarks.map((mark) => mark.id)]);
  let n = 1;
  while (taken.has(`mark-${n}`)) n += 1;
  return { id: `mark-${n}`, n };
}

/** `edit` with the mark `zone` assigned `use`, or with no use (`null`): a mark made on its record, an import's in the
 * uses. */
function withUse(edit: BoardMarkEdit, zone: Pick<PcbZone, 'id' | 'side' | 'made'>, use: LykillMarkUse | null): BoardMarkEdit {
  if (zone.made) {
    return {
      ...edit,
      userMarks: edit.userMarks.map((mark) => {
        if (mark.id !== zone.id) return mark;
        const next: LykillUserMarkRecord = { ...mark };
        delete next.use;
        return use ? { ...next, use } : next;
      }),
    };
  }
  const rest = edit.uses.filter((u) => !(u.side === zone.side && u.njosn === zone.id));
  return { ...edit, uses: use ? [...rest, { side: zone.side, njosn: zone.id, use }] : rest };
}

/** `edit` and `maps` with every import's mark among `zones` that holds one of `ids` set Unused, its holes not built. */
function withTakenSetAside(
  edit: BoardMarkEdit, maps: HoleMaps, boardId: string, zones: readonly PcbZone[], ids: readonly string[],
): { edit: BoardMarkEdit; maps: HoleMaps } {
  let next = { edit, maps };
  for (const zone of marksTakenFrom(zones, ids)) {
    next = { edit: withUse(next.edit, zone, 'unused'), maps: withMarkHolesBuilt(next.maps, boardId, zone, false) };
  }
  return next;
}

/** A half an act on a mark made reaches: its side, the id of the mark made there and that half's marks. */
interface MadeReach {
  side: LykillSide;
  id: string;
  zones: readonly PcbZone[];
}

/** `reason`, with `side`'s half named where the act reaches two (`halves`). */
const onHalf = (halves: number, side: LykillSide, reason: string): string => (halves > 1 ? `the ${side} half: ${reason}` : reason);

/** The hole maps of `state`. */
const mapsOf = (state: KeyboardState): HoleMaps => ({ unbuiltHolesByBoard: state.unbuiltHolesByBoard, addedHolesByBoard: state.addedHolesByBoard });

export function createMarkNameActions(
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): MarkNameActions {
  const read = () => get().markEditsByBoard;

  /** The marks the open board is to show: its entry, else what it shows. */
  const currentMarks = (board: LykillBoard): BoardMarkEdit => wantedMarksOf(board.id, read()) ?? markEditOf(board);

  /** The open board's entry written as `edit`, with `extra` (the holes, the parts) in the same write: one undo step. */
  const writeMarks = (board: LykillBoard, edit: BoardMarkEdit, extra: Partial<KeyboardState> = {}): void => {
    writeEdit({ markEditsByBoard: { ...read(), [board.id]: orderedEdit(edit) }, ...extra });
  };

  /** The open board once it shows the marks wanted of it, and its njosn. Rejects off a PCB board. */
  const settledBoardFor = async (command: string): Promise<{ board: LykillBoard; njosn: LykillNjosn }> => {
    await syncMarks(read);
    const njosn = await njosnFor(openBoardFor(command), command);
    return { board: openBoardFor(command), njosn };
  };

  /** The marks `side`'s half shows on `board` (the viewport's own maker), with `edit` over its marks where given and
   * the hole maps `maps` (the store's where not given). */
  const zonesOf = (
    board: LykillBoard, njosn: LykillNjosn, side: LykillSide, edit?: BoardMarkEdit, maps?: HoleMaps,
  ): PcbZone[] => {
    const k = get();
    const holes = maps ?? mapsOf(k);
    const shown = edit ? withNjosnFootprintPlans(withEdit(board, edit), njosn) : board;
    return pcbZonesOf(njosn, shown, side, k.parts, {
      unbuilt: holes.unbuiltHolesByBoard[board.id]?.[side] ?? [], added: holes.addedHolesByBoard[board.id]?.[side] ?? [],
    }, k.switchType, k.markNamesByBoard[board.id]?.[side] ?? {}, k.partSeatsByBoard);
  };

  /** The halves an act on the mark made `held` reaches, the mark's own first: on a board that links its halves, the
   * twin (a mark made of the same items on the other half) follows it, with that half's marks. */
  const madeReach = (board: LykillBoard, njosn: LykillNjosn, marks: BoardMarkEdit, held: LykillUserMarkRecord): MadeReach[] => {
    const reach: MadeReach[] = [{ side: held.side, id: held.id, zones: zonesOf(board, njosn, held.side) }];
    const other = linkedHalfOf(board, held.side);
    const twin = other ? marks.userMarks.find((mark) => mark.side === other && sameMembers(mark.members, held.members)) : undefined;
    if (other && twin) reach.push({ side: other, id: twin.id, zones: zonesOf(board, njosn, other) });
    return reach;
  };

  /** The mark the user made `id` on the open board, or the error naming `command`. */
  const madeMarkOf = (marks: BoardMarkEdit, id: string, command: string): LykillUserMarkRecord => {
    const held = marks.userMarks.find((mark) => mark.id === id);
    if (!held) throw new Error(`${command}: the board has no mark ${id} the user made`);
    return held;
  };

  /** The items selected, on the half of the mark the user made `held`, or the error naming `command`. */
  const picksFor = (held: LykillUserMarkRecord, command: string): readonly string[] => {
    const picks = selectedPcbItemsOf(get());
    if (!picks) throw new Error(`${command}: no pad or hole is selected`);
    if (picks.side !== held.side) throw new Error(`${command}: the items are on the ${picks.side} half and the mark ${held.id} on the ${held.side}`);
    return picks.ids;
  };

  /** The pad `padId` of `side`'s half named `name` (empty: no name) on the open board, and the same pad of the other
   * half where the board links its halves: one undo step. */
  const writePadName = (command: string, side: LykillSide, padId: string, name: string): void => {
    if (!PAD_ID.test(padId)) throw new Error(`${command}: ${padId} is no pad's id (a pad's is <footprint>.p<n>; a hole takes no name)`);
    const board = openBoardFor(`${command}: pad ${padId} of the ${side} half`);
    if (!board.topology.bodies.includes(side)) throw new Error(`${command}: the ${board.id} has no ${side} half`);
    const next = name.trim().slice(0, MARK_NAME_MAX);
    const marks = currentMarks(board);
    const linked = linkedHalfOf(board, side);
    const halves: LykillSide[] = linked ? [side, linked] : [side];
    const heldOn = (half: LykillSide): string => marks.padNames.find((pad) => pad.side === half && pad.padId === padId)?.name ?? '';
    if (halves.every((half) => heldOn(half) === next)) return;
    const rest = marks.padNames.filter((pad) => !(halves.includes(pad.side) && pad.padId === padId));
    writeMarks(board, { ...marks, padNames: next ? [...rest, ...halves.map((half) => ({ side: half, padId, name: next }))] : rest });
    void syncMarks(read).catch(reportSyncFailure);
  };

  return {
    setMarkName: (side, njosn, name) => {
      const board = openBoardFor(`setMarkName: mark ${njosn} of the ${side} half`);
      const next = name.trim().slice(0, MARK_NAME_MAX);
      const marks = currentMarks(board);
      const linked = linkedHalfOf(board, side);
      const made = marks.userMarks.find((mark) => mark.id === njosn);
      if (made) {
        // A user's mark holds its one name on its record: an empty one leaves it its id. Its twin takes the same name.
        const named = next || njosn;
        const twin = linked ? marks.userMarks.find((mark) => mark.side === linked && sameMembers(mark.members, made.members)) : undefined;
        const reached = new Set([made.id, ...(twin ? [twin.id] : [])]);
        if (marks.userMarks.every((mark) => !reached.has(mark.id) || mark.name === named)) return;
        writeMarks(board, { ...marks, userMarks: marks.userMarks.map((mark) => (reached.has(mark.id) ? { ...mark, name: named } : mark)) });
        void syncMarks(read).catch(reportSyncFailure);
        return;
      }
      const all = get().markNamesByBoard;
      let names = all;
      for (const half of linked ? [side, linked] : [side]) {
        const filed = board.marks?.find((m) => m.side === half && m.njosn === njosn)?.name ?? '';
        const held = all[board.id]?.[half]?.[njosn];
        // A name the file already holds is no edit of the project's; an empty one over a file's name takes it off.
        const want = next === filed ? null : next;
        if ((held ?? null) !== want) names = withName(names, board.id, half, njosn, want);
      }
      if (names !== all) writeEdit({ markNamesByBoard: names });
    },

    makeMark: async (name, face) => {
      const picks = selectedPcbItemsOf(get());
      if (!picks) throw new Error('makeMark: no pad or hole is selected');
      const { board, njosn } = await settledBoardFor('makeMark');
      const zones = zonesOf(board, njosn, picks.side);
      const other = linkedHalfOf(board, picks.side);
      const otherZones = other ? zonesOf(board, njosn, other) : [];
      const why = linkedTakeRefusal(board, get().parts, zones, other ? { side: other, zones: otherZones } : null, picks.ids);
      if (why) throw new Error(`makeMark: ${why}`);
      const marks = currentMarks(board);
      const { id, n } = freeMarkIdOf(njosn, marks);
      const named = name.trim().slice(0, MARK_NAME_MAX) || `Mark ${n}`;
      const onFace = face ?? defaultMarkFaceOf(pcbItemsOf(njosn, picks.side), picks.ids, get().markupFace);
      const made: LykillUserMarkRecord = { id, side: picks.side, name: named, members: [...picks.ids], face: onFace };
      let taken = withTakenSetAside({ ...marks, userMarks: [...marks.userMarks, made] }, mapsOf(get()), board.id, zones, picks.ids);
      if (other) {
        // The twin: the same items, name and face on the other half, under an id of its own.
        const twin: LykillUserMarkRecord = { ...made, id: freeMarkIdOf(njosn, taken.edit).id, side: other, members: [...picks.ids] };
        taken = withTakenSetAside({ ...taken.edit, userMarks: [...taken.edit.userMarks, twin] }, taken.maps, board.id, otherZones, picks.ids);
      }
      writeMarks(board, taken.edit, taken.maps);
      await syncMarks(read);
      get().selectZone({ id, kind: 'footprint', side: picks.side });
      return id;
    },

    addToMark: async (id) => {
      const { board, njosn } = await settledBoardFor('addToMark');
      const marks = currentMarks(board);
      const held = madeMarkOf(marks, id, 'addToMark');
      const fresh = picksFor(held, 'addToMark').filter((item) => !held.members.includes(item));
      if (fresh.length === 0) throw new Error(`addToMark: every item selected is a member of ${held.name} already`);
      const reach = madeReach(board, njosn, marks, held);
      for (const half of reach) {
        const why = takeRefusal(board, get().parts, half.zones, fresh);
        if (why) throw new Error(`addToMark: ${onHalf(reach.length, half.side, why)}`);
      }
      const ids = new Set(reach.map((half) => half.id));
      let edit: BoardMarkEdit = { ...marks, userMarks: marks.userMarks.map((mark) => (ids.has(mark.id) ? { ...mark, members: [...mark.members, ...fresh] } : mark)) };
      let maps = mapsOf(get());
      for (const half of reach) ({ edit, maps } = withTakenSetAside(edit, maps, board.id, half.zones, fresh));
      // A mark of a mount use builds the holes it gains.
      for (const half of reach) {
        if (!isMountUse(half.zones.find((zone) => zone.id === half.id)?.use ?? null)) continue;
        const after = zonesOf(board, njosn, half.side, edit, maps).find((zone) => zone.id === half.id);
        if (after) maps = withMarkHolesBuilt(maps, board.id, after, true);
      }
      writeMarks(board, edit, maps);
      await syncMarks(read);
      get().selectZone({ id, kind: 'footprint', side: held.side });
    },

    removeFromMark: async (id) => {
      const { board, njosn } = await settledBoardFor('removeFromMark');
      const marks = currentMarks(board);
      const held = madeMarkOf(marks, id, 'removeFromMark');
      const gone = new Set(picksFor(held, 'removeFromMark').filter((item) => held.members.includes(item)));
      if (gone.size === 0) throw new Error(`removeFromMark: no item selected is a member of ${held.name}`);
      if (held.members.every((member) => gone.has(member))) throw new Error(`removeFromMark: ${held.name} would be made of nothing: Unmake it instead`);
      const reach = madeReach(board, njosn, marks, held);
      const ids = new Set(reach.map((half) => half.id));
      const shrunk = { ...marks, userMarks: marks.userMarks.map((mark) => (ids.has(mark.id) ? { ...mark, members: mark.members.filter((member) => !gone.has(member)) } : mark)) };
      let maps = mapsOf(get());
      // A mark of a mount use leaves the holes it loses not built.
      for (const half of reach) {
        const before = half.zones.find((zone) => zone.id === half.id);
        if (before && isMountUse(before.use)) {
          maps = withMarkHolesBuilt(maps, board.id, { side: half.side, holes: before.holes.filter((hole) => gone.has(hole.id)) }, false);
        }
      }
      writeMarks(board, shrunk, maps);
      await syncMarks(read);
      get().selectZone({ id, kind: 'footprint', side: held.side });
    },

    unmakeMark: async (id) => {
      const { board, njosn } = await settledBoardFor('unmakeMark');
      const marks = currentMarks(board);
      const held = madeMarkOf(marks, id, 'unmakeMark');
      const reach = madeReach(board, njosn, marks, held);
      for (const half of reach) {
        const standing = partsOnMark(get().parts, half);
        if (standing.length > 0) {
          throw new Error(`unmakeMark: ${onHalf(reach.length, half.side, `${standing.length} part${standing.length === 1 ? '' : 's'} ${standing.length === 1 ? 'stands' : 'stand'} on ${held.name}: take the part off first`)}`);
        }
      }
      let maps = mapsOf(get());
      for (const half of reach) {
        const zone = half.zones.find((z) => z.id === half.id);
        if (zone) maps = withMarkHolesBuilt(maps, board.id, zone, false);
      }
      const ids = new Set(reach.map((half) => half.id));
      writeMarks(board, { ...marks, userMarks: marks.userMarks.filter((mark) => !ids.has(mark.id)) }, maps);
      await syncMarks(read);
      if (get().selectedZone?.id === id) get().selectZone(null);
      get().selectPcbItems(held.side, held.members, false);
    },

    flipMark: async (id) => {
      const { board, njosn } = await settledBoardFor('flipMark');
      const marks = currentMarks(board);
      const held = madeMarkOf(marks, id, 'flipMark');
      const ids = new Set(madeReach(board, njosn, marks, held).map((half) => half.id));
      writeMarks(board, {
        ...marks,
        userMarks: marks.userMarks.map((mark) => {
          if (!ids.has(mark.id)) return mark;
          if (!held.flip) return { ...mark, flip: true as const };
          const unflipped = { ...mark };
          delete unflipped.flip;
          return unflipped;
        }),
      });
      await syncMarks(read);
    },

    mirrorMark: async (id) => {
      const { board, njosn } = await settledBoardFor('mirrorMark');
      const marks = currentMarks(board);
      const held = madeMarkOf(marks, id, 'mirrorMark');
      if (linkedHalfOf(board, held.side)) throw new Error(`mirrorMark: the halves of the ${board.id} carry the same PCB, so every act on ${held.name} already acts on both`);
      const other = otherHalfOf(board, held.side);
      if (!other) throw new Error(`mirrorMark: the ${board.id} has one body, so there is no other half to mirror ${held.name} to`);
      const twin = marks.userMarks.find((mark) => mark.side === other && sameMembers(mark.members, held.members));
      const twinId = twin?.id ?? freeMarkIdOf(njosn, marks).id;
      // The use as the mark shows it: its record's, else the mount use its built holes hold, written on the twin.
      const use = zonesOf(board, njosn, held.side).find((zone) => zone.id === id)?.use ?? null;
      const record: LykillUserMarkRecord = {
        id: twinId, side: other, name: held.name, members: [...held.members], ...(held.face ? { face: held.face } : {}),
        ...(use ? { use } : {}), ...(held.flip ? { flip: true as const } : {}),
      };
      const written = { ...marks, userMarks: twin ? marks.userMarks.map((mark) => (mark.id === twinId ? record : mark)) : [...marks.userMarks, record] };
      const otherZones = zonesOf(board, njosn, other);
      const why = takeRefusal(board, get().parts, otherZones, held.members);
      if (why) throw new Error(`mirrorMark: ${why}`);
      const taken = withTakenSetAside(written, mapsOf(get()), board.id, otherZones, held.members);
      let maps = taken.maps;
      const twinZone = zonesOf(board, njosn, other, taken.edit, maps).find((zone) => zone.id === twinId);
      if (twinZone) maps = withMarkHolesBuilt(maps, board.id, twinZone, isMountUse(use));
      // The parts: each on the mark, with its face, stands on the twin in place of the twin's own; a part on the mark
      // over both halves keeps the mark's half, for the twin holds the other.
      const k = get();
      const own = partsOnMark(k.parts, { id, side: held.side });
      const dropped = new Set(twin ? partsOnMark(k.parts, { id: twinId, side: other }).map((part) => part.id) : []);
      let parts: PartInstance[] = k.parts.filter((part) => !dropped.has(part.id))
        .map((part) => (own.some((o) => o.id === part.id) && part.halves === 'both' ? { ...part, halves: held.side === 'right' ? 'right' as const : 'left' as const } : part));
      for (const part of own) parts = [...parts, { ...part, id: newPartId(parts, part.kind), halves: other, footprint: twinId }];
      const seated = [...dropped].some((partId) => SEAT_ENGINES.some((engine) => engineSeatsOf(k.partSeatsByBoard, board.id, engine)?.[partId]));
      const extra: Partial<KeyboardState> = {
        ...maps, parts,
        ...(seated
          ? { partSeatsByBoard: [...dropped].reduce((all, partId) => withoutPartSeats(all, board.id, partId), k.partSeatsByBoard) }
          : {}),
      };
      applyStackFloors(k, extra);
      writeMarks(board, taken.edit, extra);
      await syncMarks(read);
      return twinId;
    },

    assignMark: async (side, id, use) => {
      const { board, njosn } = await settledBoardFor('assignMark');
      const zone = zonesOf(board, njosn, side).find((z) => z.id === id);
      if (!zone) throw new Error(`assignMark: the ${side} half has no mark ${id}`);
      const other = linkedHalfOf(board, side);
      const twin = other ? twinZoneOf(zone, zonesOf(board, njosn, other)) : null;
      const why = linkedUseRefusal(board, get().parts, zone, twin, use);
      if (why) throw new Error(`assignMark: ${zone.name} cannot be assigned ${use ? MARK_USE_LABELS[use] : 'nothing'}: ${why}`);
      const marks = currentMarks(board);
      const before = mapsOf(get());
      let edit = marks;
      let maps = before;
      for (const reached of twin ? [zone, twin] : [zone]) {
        edit = withUse(edit, reached, use);
        maps = withMarkHolesBuilt(maps, board.id, reached, isMountUse(use));
      }
      if (sameJson(orderedEdit(edit), orderedEdit(marks)) && sameJson(maps, before)) return;
      writeMarks(board, edit, maps);
      await syncMarks(read);
    },

    setPadName: (side, padId, name) => writePadName('setPadName', side, padId, name),

    mirrorPadName: (side, padId) => {
      const board = openBoardFor(`mirrorPadName: pad ${padId} of the ${side} half`);
      const other = otherHalfOf(board, side);
      if (linkedHalfOf(board, side)) throw new Error(`mirrorPadName: the halves of the ${board.id} carry the same PCB, so a pad's name already acts on both`);
      if (!other) throw new Error(`mirrorPadName: the ${board.id} has one body, so there is no other half to mirror the name to`);
      const name = currentMarks(board).padNames.find((pad) => pad.side === side && pad.padId === padId)?.name ?? '';
      writePadName('mirrorPadName', other, padId, name);
    },
  };
}
