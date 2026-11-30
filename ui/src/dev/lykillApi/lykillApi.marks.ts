/**
 * lykillApi.marks.ts -- the commands of the marks made from pads, part of the command table (`lykillApi.commands.ts`):
 * each bound to the store action the box drag over the items, Make a Mark, and
 * the card's Unmake, Flip and Unused call, and the picker's Add with a mark selected; and the read of the marks made
 * that the markup read (`marks`) carries.
 *
 * On a board whose halves carry the same PCB (a PCB board of two bodies) each command below that makes, names, assigns,
 * unmakes or changes a mark, or names a pad, acts on both halves in one write and one undo step, as the card does: the
 * answer reads the half the command named, and `marks <other half>` reads the twin. `mirrorMark` and `mirrorPad` answer
 * `{ error }` there, for there is nothing left to mirror.
 *
 *   showPads on|off                                  gone with Show Pads: every item draws in Markup, always; answers
 *                                                    an error saying so
 *   pickPad <id>[,<id>...] [left|right|center] [add] items of a half (the board's first by default) selected, as the
 *                                                    box drag selects them: the ones named alone, or with `add` (a
 *                                                    Ctrl-drag) added to the half's items selected; answers the picks
 *                                                    (the items of the one selection)
 *   makeMark [face:front|face:back] [name...]        Make a Mark (`makeMark(name, face?)`): a mark of the items selected, on the
 *                                                    face named (none: the members' face, else the working face), named
 *                                                    `name` (the words joined; none: "Mark <n>"), selected; the import's
 *                                                    marks it takes items from are set Unused in the step; answers it
 *   addToMark <id>                                   the card's Add to Mark (`addToMark`): the items selected join the mark made `id`
 *   removeFromMark <id>                              the card's Remove from Mark (`removeFromMark`)
 *   unmakeMark <id>                                  the card's Unmake on the mark made `id`: its members picked again
 *                                                    on its half
 *   flipMark <id>                                    the card's Flip on the mark made `id`
 *   mirrorMark <id>                                  the card's Mirror (`mirrorMark`), for halves that carry different PCBs: the
 *                                                    twin of the mark made `id` written on the other half; answers the twin's
 *                                                    id (`twin`) and the marks
 *   assignUse <use|none> [id [left|right|center]]    the Assign drop-down (`assignMark(side, id, use)`): `use` is
 *                                                    board-mount (Mounting Hole), standoff, cover-mount or unused, `none`
 *                                                    takes the use off; on the mark `id` of a half, else the selected
 *                                                    mark
 *   markUnused <id> [left|right|center] [on|off]     the Assign drop-down's Unused (`assignMark(side, id, 'unused')`, off:
 *                                                    `null`) on the mark `id` of a half (the board's first by default; on
 *                                                    by default)
 *   namePad <padId> [name...]                        the pad card's Name field (`setPadName`) on the pad `TRRS1.p1` (the half
 *                                                    of the pad selected, else the board's first; none clears it)
 *   mirrorPad <padId> [left|right|center]            the pad card's Mirror (`mirrorPadName`), for halves that carry different PCBs: the
 *                                                    pad's name written on the same pad of the other half
 *   assignMarkPart <kind:type> <id> [left|right|both] [top|bottom]
 *                                                    the card's Assign a Part on the mark `id` and the picker's Add: the
 *                                                    picker part on the mark, on the halves named (a mark made: its
 *                                                    half by default; a footprint: both), on the face named (the mark's
 *                                                    drawn face by default); the picker's own refusals
 *                                                    (`footprintRefusal`, `wallPartRefusal`) answer `{ error }` and add
 *                                                    nothing; answers the marks
 *
 * A store action that refuses (the reasons the card shows: `markUseRefusal`, `takeRefusal`, a part standing on the mark)
 * answers `{ error }` with its reason and writes nothing.
 *   projectSave                                      the project as the header's Save writes it, held here; answers the
 *                                                    open board's marks entry it carries (`markEditsByBoard`)
 *   projectLoad                                      the project `projectSave` held loaded as the header's Load does;
 *                                                    answers the marks entry the store holds once the board shows it
 *
 * The marks made are undo steps: `undo` right after `makeMark` takes the mark off the board, and `marks` does not list it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useProjectStore, type ProjectFile } from '@/stores/projectStore';
import { loadBoardNjosn } from '@/data/boardLoader';
import { footprintRefusal } from '@/components/viewport/PartPickerModal/partPicker.footprint';
import { njosnItemsOf } from '@/data/njosnMarks';
import { mcuBayPoseOf, mcuStandOf } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { partOnHalf } from '@/data/wallPartKinds';
import { pcbPartSeatsOf } from '@/components/viewport/mountToWall/mountToWall.pcbSeat';
import { PCB_SEAT_ENGINE } from '@/components/viewport/mountToWall/mountToWall.seat';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import type { LykillBoard, LykillMarkUse } from '@/types/lykillBoard';
import { LYKILL_MARK_USES } from '@/types/lykillBoard.marks';
import type { MarkupFace } from '@/types/keyboardTypes.markup';
import { zonesOfHalf } from './lykillApi.reads';
import { selectedPcbItemsOf, selectedPcbOf } from '@/stores/keyboardStore/selectionActions/selectionActions.pcb';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { CommandOutcome } from './lykillApi.types';

const SIDES = ['left', 'right', 'center'] as const;

const isSide = (arg: string | undefined): arg is LykillSide => (SIDES as readonly string[]).includes(arg ?? '');

/** The half `arg` names on `board` (its first body when none is named), or why not. */
function halfOf(board: LykillBoard, arg: string | undefined): LykillSide | { error: string } {
  if (arg === undefined) return board.topology.bodies[0] ?? { error: 'the board has no body' };
  if (!isSide(arg)) return { error: `${arg} is not left, right or center` };
  return board.topology.bodies.includes(arg) ? arg : { error: `the ${board.id} has no ${arg} half` };
}

