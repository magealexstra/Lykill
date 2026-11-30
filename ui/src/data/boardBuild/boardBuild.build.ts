/**
 * boardBuild.build -- THE BUILD OF A BOARD FILE: the one function that makes the file a Save, a Save As or an export
 * carries, from the save's request and the board as the page holds it. JSON in, JSON out: no file is read or written
 * here. The page builds the file and the dev server's writer only puts it in place (`vite.boardWrite`); an export
 * carries it as it is.
 *
 * THE SOURCE is what the page already has (`BoardBuildSource`): the board file as the page loaded it, its njosn (a PCB
 * board's, for its marks), and the part catalog. Freshness: the build merges into the copy of the file the page loaded,
 * not into the file as it is on disk at the moment of the save. In the repository version the file watcher reloads the
 * page when a board file changes, and a board a save rewrote is read again from the server, so the two are the same in
 * use.
 *
 * THE REQUEST (`body`, the save's body, `saveBodyOf` in `boardSave.request.ts`): `{ boardId, name, assignment, welled?,
 * handSet?, flat?, added?, removed?, renamed?, switchCompatibility?, placements?, parts?, boardParts?, poseDefaults?,
 * case?, keymap?, textures?, acceptedCautions?, flatOnly?, encoderType?, encoderHalves?, halves? }`, and on a PCB
 * board's save under its own id its marks (`holes`, `marks`, `userMarks`, `padNames`, `markNames`).
 *
 *   assignment: `{ hands }`, whole or in part; no hand with a key writes no block.
 *   placements: switch id -> x, y, rotationDeg, written into those switches; the switch change's bake sends every
 *     key's, with the seats and thumb shapes in `welled`, and `switchCompatibility`, the switch the positions are at,
 *     written as `hardware.switchCompatibility`; absent keeps the file's.
 *   parts: switch id -> { part, socket, unitWidth?, unitHeight?, keycapProfile? }, written into that switch (a size of 1
 *     is absent).
 *   welled: { seats?, thumbShape? }, the board's hand-free welled data, written as the file's `welled` block (none into a
 *     flat-only board's file: `flatOnly`, or one body for two hands); absent seats are the first build's, copied from
 *     the switches written.
 *   handSet: { id, set? }, the active hand's set, written over its id in the file's `handSets`, every other set kept as
 *     the file has it, renamed with the switches; a flat-only file's sets lose their welled entries, named in
 *     `notCarried`.
 *   added: the switches the user added, full records; written into `switches` (each body's matrix numbered from 0) and
 *     seated in `welled.seats` at their flat seat.
 *   removed: the ids of the switches the user deleted; each is written marked `removed: true`, its definition kept.
 *   renamed: the file's keys Assign renamed, id in the file to new id; the file's keys take the new ids first.
 *   boardParts, poseDefaults, case, keymap, textures, acceptedCautions, flat: each written as the file's block whole;
 *     absent keeps the file's.
 *   flatOnly: true marks the board flat only (no `welled` block); false takes the mark off; absent keeps the file's.
 *   halves: left, both or right, a Save As of a layout board under another name only (`src/data/boardHalves`).
 *
 * The flat engine's Hand Pose moves are posed under a hand: they are in the hand set; a top-level `handPoseMoves` is
 * refused by name.
 *
 * WHAT IS BUILT. Under the board's own id: the board's file whole (a PCB board's with its marks laid on,
 * `boardBuild.marks.ts`, and a `welled` block only once it holds a decision or already has one). A layout board under
 * another name: a copy of the whole board (`deriveCopy`), in the halves asked for (`withHalves`). A PCB board under
 * another name: its hand-wired layout board (`deriveHandWired`), its PCB-only parts carried by their hand-wired leads or
 * named in `notCarried`. A layout board drops its PCB-only parts on every save, named in `notCarried`. Every file the
 * build hands back has passed the loader's own check (`assertWritable`), so the writer never sees a file the loader
 * would refuse.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { FILE_ID_PATTERN } from '../fileIdSlug';
import { flatOnlyReasonOf } from '../boardCurvability';
import { expandKeySpecs, poolKeySpecs } from '../boardLoader.keySpecs';
import type { PeripheralCatalogEntry } from '../peripheralCatalog';
import type { LykillBoard } from '../../types/lykillBoard';
import {
  checkAcceptedCautions, checkBoardParts, checkCase, checkEncoderPart, checkFlat, checkHalves, checkHands, checkKeymap, checkParts,
  checkPlacements, checkPoseDefaults, checkSwitchCompatibility, checkTextures, checkWelled, rotaryFamiliesOf, withAcceptedCautionList,
  withBoardParts, withCase, withEncoderPart, withFlat, withKeymap, withPoseDefaults, withTextures, type WelledInput,
} from './boardBuild.checks';
import { checkHandSet, handSetHoldsWelledDecision, handSetsWithoutWelled, mergedHandSets, withHandSets } from './boardBuild.handSets';
import { counterpartsOf, withoutPcbOnlyParts } from './boardBuild.counterparts';
import { deriveCopy, deriveHandWired, switchesWithPlacements, welledBlock, withParts, withSwitchCompatibility } from './boardBuild.derive';
import { assertWritable, boardWholeContent } from './boardBuild.content';
import { checkAddedSwitches, welledWithAdds, withAddedSwitches } from './boardBuild.addedKeys';
import { checkSaveHalves, withHalves } from './boardBuild.halves';
import { withPcbMarks } from './boardBuild.marks';
import { checkRemovedSwitches, withRemovedMarks } from './boardBuild.removedKeys';
import { checkRenamedSwitches, withRenamedSwitches } from './boardBuild.renamedKeys';
import { BoardBuildError, isObject, type Json } from './boardBuild.types';

/** What the build reads besides the request: the board as the page holds it, and the part catalog. */
export interface BoardBuildSource {
  /** The board the save is of, and where its file sits: its tier and category, as the board list holds them. */
  id: string;
  tier: 'pcbs' | 'layouts';
  category: string;
  /** The board file as the page loaded it, in the file's own shape (its spec table not laid into its keys). */
  file: Json;
  /** The njosn beside the board's file (a PCB board's), read for its marks; null: none. */
  njosn: Json | null;
  /** The part catalog's entries (`PERIPHERAL_LIST`): the part kinds, the rotary families and the hand-wired leads. */
  catalog: readonly PeripheralCatalogEntry[];
}

