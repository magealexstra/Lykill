/**
 * The board's parts in the store: the list of part instances (`wallPartKinds.ts` `PartInstance`), their seats over the
 * board files', the selected zone, and the PCB encoder's pick. A selected part is a member of the one selection
 * (`keyboardTypes.selectionSet.ts` `selectedMembers`).
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up through `extends`, as
 * `BoardHalvesState` (`keyboardTypes.boardHalves.ts`) does.
 *
 * `parts`: the board's parts, one instance each, in the list's order (the first MCU is the controller). It comes from
 * the board file when a board opens (`partsOnLoad`, `mountToWall.mcuBayFit.ts`), the picker adds, swaps and removes instances,
 * and a board save writes it whole into the file's `parts`.
 *
 * `partSeatsByBoard`: the project's seats, keyed by board id, then by the ENGINE (`flat` or `welled`: a part stands at
 * one seat on each, the walls being built apart), then by the instance's id, over the file's record of that id for that
 * engine (`mountToWall.seat.ts` `mergedPartSeats`: an entry left out takes the file's, a `null` entry is none).
 * Written by the selection's one writer (a part member's move through its constraint, `partSeatsMoved`: one undo step a
 * step or a drag, with the keys moved with it) and by `setPartSeat`, under the engine the move was made on, saved with
 * the project (the open board's entry, `projectStore.fields`) and into the board file by the header's Save, which then
 * empties the board's entry.
 *
 * `selectedZone`: the selected mark of the PCB's model, by its id and half: the last mark of the one selection
 * (`keyboardTypes.selectionSet.ts` `PcbMemberRef`). Session state: not saved (`projectStore.fields`), not in the undo
 * snapshot; a mark is never held with a key or a part.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartEngine, LykillPartKind, LykillPartRecord, LykillPartSeat } from './lykillBoard';
import type { LykillSide } from './lykillBoard.side';
import type { LykillPartFit } from './lykillBoard.partSeat';

/** A part by its instance's id and its half: a member of the one selection, and what every reader of a part's seat takes. */
export interface SelectedPart {
  id: string;
  side: 'left' | 'right';
}

/** A selected mark of a PCB's model (`pcbZones.view.tsx`): its id (a footprint's njosn id, a hole footprint's for a
 * mounting hole, or a mark the user made) and its half. */
export interface SelectedZone {
  id: string;
  kind: 'footprint' | 'hole';
  side: LykillSide;
  /** Picked by a click on a spot where marks stack: which of them it is, from 1, and how many stand there. */
  stack?: { at: number; of: number };
}

/** One engine's project seats of a board: each instance's overrides over the file's, by the instance's id. */
export type EnginePartSeats = Readonly<Record<string, PartSeatOverrides>>;

/** One board's project seats, per engine (see `partSeatsByBoard`). */
export type BoardPartSeats = { [E in LykillPartEngine]?: EnginePartSeats };

