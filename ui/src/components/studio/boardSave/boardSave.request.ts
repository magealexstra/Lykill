/**
 * boardSave.request -- what the header's Save and Save As carry (a board's save, with a PCB board's marks on it), the
 * board file built in the page from it (`buildBoardFile`), the post of that file to the dev server's writer
 * (`vite.boardWrite`) and the reply it gets back, and the thumb shapes a save writes. The build reaches no server; the
 * write is dev only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  LykillBoard, LykillFlatLayout, LykillStampPose, LykillKeymap, LykillCase, LykillMarkRecord, LykillPadNameRecord, LykillPartRecord, LykillPoseDefaults, LykillSwitch,
  LykillSwitchCompatibility, LykillUserMarkRecord
} from '@/types/lykillBoard';
import type { KeyPartsOfBoard } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import type { LykillTextures } from '@/types/lykillBoard.textures';
import type { LykillAcceptedCaution } from '@/types/lykillBoard.cautions';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { LykillHandSet, LykillHandSetId } from '@/types/lykillBoard.handSets';
import { ASSIGN_HANDS, type AssignWork, handOfWork, isOneBody, workToAssignment } from '../edit/EditAssign.work';
import { listBoards, listSavedBoard } from '@/data/boardLoader';
import { type BuiltBoard, builtFileOfBody } from './boardSave.build';
import type { BoardIndexRecord } from 'virtual:board-index';
import type { PickedPartTypes, SavedHoles, SavedMarkName } from './boardSave.workingSet';
import type { LykillPlacements, LykillSwitchPlacement, LykillThumbShapes } from '@/types/lykillBoard.welledLayout';

/**
 * `created`: a new board file was written; `overwritten`: an existing layout board's file was written over whole;
 * `notCarried`: the lines naming the PCB-only parts the save left out of a hand-wired board (empty: none).
 */
export type SaveOutcome =
  | { ok: true; created: boolean; overwritten: boolean; notCarried: string[] }
  | { ok: false; reason: string };

/**
 * The welled layout a save sends, the board's hand-free welled data: the board's own seats (absent on a board with no
 * welled layout: the first build, whose seats the board file's build copies from the switches it writes) and the thumb
 * shapes, each only when there is one. The build writes it as the `welled` block. What is posed under a hand is the request's
 * hand set (`SavedHandSet`).
 */
export interface SavedWelled {
  seats?: Record<string, LykillSwitchPlacement>;
  thumbShape?: LykillThumbShapes;
}

/** A neither key's place as a save sends it: its place on its hand's anchor, stamped by a Save with that anchor. */
export type SavedNeitherPlace = LykillStampPose & { stamp?: LykillStampPose };

/** The welled layout to send from its parts (`SavedWelled`). */
export const welledToSave = (seats: Record<string, LykillSwitchPlacement> | undefined, thumbShapes: LykillThumbShapes | undefined): SavedWelled => ({
  ...(seats ? { seats } : {}), ...(thumbShapes ? { thumbShape: thumbShapes } : {}),
});

/**
 * THE ACTIVE HAND'S SET a save sends (`BoardSaveRequest.handSet`): the hand's set id and its set, everything the
 * session posed under that hand (`LykillHandSet`: its moves, neither places, parts' welled seats, Hand Pose moves and
 * caches, stamped by a Save with the hand it was recorded under), or none where it holds nothing. The build writes it
 * over its id and keeps every other set the file has.
 */
export interface SavedHandSet {
  id: LykillHandSetId;
  set?: LykillHandSet;
}