/** How the build's refusals name what asked for the file: the Save and its write (repository), the export (site). */
const THE_SAVE = __LYKILL_SITE__ ? 'The export' : 'The save';
const THE_SAVES = __LYKILL_SITE__ ? 'the export\'s' : 'the save\'s';
const NOTHING_WRITTEN = __LYKILL_SITE__ ? 'nothing exported' : 'nothing written';

/** A board file built (`board`, and `notCarried`: the lines naming what the request carried and the file does not
 * take), or why it was refused; nothing is built then. */
export type BoardBuilt = { ok: true; board: Json; notCarried: string[] } | { ok: false; reason: string };

/** An id the request names: lowercase ASCII letters, digits and hyphens. */
function requireName(value: unknown, what: string): string {
  if (typeof value !== 'string' || !FILE_ID_PATTERN.test(value)) {
    throw new BoardBuildError(`${what} must be lowercase ASCII letters, digits and hyphens (1 to 64 characters, not starting with a hyphen).`);
  }
  return value;
}

/**
 * The line that names what a request's welled layout carried and a flat-only board's file does not take (`reason`: why
 * the board is flat only): the thumb shape. None when it carried none. What the hand sets lose with it is named by
 * `handSetsWithoutWelled`.
 */
function welledNotWritten(input: WelledInput, reason: string): string[] {
  return input.thumbShape ? [`the welled layout (the thumb shape) was not written: ${reason}`] : [];
}

