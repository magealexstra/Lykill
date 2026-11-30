/**
 * lykillApi.markup.ts -- the markup tool's commands, part of the command table (`lykillApi.commands.ts`): each bound to
 * the store action the Edit menu's Markup button, its Show Clean switch, a click on a mark and the card's Name field
 * call, and a read of one half's marks.
 *
 *   markup on|off                      the Edit menu's Markup button (`toggleMarkup`): on, the PCB shown alone and the
 *                                      dirty marks drawn; off, the layers it found put back; an error off a PCB board;
 *                                      answers the read below
 *   showClean on|off                   Markup's Show Clean switch (`setMarkupShowClean`)
 *   pickMark <id> [left|right|center] [add]
 *                                      a click on the mark `id` (a footprint's njosn id, a mounting hole's footprint id,
 *                                      or a made mark's) of a half (the board's first by default): `selectZone`, the
 *                                      whole selection, the Edit menu opened; with `add` a Ctrl-click
 *                                      (`togglePcbMember`): the mark joins the half's selection or leaves it; answers
 *                                      the selected mark's card and the selection (marks and items, as stored)
 *   pickItem <id> [left|right|center] [add]
 *                                      a click on the item `id` (a pad `TRRS1.p1` or a hole of the njosn) of a half:
 *                                      `selectPcbItem`; with `add` a Ctrl-click (`togglePcbMember`); answers as pickMark
 *   face front|back                    the view card's Faces selector (`setMarkupFace`); answers the working face
 *   nameMark <id> [name...]            the card's Name field left with `name` (the words joined; none clears it) on the
 *                                      selected mark's half when it is `id`, else the board's first; answers its card
 *   marks [left|right|center]          one half's marks (the board's first by default): Markup and Show Clean, the
 *                                      working face, the layers Markup found, each dirty mark (id, kind, face, place,
 *                                      use) and each clean one (id, kind, mark, name, use), the selected mark's card, the
 *                                      selection (`selection`) and the items in it (`picks`), the named pads
 *                                      (`padNames`: id, name), the marks made with their members and parts, and the
 *                                      footprints set aside (`madeMarksNow`). A mark's `use` is the zone's
 *                                      (`zone.use`: `board-mount`, `standoff`, `cover-mount`, `unused`), null where it has none
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isPcbTierBoard } from '@/data/boardLoader';
import { selectIsPcbRendered } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import type { LykillBoard } from '@/types/lykillBoard';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import { loadBoardNjosn } from '@/data/boardLoader';
import { njosnItemsOf } from '@/data/njosnMarks';
import { selectedPcbOf } from '@/stores/keyboardStore/selectionActions/selectionActions.pcb';
import { zonesOfHalf } from './lykillApi.reads';
import { madeMarksNow, padNamesOf } from './lykillApi.marks';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { CommandOutcome } from './lykillApi.types';

const SIDES = ['left', 'right', 'center'] as const;

/** The half `arg` names (the board's first body when none is named), or why it cannot be read. */
function halfOf(board: LykillBoard, arg: string | undefined): LykillSide | string {
  if (arg === undefined) return board.topology.bodies[0] ?? 'the board has no body';
  const side = (SIDES as readonly string[]).includes(arg) ? (arg as LykillSide) : null;
  if (!side) return `${arg} is not left, right or center`;
  return board.topology.bodies.includes(side) ? side : `the ${board.id} has no ${side} half`;
}

const isSide = (half: LykillSide | string): half is LykillSide => (SIDES as readonly string[]).includes(half);

/** The selected mark's card: what it is, its name and whether it is clean, and which of how many a click picked. */
async function cardNow(board: LykillBoard): Promise<CommandOutcome> {
  const zone = useKeyboardStore.getState().selectedZone;
  if (!zone) return { selected: null };
  const found = (await zonesOfHalf(board, zone.side))?.find((z) => z.kind === zone.kind && z.id === zone.id);
  return {
    selected: {
      id: zone.id, kind: zone.kind, side: zone.side, stack: zone.stack ?? null,
      name: found?.markName ?? null, clean: found?.clean ?? null, mark: found?.mark ?? null, use: found?.use ?? null,
      fileName: board.marks?.find((m) => m.side === zone.side && m.njosn === zone.id)?.name ?? null,
    },
  };
}

/** One half's marks and the markup tool's state (see the header). */
async function marksNow(board: LykillBoard, side: LykillSide): Promise<CommandOutcome> {
  const k = useKeyboardStore.getState();
  const zones: PcbZone[] = (await zonesOfHalf(board, side)) ?? [];
  return {
    boardId: board.id, side, markup: k.markupLayers !== null, showClean: k.markupShowClean, face: k.markupFace, layersFound: k.markupLayers,
    showPCB: k.showPCB, showKeycaps: k.showKeycaps, showSwitches: k.showSwitches,
    dirty: zones.filter((z) => !z.clean).map((z) => ({ id: z.id, kind: z.kind, face: z.face, x: z.x, y: z.y, use: z.use })),
    clean: zones.filter((z) => z.clean).map((z) => ({ id: z.id, kind: z.kind, mark: z.mark, name: z.markName, use: z.use })),
    selection: selectedPcbOf(k),
    padNames: padNamesOf(board, side),
    ...(await cardNow(board)),
    ...madeMarksNow(board, side, zones),
  };
}