/**
 * One save: the finger assignment, whole or in part (`work`, written as the file's `assignment` block), the welled layout (the file's
 * `welled` block), the active hand's set (`handSet`, merged into the file's `handSets`), the keys the user added (`added`, full records: written into the file's switches, seated in the
 * welled layout at their flat seat), the ids of the keys the user deleted, the file's and the added ones (`removed`:
 * marked `removed` in the file, their definitions kept, every block the request carries naming them as any key), the file's keys Assign renamed (`renamed`:
 * renamed in the file first, every block the request carries already under the new ids), the board's parts (`boardParts`, `partRecordsToSave`: one record per instance with its seat,
 * written as the file's `parts` whole), the pose defaults (the board's own pose knobs, written as the file's
 * `poseDefaults` block; a knob the file leaves out is written only where the user changed it), the board's case
 * (`caseBlock`, written whole as the file's `case` block, the same rule for a field it leaves out), the keymap as shown (the file's `keymap` block, so the board opens as it was saved) and the
 * flat-only mark as shown (the file's `flatOnly`, set or taken off; a flat-only board's file carries no `welled` block).
 * `parts` (`partsOfStore`): each key's own part and socket chosen in the app, written as that switch's `part` and
 * `socket`, the cap size its override holds, written as its `unitWidth` / `unitHeight`. `placements` and
 * `switchCompatibility`: the positions at the switch a change to the picker's switch baked, and that switch
 * (`partPicker.rescale.ts`); absent keeps the file's. `pickedParts` (`pickedPartsToSave`): the encoder the user chose
 * themself, written on the encoder records of its halves. A PCB board's own save is this same request, with its marks
 * on it (`pcb`).
 */
export interface BoardSaveRequest {
  /** The board open in the app: its file is the source of everything the request does not carry. */
  boardId: string;
  /** The id the board is saved under: its own (the file is written in place) or another (a new layout board). */
  name: string;
  work: AssignWork;
  welled: SavedWelled;
  /** The active hand's set (`SavedHandSet`), written over its id; every other set the file has is kept. */
  handSet: SavedHandSet;
  /** The flat engine's own section (its board height), written as the file's `flat` block whole; `{}` takes the file's block out. */
  flat: LykillFlatLayout;
  added: readonly LykillSwitch[];
  removed: readonly string[];
  /** The file's keys Assign renamed, each id on disk to the id the session holds; empty: none renamed. */
  renamed: Readonly<Record<string, string>>;
  boardParts: LykillPartRecord[];
  poseDefaults: LykillPoseDefaults;
  /** The board's case as the store holds it (`caseBlockToSave`: the fields the file carries, and each it leaves out
   * that the user changed), written whole as the file's `case` block; absent: the file has none and none is written. */
  caseBlock?: LykillCase;
  keymap?: LykillKeymap;
  /** The textures as they stand that differ from the default (`texturesToSave`); `{}` takes the file's block out. */
  textures: LykillTextures;
  flatOnly: boolean;
  parts?: KeyPartsOfBoard;
  placements?: LykillPlacements;
  switchCompatibility?: LykillSwitchCompatibility[];
  pickedParts: PickedPartTypes;
  /** A PCB board's save under its own id only: the marks over its file (`PcbMarksRequest`). */
  pcb?: PcbMarksRequest;
  /** A Save As under another name only: the halves the new board is written with (`boardOfHalves`); absent, the halves the file has. */
  halves?: BoardHalves;
  /** The collisions bar's cautions accepted as the session has them (`shownAcceptedCautions`), written as the file's
   * `acceptedCautions` whole; `[]` takes the file's list out. */
  acceptedCautions: LykillAcceptedCaution[];
}

/** The writer's reply (`listed`: the written board's list record). */
interface SaveReply {
  ok?: boolean;
  created?: boolean;
  overwritten?: boolean;
  listed?: BoardIndexRecord;
  error?: string;
}

function parseReply(text: string): SaveReply | null {
  try {
    return JSON.parse(text) as SaveReply;
  } catch {
    return null;
  }
}

/**
 * What a Save of a PCB board under its own id sends over a layout board's save (`BoardSaveRequest.pcb`): the `holes`
 * set not built or built, the board's `marks`, `userMarks` and `padNames` as edited in memory (the uses assigned, the
 * marks made, the pads named) and the marks' `names` given or taken off over them. The rest of the request is the
 * layout board's, written into the PCB board's own file.
 */
export interface PcbMarksRequest {
  holes: SavedHoles;
  names: SavedMarkName[];
  marks: LykillMarkRecord[];
  userMarks: LykillUserMarkRecord[];
  padNames: LykillPadNameRecord[];
}

