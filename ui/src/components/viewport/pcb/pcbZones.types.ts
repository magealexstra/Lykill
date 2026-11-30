/**
 * The marks and the items over a PCB's model, on each half's own model, from the board's njosn (`lykillNjosn.ts`).
 *
 * An ITEM is a pad or a hole of the njosn, the atom no one edits: a pad on its footprint's face, a pad and the drill it
 * stands on (a through-hole pad: one item on both faces), or a drill with no pad (on both faces). A MARK is a named
 * group of items: an import footprint (its pads and holes), a footprint whose content is holes alone with one that may
 * be a mount (a mounting hole: one mark, the hole or the holes it lists, with the footprint's id and reference), or a
 * mark the user made (its members). Pure data; `pcbZones.algorithms.ts` and `pcbZones.items.ts` make it,
 * `pcbZones.view.tsx` draws it and `PcbZoneCard.tsx` reads it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { AddedHole } from '@/types/keyboardTypes.pcbHoles';
import type { LykillMarkUse } from '@/types/lykillBoard';
import type { LykillSide } from '@/types/lykillBoard.side';

/** A footprint's mark (an import footprint or a mark the user made), or a mounting hole's (a footprint of holes). */
type PcbZoneKind = 'footprint' | 'hole';

/** A face of the PCB. */
export type PcbFace = 'front' | 'back';

/** What the project decided of one half's holes over the board file's: the njosn ids set not built, and the holes the
 * file does not list that were set built. */
export interface PcbHoleMarks {
  unbuilt: readonly string[];
  added: readonly AddedHole[];
}

/** The project's names of one half's marks over the board file's, by njosn id; an empty name takes the file's off. */
export type PcbMarkNames = Readonly<Record<string, string>>;

/** One line of a zone's card: a fact the njosn or the board file gives. */
export interface PcbZoneFact {
  label: string;
  value: string;
}

/** A drilled hole of a mark, by its njosn id: its place on the half, whether the board file lists it, whether it is
 * built (null on a slot, which the file cannot hold, and on a part's peg or pin, which is no mount), and its mark
 * ("Built (board-mount)"). */
export interface PcbZoneHole {
  id: string;
  x: number;
  y: number;
  listed: boolean;
  built: boolean | null;
  mark: string | null;
}

/**
 * A mark in its half's frame (the board file's own: Z up, mm, the body's origin; the half the njosn does not draw is
 * its mirror). Marked: a record of the half in the board file stands on it (a switch, the controller or a peripheral
 * record on a footprint, a used hole of a mounting hole) or a part of the project's list does (on a footprint). Clean:
 * ASSIGNED, marked or given a use; every other mark is dirty whatever its name, drawn in Markup alone.
 */
export interface PcbZone {
  /** The njosn id of the footprint (a mounting hole's too), or the id of a mark the user made. */
  id: string;
  /** What the zone is called to the user: a footprint a peripheral record stands on, by the record's kind and the
   * footprint's reference ("TRRS J2", "USB-C J1"); otherwise its id. */
  name: string;
  kind: PcbZoneKind;
  side: LykillSide;
  /** The face of the PCB the njosn puts it on (a mark the user made: its first member's footprint's). */
  face: PcbFace;
  /** The faces it is drawn and picked on: a footprint's face; both for a mounting hole, drilled through. */
  faces: readonly PcbFace[];
  /** The ids of its items (`PcbItem.id`, or an id the item stands for): a footprint's pads and holes, a mounting hole's
   * holes, a made mark's members. */
  members: readonly string[];
  /** The middle of the zone's rectangle (a footprint's rectangle, whose middle is its box's; a hole's disc or slot; the
   * box of a made mark's or a mounting hole's members). */
  x: number;
  y: number;
  /** The rectangle's size along its own X and Y: the width and height before its turn of the body that stands over a
   * footprint (`pcbZones.body.ts`), else of the footprint's own box; a hole's slot length and width, or its diameter;
   * the box of a hull. */
  width: number;
  height: number;
  /** The rectangle's turn about up, degrees: a slot's long axis; a footprint's own turn. */
  turnDeg: number;
  /** A mounting hole of one round hole is a disc; every other mark is a rectangle or a hull. */
  round: boolean;
  /** A footprint's place (its origin) and its turn, degrees, which the bar line draws; null on a mounting hole. */
  place: { x: number; y: number; turnDeg: number } | null;
  /** The zone's mark: what stands on a footprint (the parts of the project's list placed on it, else the file's record:
   * the switch, the MCU's name, a part's catalog name, or a peripheral's kind and reference), a mounting hole's holes'
   * uses and built states; null when nothing does. */
  mark: string | null;
  /** The name the user gave the mark (the board file's, or the project's over it); null when it has none. */
  markName: string | null;
  /** What the mark is assigned as where no part is (`LykillMarkUse`): its record's use, else the mount use its holes
   * hold, where every one of them that can be built is built and the list gives them one use (an added hole is a
   * board mount); null with neither. */
  use: LykillMarkUse | null;
  /** Assigned (marked, or given a use): a known mark of the board, drawn with the PCB; a dirty one is drawn in Markup. */
  clean: boolean;
  /** A mark the board file lists a hole of: built unless the project set it not built. A hole it does not list is
   * built only once the project added it. */
  listed: boolean;
  /** Whether the mark's holes are built (every one of them that can be); null where none can be. */
  built: boolean | null;
  /** The drilled holes among its members: a footprint's holes, a mounting hole's, the holes a made mark is made of. */
  holes: readonly PcbZoneHole[];
  /** A mark the user made (`LykillUserMarkRecord`): its members, those the njosn does not hold, whether their pattern is
   * the same turned half a turn (the card's Flip) and whether it is flipped; null on every other zone. */
  made: { members: readonly string[]; missing: readonly string[]; symmetric: boolean; flip: boolean } | null;
  /** The outline a mark the user made, or a mounting hole of several holes, is drawn as, about the zone's middle (x, y),
   * unturned; null on every other zone. */
  hull: readonly [number, number][] | null;
  facts: PcbZoneFact[];
}

/** What an item is, told apart by shape and colour: a pad with no drill, a pad with its drill, a drill with no pad. */
export type PcbItemKind = 'pad' | 'through' | 'hole';

/** An item of a half (see the header), at its place on the half. */
export interface PcbItem {
  /** Its id: its first pad's (`<footprint>.p<n>`), else its drill's (`<footprint>.h<n>`). */
  id: string;
  kind: PcbItemKind;
  footprint: string;
  /** The faces it is on: a pad its footprint's; a drilled item both. */
  faces: readonly PcbFace[];
  x: number;
  y: number;
  /** The radius it is drawn at: a pad's no size (`PAD_RADIUS_MM`), a through pad's ring outside its drill, a drill's own
   * (a slot's half length). */
  radiusMm: number;
  /** Every njosn id it stands for, its own first: its pads' and its drill's. */
  ids: readonly string[];
  /** "TRRS1 pad 3 (GND)", "Hole RST_SW1.h2". */
  label: string;
}