export interface PartSeatState {
  parts: PartInstance[];
  partSeatsByBoard: Record<string, BoardPartSeats>;
  /** The selected mark of a PCB's model, the last mark of the one selection; never held with a key or a part. Session state. */
  selectedZone: SelectedZone | null;
  /** Which rotary part a PCB board's encoder records that share their place carry (`encoderRegistry.ts`); `none`: none. */
  encoderType: string;
  /** The socket a PCB board's encoder records stand in (a `ROTARY_SOCKETS` id): the project's choice, the part's PCB socket by default. */
  encoderSocket: string;
  /** The user chose `encoderType` themself; an encoder the app holds otherwise is never written to a board file. */
  encoderPicked: boolean;
  /** The user's halves for the encoder records (`null`: the board file's reading). */
  encoderPlacement: PartPlacement;
  /** The boards whose first export, missing a part its case cuts for, was let through by the user: the block is not shown again for them. */
  exportBlockBypassedBoards: string[];
  /** A plain click on a part: the selection becomes that part alone (a member of the one set); `null` clears it. */
  selectPart: (part: SelectedPart | null) => void;
  /** Makes a mark the whole selection (clearing the keys and parts), or takes the PCB's marks and items out with `null`. */
  selectZone: (zone: SelectedZone | null) => void;
  /** Adds `part` to the end of the list. One undo step. */
  addPart: (part: PartInstance) => void;
  /** The instance `id` takes `next`'s kind, part, halves, mount, components, socket (absent: the part's own), body
   * (`faceplate`: set in the faceplate; absent: on a wall) and footprint (absent: its own kept) in place, its seat and
   * cut kept; a part moved between a wall and the faceplate leaves the project's seats behind, both engines'. One undo step. */
  replacePart: (id: string, next: Pick<PartInstance, 'kind' | 'type' | 'halves' | 'mount' | 'components' | 'faceplate' | 'socket' | 'footprint'>) => void;
  /** Takes the instance `id` off `half`: `both`, or the half it stands on alone, takes the instance out of the list (its
   * project seats with it) and clears its selection. A part on both halves taken off one half stays on the other as that
   * half's own (the seat it was read at kept as that half's, on each engine); a half the part is not on changes nothing.
   * One undo step. */
  removePart: (id: string, half: 'left' | 'right' | 'both') => void;
  /** Turns the cut of the instance `id`'s openings on or off for the SELECTED half (the edit scope, as the fit is
   * written: Both writes the one flag both halves read and clears the halves' own). One undo step. */
  setPartCut: (id: string, cut: boolean) => void;
  /** Sets the instance `id`'s own numbers over its part's declared ones for the engine shown and the SELECTED half (the
   * edit scope, as a seat is written; Both writes the one record both halves read and clears the halves' own); the other
   * engine's numbers are left as they are; `undefined`: the declared numbers. One undo step, or a step of the open
   * transaction (a drag). */
  setPartFit: (id: string, fit: LykillPartFit | undefined) => void;
  /** Turns the instance `id`'s Cut Through on or off (a PCB's faceplate cut through all on its top face) for the
   * SELECTED half, as `setPartCut` writes. One undo step. */
  setPartCutThrough: (id: string, on: boolean) => void;
  /** Puts the instance `id`'s declared numbers back for the engine shown and the selected half, and its Cut Through off
   * there (Both: every half's). One undo step. */
  resetPartFit: (id: string) => void;
  /**
   * The part `part` (its instance, on its half) moved to `seat` (that half's frame; relative to its wall, or a pose
   * where no wall holds it) on the active board, written under the engine shown (`seatEngineOf`) for `halves`
   * (`seatsAfterMove` with `halves` as the scope: Both writes the one seat both halves read; Left or Right that half's
   * own); a one-body board writes `both`. The other engine's seat is left as it is. One undo step, or a step of the open
   * transaction (a drag).
   */
  setPartSeat: (part: SelectedPart, seat: LykillPartSeat, halves: PartHalves) => void;
  /**
   * The part `part` back to the board file's seat for the engine shown (with none in the file, the engine's default): the
   * project's entry for that engine cleared as the header's edit scope says (Both, or a one-body board: the engine's
   * entry; Left or Right: that half's own). One undo step.
   */
  resetPartSeat: (part: SelectedPart) => void;
}

/** A kind of part a board carries on a wall: a `kind` id some part folder declares. */
export type WallPartKind = LykillPartKind;

/** The halves a part goes to; the schema's seat shape (`LykillPartSeats`: `left`, `both`, `right`). */
export type PartHalves = 'left' | 'both' | 'right';

/** The face of the PCB a part mounts to. */
export type PartMount = 'top' | 'bottom';

/** Which way a part's components point: `up` away from the PCB (or the mount's seat), `down` toward it. */
export type PartComponents = 'up' | 'down';

/** One part of the board as the store holds it: the file's record (`LykillPartRecord`) less its seat, which the project
 * keeps by the id (`partSeatsByBoard`) over the record's. Its `fit` is the record's, per engine and per half. */
export type PartInstance = Omit<LykillPartRecord, 'seat'> & { kind: WallPartKind };

/**
 * A placement as the bay and the encoder records read it, each value `null` until chosen (the board file's reading is
 * the default then): the halves, the face of the PCB, and which way the components point. A part of the list carries
 * all three; the encoder's halves are the project's `encoderPlacement`.
 */
export interface PartPlacement {
  halves: PartHalves | null;
  mount: PartMount | null;
  components: PartComponents | null;
}

export const SEAT_KEYS = ['both', 'left', 'right'] as const;

/** The engines a part is seated for, in the order a file lists them. */
export const SEAT_ENGINES = ['flat', 'welled'] as const satisfies readonly LykillPartEngine[];

/** The entries of a seat block that place the part (the block's `type` names the part and places nothing). */
export type SeatKey = typeof SEAT_KEYS[number];

/** The project's seats of one instance for one engine over the board file's (its entry of the engine's `EnginePartSeats`): an
 * entry left out takes the file's, a `null` entry is none (a Both move clears the halves' own seats, the file's among them). */
export type PartSeatOverrides = { [K in SeatKey]?: LykillPartSeat | null };