/** The board file the save of `body` writes, built from `source` (see the file's head), or why it is refused. */
export function buildBoardFileOf(body: Json, source: BoardBuildSource): BoardBuilt {
  try {
    return { ok: true, ...builtFile(body, source) };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

function builtFile(body: Json, source: BoardBuildSource): { board: Json; notCarried: string[] } {
  const boardId = requireName(body.boardId, 'boardId');
  if (boardId !== source.id) throw new BoardBuildError(`${THE_SAVE} is of ${boardId} but the board read is ${source.id}.`);
  const name = requireName(body.name, 'The name');
  const { catalog } = source;
  // The halves a Save As under another name writes the board with (absent: the halves it has).
  const halves = checkSaveHalves(body.halves, source.tier === 'layouts' && name !== source.id);
  // A PCB board saved under its own id is built whole like a layout board, with its marks laid on (`withPcbMarks`).
  const ownPcb = source.tier === 'pcbs' && name === source.id;
  const raw = source.file;
  // The keys Assign renamed take their new ids first: the request names every key as the session does.
  const expanded = expandKeySpecs(raw);
  const renamed = checkRenamedSwitches(body.renamed, expanded);
  const read = withRenamedSwitches(expanded, renamed);
  // The file's keymap is keyed by key id and is written from the request; one left from the file would name the old ids.
  if (renamed.size > 0 && body.keymap === undefined && raw.keymap !== undefined) {
    throw new BoardBuildError(`${THE_SAVE} renames keys but carries no keymap: the file's keymap would keep the old ids; ${NOTHING_WRITTEN}.`);
  }
  // The keys added laid on the file and the deleted keys marked first (a deleted key keeps its definition, marked
  // `removed`); everything after it is checked against, and written from, that board.
  const added = checkAddedSwitches(body.added, read);
  const removed = checkRemovedSwitches(body.removed, withAddedSwitches(read, added));
  const file = withRemovedMarks(read, removed);
  const board = withRemovedMarks(withAddedSwitches(file, added), removed);
  const assignment = body.assignment;
  if (!isObject(assignment)) throw new BoardBuildError(`${THE_SAVE} needs an assignment block.`);
  // The assignment as the user has it, whole or in part. A board no hand of which holds a key is not assigned: its file carries no block.
  const hands = checkHands(assignment.hands);
  const saved: Json | undefined = Object.keys(hands).length === 0 ? undefined : { hands };
  const placements = checkPlacements(body.placements, board);
  const switchCompatibility = checkSwitchCompatibility(body.switchCompatibility);
  const parts = checkParts(body.parts, board);
  // The flat Hand Pose moves are posed under a hand: they come in the save's hand set, never on their own.
  if (body.handPoseMoves !== undefined) throw new BoardBuildError(`handPoseMoves is posed under a hand: it is in ${THE_SAVES} hand set (handSet.set.handPoseMoves); ${NOTHING_WRITTEN}.`);
  // The board's parts (`boardParts`: one record per part, its flat seat in it), written as the file's `parts`. The flat
  // engine's section (`flat`) is written over the file's block. And the pose defaults (the store's pose knobs), the board's
  // case, the keymap and the textures as shown, the file's `poseDefaults`, `case`, `keymap` and `textures` blocks
  // replaced: a saved board opens as it was saved. The collisions bar's accepted cautions replace the file's
  // `acceptedCautions`, under the ids the session names its keys by.
  const posed = withAcceptedCautionList(withTextures(withKeymap(withCase(withPoseDefaults(
    withBoardParts(withParts(withFlat(board, checkFlat(body.flat)), parts), checkBoardParts(body.boardParts)),
    checkPoseDefaults(body.poseDefaults),
  ), checkCase(body.case)), checkKeymap(body.keymap)), checkTextures(body.textures)), checkAcceptedCautions(body.acceptedCautions));
  // The welled layout, always written: the request's seats, else the first build's (the switches as
  // written); the added keys seated at their flat seats.
  const written = switchesWithPlacements(posed, placements);
  // The flat-only mark as the request has it: set, taken off, or (absent) the file's own.
  if (body.flatOnly !== undefined && typeof body.flatOnly !== 'boolean') throw new BoardBuildError('flatOnly must be true or false.');
  // The user's own pick of the encoder for a PCB board's encoder records (nothing the app holds on its own is sent).
  const encoderPart = checkEncoderPart(body.encoderType, rotaryFamiliesOf(catalog));
  const encoderHalves = checkHalves(body.encoderHalves);
  const flagged: Json = body.flatOnly === undefined ? posed
    : body.flatOnly ? { ...posed, flatOnly: true }
      : Object.fromEntries(Object.entries(posed).filter(([key]) => key !== 'flatOnly'));
  // The picks go into the file's encoder records; a PCB board's save derives a hand-wired board, whose encoder
  // records are its switches, so the pick goes in before the derivation.
  const picked: Json = withEncoderPart(flagged, encoderPart, encoderHalves);
  // A layout board has no PCB: the parts that attach to nothing but one, and the footprint records that seat them, are
  // dropped on every save and named. A PCB board's save derives its copy (`deriveHandWired`), which does the same.
  const dropped = source.tier === 'layouts' && (Array.isArray(picked.parts) || Array.isArray(picked.peripherals))
    ? withoutPcbOnlyParts(picked, counterpartsOf(catalog))
    : { board: picked, notCarried: [] };
  const parted = dropped.board;
  // None into the file of a flat-only board (`flatOnly`, or one body whose saved assignment names two hands).
  const flatOnlyReason = flatOnlyReasonOf({ ...parted, assignment: saved } as unknown as LykillBoard);
  const flatOnly = flatOnlyReason !== null;
  const welledInput = checkWelled(body.welled);
  // The active hand's set (`boardBuild.handSets.ts`).
  const handSet = checkHandSet(body.handSet);
  // A PCB board's file gets a `welled` block only once the user has put something in it (a thumb shape, a move, a place,
  // a seat, a height, a raise, a tilt off the declared one) or it has one: the import's file has none, and the seats
  // copied from its switches would be no decision.
  const welledHeld = !ownPcb || raw.welled !== undefined || welledInput.thumbShape !== undefined || handSetHoldsWelledDecision(handSet);
  const welled = flatOnly || !welledHeld ? undefined : welledWithAdds(welledBlock(welledInput, written), added, written);
  // Every set the file keeps (renamed with its switches) and the request's own written over its id. A file with no
  // welled block holds no set's welled entries: a flat-only board's are named, never dropped unsaid.
  const merged = mergedHandSets(isObject(board.handSets) ? board.handSets : undefined, handSet);
  const setsWritten = welled === undefined ? handSetsWithoutWelled(merged, flatOnlyReason ?? 'the PCB board\'s file has no welled layout') : { sets: merged, notCarried: [] };
  const final = withHandSets(parted, setsWritten.sets);
  // What the request carried and the file does not take is named, never dropped unsaid.
  const notCarried: string[] = [
    ...dropped.notCarried, ...(welled === undefined && flatOnlyReason !== null ? welledNotWritten(welledInput, flatOnlyReason) : []), ...setsWritten.notCarried,
  ];

  let content: Json;
  if (source.tier === 'layouts' && name !== source.id) {
    // Under another name: a COPY of the whole board, as a new layout board (or over the layout board of that name).
    const halved = withHalves(deriveCopy(final, name, placements, welled, saved), halves, `${name} as saved`);
    notCarried.push(...halved.notCarried);
    content = poolKeySpecs(withSwitchCompatibility(halved.board, switchCompatibility));
  } else if (source.tier === 'layouts') {
    content = boardWholeContent(final, saved, placements, welled, switchCompatibility);
  } else if (ownPcb) {
    // A PCB board under its own id: the whole file with the marks on it.
    content = withPcbMarks(boardWholeContent(final, saved, placements, welled, switchCompatibility), body, source.njosn);
  } else {
    // A PCB board under another name: its hand-wired layout board.
    const copy = deriveHandWired(final, name, source.id, placements, welled, counterpartsOf(catalog));
    notCarried.push(...copy.notCarried);
    content = poolKeySpecs(withSwitchCompatibility({ ...copy.board, assignment: saved }, switchCompatibility));
  }
  // Every file built is one the loader reads: its own check, run on the content as it is handed back.
  assertWritable(catalog, content);
  return { board: content, notCarried };
}