/** The body the board file's build reads of a save (`BoardSaveRequest`, `buildBoardFileOf`). */
function saveBodyOf(request: BoardSaveRequest): object {
  const { boardId, name, work, welled, handSet, flat, added, removed, renamed, boardParts, poseDefaults, caseBlock, keymap, textures, flatOnly, parts, placements, switchCompatibility, pickedParts, pcb, halves, acceptedCautions } = request;
  return {
    boardId, name, assignment: workToAssignment(work), welled, handSet, flat, boardParts, poseDefaults, case: caseBlock, textures, flatOnly, acceptedCautions,
    ...(pcb ? { holes: pcb.holes, marks: pcb.marks, userMarks: pcb.userMarks, padNames: pcb.padNames, ...(pcb.names.length > 0 ? { markNames: pcb.names } : {}) } : {}),
    ...(halves ? { halves } : {}),
    ...(added.length > 0 ? { added } : {}),
    ...(removed.length > 0 ? { removed } : {}),
    ...(Object.keys(renamed).length > 0 ? { renamed } : {}),
    ...(keymap ? { keymap } : {}),
    ...(parts ? { parts } : {}),
    ...(placements ? { placements } : {}),
    ...(switchCompatibility ? { switchCompatibility } : {}),
    ...pickedParts,
  };
}

/**
 * The save written: the board file built in the page from the request (`buildBoardFile`), posted to the dev server's
 * writer with where it goes (the board's own file, or Save As's board: its id, the source's category, and whether it
 * writes over the listed board of that id), and the outcome as the reply says it, or why none came. A refused build
 * posts nothing.
 */
export async function postBoardSave(request: BoardSaveRequest): Promise<SaveOutcome> {
  const built = await buildBoardFile(request);
  if (!built.ok) return built;
  const ownFile = request.name === request.boardId;
  const listed = listBoards();
  const category = listed.find((b) => b.id === request.boardId)?.category;
  if (!ownFile && category === undefined) return { ok: false, reason: `${request.boardId} is not in the board list; the file was not written.` };
  const saveAs = ownFile ? {} : { saveAs: { category, overwrite: listed.some((b) => b.id === request.name) } };
  return postWrite({ id: request.name, file: built.board, ...saveAs }, built.notCarried);
}

/**
 * The board file a save of the request writes, built in the page (`builtFileOfBody`) and written nowhere: under the
 * board's own id, what an export of the board carries.
 */
export function buildBoardFile(request: BoardSaveRequest): Promise<BuiltBoard> {
  return builtFileOfBody(saveBodyOf(request));
}

/** One request to the board writer, and the outcome as the reply says it (`notCarried`: the build's lines), or why none came. */
async function postWrite(body: object, notCarried: string[]): Promise<SaveOutcome> {
  try {
    const res = await fetch('/api/board-write/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const parsed = parseReply(await res.text());
    if (res.ok && parsed?.ok) {
      // The board the save wrote is listed from the reply's record at once: a new board joins the list, a rewritten
      // board's key counts refresh.
      if (parsed.listed) listSavedBoard(parsed.listed);
      return { ok: true, created: Boolean(parsed.created), overwritten: Boolean(parsed.overwritten), notCarried };
    }
    return { ok: false, reason: parsed?.error ?? `The save did not reach the board writer (the dev server answered ${res.status}); the file was not written.` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * The thumb shapes a save writes: a one-body board has one hand in use (`handOfWork`; its keys carry no hand), so it
 * writes ONE block, under that hand, and only the block whose keys are that hand's thumb keys; a block held under the
 * other hand (left behind by Move to the other hand) is not written. A board with two bodies writes its shapes as
 * they are.
 */
export function thumbShapesForSave(
  board: LykillBoard, work: AssignWork, shapes: LykillThumbShapes | undefined,
): LykillThumbShapes | undefined {
  if (!shapes || !isOneBody(board)) return shapes;
  const hand = handOfWork(work);
  const thumbs = new Set(work[hand].thumbs);
  const own = ASSIGN_HANDS.map((name) => shapes[name]).find((shape) => shape !== undefined && shape.keys.every((k) => thumbs.has(k.keyId)));
  return own ? { [hand]: own } : undefined;
}