/** The open board, or the error naming why the command cannot run. */
function openBoard(command: string): LykillBoard | CommandOutcome {
  const board = useBoardStore.getState().activeBoard;
  return board ?? { error: `${command}: no board is open` };
}

const isBoard = (value: LykillBoard | CommandOutcome): value is LykillBoard => 'topology' in value && !('error' in value);

/** `args` without a trailing `add` (the Ctrl-click) and whether it was there. */
function withoutAdd(args: string[]): { rest: string[]; add: boolean } {
  const add = args[args.length - 1] === 'add';
  return { rest: add ? args.slice(0, -1) : args, add };
}

/** The selection after a click: the selected mark's card with the members of the one selection. */
async function clickedNow(board: LykillBoard): Promise<CommandOutcome> {
  return { ...(await cardNow(board)), selection: selectedPcbOf(useKeyboardStore.getState()) };
}

/** The on or off of a one-argument switch command. */
const onOff = (args: string[]): boolean | null => (args.length === 1 && (args[0] === 'on' || args[0] === 'off') ? args[0] === 'on' : null);

export const MARKUP_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  markup: async (args) => {
    const on = onOff(args);
    if (on === null) return { error: 'markup takes on or off' };
    const board = openBoard('markup');
    if (!isBoard(board)) return board;
    const k = useKeyboardStore.getState();
    if (!selectIsPcbRendered(k) || !isPcbTierBoard(board.id)) return { error: `markup: the ${board.id} is not shown as a PCB board` };
    if ((k.markupLayers !== null) !== on) k.toggleMarkup();
    return marksNow(board, board.topology.bodies[0]);
  },
  showClean: (args) => {
    const on = onOff(args);
    if (on === null) return { error: 'showClean takes on or off' };
    useKeyboardStore.getState().setMarkupShowClean(on);
    return { showClean: on };
  },
  pickMark: async (args) => {
    const { rest, add } = withoutAdd(args);
    if (rest.length < 1 || rest.length > 2) return { error: 'pickMark takes <id> [left|right|center] [add]' };
    const board = openBoard('pickMark');
    if (!isBoard(board)) return board;
    const side = halfOf(board, rest[1]);
    if (!isSide(side)) return { error: `pickMark: ${side}` };
    const zone = (await zonesOfHalf(board, side))?.find((z) => z.id === rest[0]);
    if (!zone) return { error: `pickMark: no mark ${rest[0]} on the ${side} half` };
    const k = useKeyboardStore.getState();
    if (add) {
      k.togglePcbMember({ pcb: 'mark', id: zone.id, kind: zone.kind, side });
    } else {
      k.selectZone({ id: zone.id, kind: zone.kind, side });
      k.openEditMenu();
    }
    return clickedNow(board);
  },
  pickItem: async (args) => {
    const { rest, add } = withoutAdd(args);
    if (rest.length < 1 || rest.length > 2) return { error: 'pickItem takes <id> [left|right|center] [add]' };
    const board = openBoard('pickItem');
    if (!isBoard(board)) return board;
    const side = halfOf(board, rest[1]);
    if (!isSide(side)) return { error: `pickItem: ${side}` };
    const njosn = await loadBoardNjosn(board);
    if (!njosn) return { error: `pickItem: the ${board.id} has no njosn` };
    if (!njosnItemsOf(njosn).has(rest[0])) return { error: `pickItem: no pad or hole ${rest[0]}` };
    const k = useKeyboardStore.getState();
    if (add) k.togglePcbMember({ pcb: 'item', id: rest[0], side });
    else k.selectPcbItem({ id: rest[0], side });
    return clickedNow(board);
  },
  face: (args) => {
    const face = args[0];
    if (args.length !== 1 || (face !== 'front' && face !== 'back')) return { error: 'face takes front or back' };
    useKeyboardStore.getState().setMarkupFace(face);
    return { face };
  },
  nameMark: async (args) => {
    if (args.length < 1) return { error: 'nameMark takes <id> [name...]' };
    const board = openBoard('nameMark');
    if (!isBoard(board)) return board;
    const held = useKeyboardStore.getState().selectedZone;
    const side = held?.id === args[0] ? held.side : board.topology.bodies[0];
    if (!(await zonesOfHalf(board, side))?.some((z) => z.id === args[0])) return { error: `nameMark: no mark ${args[0]} on the ${side} half` };
    useKeyboardStore.getState().setMarkName(side, args[0], args.slice(1).join(' '));
    return marksNow(board, side);
  },
  marks: async (args) => {
    if (args.length > 1) return { error: 'marks takes [left|right|center]' };
    const board = openBoard('marks');
    if (!isBoard(board)) return board;
    const side = halfOf(board, args[0]);
    return isSide(side) ? marksNow(board, side) : { error: `marks: ${side}` };
  },
};