/** The error of a command that runs on no open board. */
const noBoard = (command: string): CommandOutcome => ({ error: `${command}: no board is open` });

/** The pads the board file names on `side`'s half (as the pad card reads them): the pad's id and its name. */
export function padNamesOf(board: LykillBoard, side: LykillSide): { padId: string; name: string }[] {
  return (board.padNames ?? []).filter((r) => r.side === side).map((r) => ({ padId: r.padId, name: r.name }));
}

/** The read the `marks` command carries for `side`'s half from its `zones`: the items selected, each mark the user
 * made (its id, name, members, those the njosn lacks, whether its pattern is symmetric and flipped, what stands on it,
 * and each PCB part on it with its seat and the bar's lines of its fit), each MCU on the half (the footprint or mark it
 * names, whether that is a bay of the file, and the place and yaw it stands at, `null` where it stands nowhere), and the
 * footprints set aside. */
export function madeMarksNow(board: LykillBoard, side: LykillSide, zones: readonly PcbZone[]): CommandOutcome {
  const k = useKeyboardStore.getState();
  const hand = side === 'right' ? 'right' : 'left';
  const body = board.topology.bodies.includes(side) ? side : 'center';
  const seats = pcbPartSeatsOf(board, hand, k.parts, engineSeatsOf(k.partSeatsByBoard, board.id, PCB_SEAT_ENGINE), k.switchType);
  return {
    picks: selectedPcbItemsOf(k),
    selection: selectedPcbOf(k),
    padNames: padNamesOf(board, side),
    mcus: k.parts.filter((p) => p.kind === 'mcu' && partOnHalf(p, body)).map((p) => {
      const pose = mcuBayPoseOf(board, body, p.type, p, engineSeatsOf(k.partSeatsByBoard, board.id, PCB_SEAT_ENGINE));
      return {
        id: p.id, type: p.type, footprint: p.footprint ?? null, bay: mcuStandOf(board, body, p.footprint)?.bay !== undefined,
        at: pose ? { x: pose.x, y: pose.y, yawDeg: (pose.rotationRad * 180) / Math.PI } : null,
      };
    }),
    made: zones.flatMap((zone) => (zone.made ? [{
      id: zone.id, name: zone.markName, members: zone.made.members, missing: zone.made.missing,
      symmetric: zone.made.symmetric, flip: zone.made.flip, mark: zone.mark, place: zone.place,
      parts: seats.filter((s) => s.footprint === zone.id).map((s) => ({
        id: s.part.id, type: s.part.type, seat: s.seat, misses: s.misses, failure: 'failure' in s.made ? s.made.failure : null,
      })),
    }] : [])),
    unused: zones.filter((zone) => zone.use === 'unused').map((zone) => zone.id),
  };
}

/** The marks of `side`'s half as the `marks` command reads them, after a command. */
async function marksAfter(board: LykillBoard, side: LykillSide): Promise<CommandOutcome> {
  const now = useBoardStore.getState().activeBoard ?? board;
  return madeMarksNow(now, side, (await zonesOfHalf(now, side)) ?? []);
}

/** The project `projectSave` wrote, as the JSON text a project file holds. */
let savedProject: string | null = null;

/** The open board's marks entry in the store, and the marks the board shows. */
function projectMarksNow(): CommandOutcome {
  const board = useBoardStore.getState().activeBoard;
  return {
    entry: board ? useKeyboardStore.getState().markEditsByBoard[board.id] ?? null : null,
    shown: board ? { userMarks: board.userMarks ?? [], unused: (board.marks ?? []).filter((m) => m.use === 'unused').map((m) => `${m.side}:${m.njosn}`) } : null,
  };
}

/** The uses the Assign drop-down sets (`LYKILL_MARK_USES`, the file's spellings). */
const USES: readonly LykillMarkUse[] = LYKILL_MARK_USES;

/** `{ error }` of the reason a store action refused with, else null once `run` has finished. */
async function refusalOf(run: () => unknown): Promise<CommandOutcome | null> {
  try {
    await run();
    return null;
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** A command on the mark made `args[0]`: `edit` runs the store action; answers the marks of the mark's half, or the
 * reason the action refused with. */
async function madeMarkEdit(command: string, args: string[], edit: (id: string) => unknown): Promise<CommandOutcome> {
  if (args.length !== 1) return { error: `${command} takes <id>` };
  const board = useBoardStore.getState().activeBoard;
  if (!board) return noBoard(command);
  const held = board.userMarks?.find((mark) => mark.id === args[0]);
  if (!held) return { error: `${command}: no mark ${args[0]} the user made` };
  const refused = await refusalOf(() => edit(args[0]));
  return refused ?? marksAfter(board, held.side);
}

/** The half of the pad `padId`: the one the selection holds it on, else the board's first. */
function padSideOf(board: LykillBoard, padId: string): LykillSide | { error: string } {
  const held = selectedPcbOf(useKeyboardStore.getState()).find((ref) => ref.pcb === 'item' && ref.id === padId);
  return held?.side ?? halfOf(board, undefined);
}

export const MARKS_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  showPads: () => ({ error: 'showPads: Show Pads is gone; in Markup every pad and hole draws, always' }),
  pickPad: async (args) => {
    const add = args[args.length - 1] === 'add';
    const rest = add ? args.slice(0, -1) : args;
    if (rest.length < 1 || rest.length > 2) return { error: 'pickPad takes <id>[,<id>...] [left|right|center] [add]' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('pickPad');
    const side = halfOf(board, rest[1]);
    if (typeof side !== 'string') return { error: `pickPad: ${side.error}` };
    const njosn = await loadBoardNjosn(board);
    if (!njosn) return { error: `pickPad: the ${board.id} has no njosn` };
    const items = njosnItemsOf(njosn);
    const ids = rest[0].split(',').filter((id) => id !== '');
    const unknown = ids.filter((id) => !items.has(id));
    if (ids.length === 0 || unknown.length > 0) return { error: `pickPad: no pad or hole ${unknown.join(', ') || rest[0]}` };
    useKeyboardStore.getState().selectPcbItems(side, ids, add);
    return { picks: selectedPcbItemsOf(useKeyboardStore.getState()) };
  },
  makeMark: async (args) => {
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('makeMark');
    const side = selectedPcbItemsOf(useKeyboardStore.getState())?.side;
    if (!side) return { error: 'makeMark: no pad or hole is selected' };
    const faceArg = args[0]?.startsWith('face:') ? args[0].slice('face:'.length) : undefined;
    if (faceArg !== undefined && faceArg !== 'front' && faceArg !== 'back') return { error: `makeMark: ${faceArg} is not front or back` };
    const face: MarkupFace | undefined = faceArg;
    let id = '';
    const refused = await refusalOf(async () => { id = await useKeyboardStore.getState().makeMark(args.slice(faceArg === undefined ? 0 : 1).join(' '), face); });
    return refused ?? { id, ...(await marksAfter(board, side)) };
  },
  addToMark: (args) => madeMarkEdit('addToMark', args, (id) => useKeyboardStore.getState().addToMark(id)),
  removeFromMark: (args) => madeMarkEdit('removeFromMark', args, (id) => useKeyboardStore.getState().removeFromMark(id)),
  unmakeMark: (args) => madeMarkEdit('unmakeMark', args, (id) => useKeyboardStore.getState().unmakeMark(id)),
  flipMark: (args) => madeMarkEdit('flipMark', args, (id) => useKeyboardStore.getState().flipMark(id)),
  mirrorMark: async (args) => {
    let twin = '';
    const done = await madeMarkEdit('mirrorMark', args, async (id) => { twin = await useKeyboardStore.getState().mirrorMark(id); });
    return 'error' in done ? done : { twin, ...done };
  },
  assignUse: async (args) => {
    if (args.length < 1 || args.length > 3) return { error: `assignUse takes <${USES.join('|')}|none> [id [left|right|center]]` };
    const use = args[0] === 'none' ? null : USES.find((u) => u === args[0]);
    if (use === undefined) return { error: `assignUse: ${args[0]} is none or one of ${USES.join(', ')}` };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('assignUse');
    const held = useKeyboardStore.getState().selectedZone;
    const side = args[1] === undefined ? held?.side : halfOf(board, args[2]);
    const id = args[1] ?? held?.id;
    if (id === undefined || side === undefined) return { error: 'assignUse: no mark is selected' };
    if (typeof side !== 'string') return { error: `assignUse: ${side.error}` };
    const refused = await refusalOf(() => useKeyboardStore.getState().assignMark(side, id, use));
    return refused ?? marksAfter(board, side);
  },
  namePad: async (args) => {
    if (args.length < 1) return { error: 'namePad takes <padId> [name...]' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('namePad');
    const side = padSideOf(board, args[0]);
    if (typeof side !== 'string') return { error: `namePad: ${side.error}` };
    const refused = await refusalOf(() => useKeyboardStore.getState().setPadName(side, args[0], args.slice(1).join(' ')));
    return refused ?? marksAfter(useBoardStore.getState().activeBoard ?? board, side);
  },
  mirrorPad: async (args) => {
    if (args.length < 1 || args.length > 2) return { error: 'mirrorPad takes <padId> [left|right|center]' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('mirrorPad');
    const side = args[1] === undefined ? padSideOf(board, args[0]) : halfOf(board, args[1]);
    if (typeof side !== 'string') return { error: `mirrorPad: ${side.error}` };
    const refused = await refusalOf(() => useKeyboardStore.getState().mirrorPadName(side, args[0]));
    return refused ?? marksAfter(useBoardStore.getState().activeBoard ?? board, side);
  },
  markUnused: async (args) => {
    const on = args.length > 1 && (args[args.length - 1] === 'on' || args[args.length - 1] === 'off') ? args[args.length - 1] === 'on' : true;
    const rest = args.length > 1 && (args[args.length - 1] === 'on' || args[args.length - 1] === 'off') ? args.slice(0, -1) : args;
    if (rest.length < 1 || rest.length > 2) return { error: 'markUnused takes <id> [left|right|center] [on|off]' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('markUnused');
    const side = halfOf(board, rest[1]);
    if (typeof side !== 'string') return { error: `markUnused: ${side.error}` };
    try {
      await useKeyboardStore.getState().assignMark(side, rest[0], on ? 'unused' : null);
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
    return marksAfter(board, side);
  },
  projectSave: (args) => {
    if (args.length > 0) return { error: 'projectSave takes no arguments' };
    savedProject = JSON.stringify(useProjectStore.getState().serializeProject());
    return projectMarksNow();
  },
  projectLoad: async (args) => {
    if (args.length > 0) return { error: 'projectLoad takes no arguments' };
    if (savedProject === null) return { error: 'projectLoad: no project was saved by projectSave' };
    useProjectStore.getState().hydrateProject(JSON.parse(savedProject) as ProjectFile);
    // The board's file settles in after the load: the marks show once it has.
    for (let waited = 0; waited < 100; waited += 1) {
      const board = useBoardStore.getState().activeBoard;
      const entry = board ? useKeyboardStore.getState().markEditsByBoard[board.id] : undefined;
      if (board && (entry === undefined || JSON.stringify(entry.userMarks) === JSON.stringify(board.userMarks ?? []))) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return projectMarksNow();
  },
  assignMarkPart: async (args) => {
    if (args.length < 2 || args.length > 4) return { error: 'assignMarkPart takes <kind:type> <id> [left|right|both] [top|bottom]' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return noBoard('assignMarkPart');
    const [halvesArg, mountArg]: (string | undefined)[] = [args[2], args[3]];
    const own = board.userMarks?.find((mark) => mark.id === args[1])?.side;
    const ownHalves = own === 'left' || own === 'right' ? own : 'both';
    const halves = halvesArg === undefined ? ownHalves : halvesArg === 'left' || halvesArg === 'right' || halvesArg === 'both' ? halvesArg : null;
    const mount = mountArg === 'top' || mountArg === 'bottom' ? mountArg : null;
    if (!halves) return { error: `assignMarkPart: ${String(halvesArg)} is not left, right or both` };
    if (mountArg !== undefined && !mount) return { error: `assignMarkPart: ${mountArg} is not top or bottom` };
    const side: LykillSide = own ?? (board.topology.bodies.includes('left') ? (halves === 'right' ? 'right' : 'left') : board.topology.bodies[0]);
    const zone = (await zonesOfHalf(board, side))?.find((z) => z.id === args[1]);
    if (!zone) return { error: `assignMarkPart: no mark ${args[1]} on the ${side} half` };
    const picker = await import('@/components/viewport/PartPickerModal/partPicker.wallParts');
    const part = picker.wallPickerPartOf(args[0]);
    if (!part) return { error: `assignMarkPart: no picker part \`${args[0]}\`` };
    const { NO_PLACEMENT } = await import('@/data/wallPartKinds');
    const view = picker.placementViewOf(
      board, part, NO_PLACEMENT, { halves, mount, components: null }, { picked: null, held: null },
      { id: zone.id, drawn: zone.face === 'back' ? 'bottom' : 'top' },
    );
    const { addWallPart } = await import('@/components/viewport/PartPickerModal/partPicker.add');
    // The picker's Add under the picker's refusals: one part a face, a record on the half, a part a footprint takes.
    const refusal = picker.wallPartRefusal(part, board)
      ?? (part.kind === 'pcbEncoder' ? `${part.name} is a key's part, not one a mark takes` : null)
      ?? footprintRefusal(board, useKeyboardStore.getState().parts, part, view.halves, view.mount, zone.id, null);
    if (refusal) return { error: `assignMarkPart: ${refusal}` };
    addWallPart(part, view, null, undefined, zone.id);
    return marksAfter(board, side);
  },
};
