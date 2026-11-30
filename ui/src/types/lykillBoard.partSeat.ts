/**
 * The schema's part seats (`lykillBoard.ts` re-exports them): a part's seat relative to its wall, the form a file
 * holds, and the pose the engine works in.
 *
 * THE ANCHOR: every seat a Save writes is measured from THE HALF'S ANCHOR, one frame a half (`halfAnchorOf`,
 * `boardWellPose.anchor.ts`: on a welled board the thumb's, the posed pointer home with the hand's thumb home, as
 * drawn; on a flat board the half's own frame), never from a key. Every wall seat and every faceplate seat carries
 * `anchor`: the anchor it was measured from, as it stood (`LykillStampPose`, the half's frame as drawn: its place and
 * its turn); the loader refuses one without it. At load the anchor is computed again at the hand the seat's set was
 * recorded under (`LykillHandSet.stamp`; a flat seat's anchor, the half's own frame, is hand-free); where it is not the
 * stamp, the computation changed, and the seat is solved again so the part holds its place
 * (`boardSave.partSeatHold.ts`). A hand with no seat of its own borrows one down the chain (`resolveHandSet`): the part
 * rides the anchor.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillStampPose } from './lykillBoard.stamp';

/**
 * The seat of a part on a wall RELATIVE TO ITS WALL. The case round the seat changes with the
 * hand size and the strike; the wall is found again at each build (`mountToWall.wallSeat/`), so the mount stays on it.
 *
 * - `wall`: which wall of the half the mount's wall-facing end (the MCU's port end, the TRRS's jack face) is read
 *   against: `back` (the wall farthest from the typist, the top of the plan), `innerSide` (toward the other half on a
 *   split; +x on a one-body board), `outerSide`, `front`.
 * - `alongMm`: how far ALONG that wall the middle of the mount's port end sits, mm, FROM THE HALF'S ANCHOR (see the
 *   head): from the anchor's point read on the wall's own axis (the half's x for the back and front walls, its y for
 *   the side walls), positive toward the wall's far end (the back wall's outer end, a side wall's front end, the front
 *   wall's outer end), negative toward its start. The wall's two ends (its corners) bound the place; they are no
 *   measure of it.
 * - `gapMm`: the GAP from the wall's inner face to the middle of the mount's port end, mm, square to the wall.
 *   Negative: the port end stands that far inside the wall (the stance's sink is -1).
 * - `turnDeg`: the mount's TURN about the up axis relative to the wall, degrees: 0 is square to the wall, the port end
 *   facing it, and stays square when the wall slants. Counter-clockwise seen from above, in the left half's sense.
 * - `heightMm`: the mount's bottom over the half's floor datum (the baseplate's top), mm; any value: the user places
 *   the part and decides.
 * - `pitchDeg`, `rollDeg` (0 when absent): the tilt, as in `LykillPartPlanSeat`.
 * - `level` (absent: the part leans with its wall): Zero to Board's hold. The part's pitch and roll stay at the board's
 *   0 through every later translate, re-seat and draft change, its end face touching the wall's face at its top. A
 *   turn the user gives it (a pitch or roll by the gizmo) and Snap to Surface clear it.
 * - `proudMm` (absent: flush): a seat on its wall pushed out LEVEL, along the wall's normal at its place laid level (its
 *   height unchanged), its end face standing this far past where it stands square on the wall, mm; negative, set in
 *   that far short of it (a drag in, or a part dragged off its wall into the case). Snap to Surface clears it.
 * - `anchor`: the anchor `alongMm` was measured from (see the head).
 *
 * The port end is read with the mount lying flat (before pitch and roll).
 */
export interface LykillPartWallSeat {
  wall: 'back' | 'innerSide' | 'outerSide' | 'front';
  alongMm: number;
  gapMm: number;
  turnDeg: number;
  heightMm: number;
  pitchDeg?: number;
  rollDeg?: number;
  level?: true;
  proudMm?: number;
  anchor: LykillStampPose;
}

/**
 * A part's seat as a POSE (flat plane, mm): the pose the gizmo's drag and the engine work in, every seat at a build,
 * and the form a file holds for a part set in the faceplate (`LykillPartRecord.faceplate`). `x`, `y`: the middle of
 * the mount's back plate in plan; `z`: the mount's bottom over the half's floor datum, the baseplate's top (any value);
 * `yawDeg`: its turn about the up axis, 0 with the port end toward the back wall (+y). `pitchDeg` (0 when absent): the
 * tilt about the half's x axis after the yaw, positive lifting the port end; `rollDeg` (0 when absent): the turn about
 * the mount's own length, positive lowering its +x side. The turn is yaw, then pitch, then roll (`mountToWall.seat.ts`).
 * A part on a wall held as a pose (a drag running, or no wall holds it) is in the half's own frame.
 *
 * A PART SET IN THE FACEPLATE RIDES THE HALF'S ANCHOR (see the head): the six numbers are its band frame in THE
 * ANCHOR'S FRAME (a welled half's anchor as drawn; a flat half's own frame at the faceplate's datum), the offset `x`,
 * `y`, `z` and the turn yaw about the frame's z, then pitch about x, then roll about y (`mountToWall.faceplate.ts`), so
 * the part follows the anchor through every pose and a key's move or delete never moves it. A PART STANDING UNDER THE
 * BOARD (a battery holder, `standsOnSurface`) is a floor part: `x`, `y` its offset in plan from the anchor's point, the
 * turn in the half's own axes, its height read from the floor it stands on at each build. A `both` entry is the left
 * half's, mirrored on the right (x, yaw and roll negated) onto the right half's anchor.
 *
 * `anchor`: the anchor the seat was measured from (see the head): every faceplate seat carries it; a wall part held as a
 * pose, in the half's own frame, has none.
 */
export interface LykillPartPlanSeat {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  pitchDeg?: number;
  rollDeg?: number;
  anchor?: LykillStampPose;
}

/** One seat of a part, in the project and in a file: relative to its wall, or a pose (a part in the faceplate, a drag
 * running, or no wall holds it). */
export type LykillPartSeat = LykillPartWallSeat | LykillPartPlanSeat;

/**
 * A part's seat in a board file for ONE engine, each entry a wall seat or a plan seat. `both`: one seat, in the left half's
 * frame on a split, mirrored to the two halves (turn and roll negated, the wall and the place along it the same; a plan
 * seat's x, yaw and roll negated); a half's own entry, in that half's own frame, wins over `both` for that half. A
 * one-body board (unibody, macro, box) reads `both` only.
 */
export interface LykillPartSeats {
  both?: LykillPartSeat;
  left?: LykillPartSeat;
  right?: LykillPartSeat;
}

/**
 * The case engine a part's seat and fit are written for: the flat board and the welled board are built apart, their walls
 * stand elsewhere, so a part stands at one seat on each.
 */
export type LykillPartEngine = 'flat' | 'welled';

/**
 * A part's seat in a board file's part record (`LykillPartRecord.seat`): `flat`, where the flat board stands it
 * (`LykillPartSeats`), the board's, hand-free. Its WELLED seat is posed under a hand and is in that hand's set
 * (`LykillHandSet.partSeats`, by part id), never here. An engine with no seat lands the part itself, as it lands a newly
 * added part; it never reads the other engine's seat.
 */
export interface LykillPartSeatsByEngine {
  flat?: LykillPartSeats;
}

/**
 * A part's own fit figures per half, as its seat is (`LykillPartSeats`): `both`, the figures of both halves; a half's own
 * entry wins over `both` for that half, whole (an empty entry: that half's declared figures). A one-body board reads `both`
 * only.
 */
export interface LykillPartFits {
  both?: LykillPartFit;
  left?: LykillPartFit;
  right?: LykillPartFit;
}

/** A part's fit figures, one set per engine (`LykillPartFits` each), as its seat is (`LykillPartSeatsByEngine`). */
export interface LykillPartFitsByEngine {
  flat?: LykillPartFits;
  welled?: LykillPartFits;
}

/**
 * A part's on or off flag per half, as its fit is (`LykillPartFits`): `both`, the flag of both halves; a half's own entry
 * wins over `both` for that half; an entry left out reads off. A one-body board reads `both` only. A record holds one
 * `boolean` where its two halves read the same: it reads as `both`. The flags are the part's, not an engine's.
 */
export interface LykillPartFlags {
  both?: boolean;
  left?: boolean;
  right?: boolean;
}

// ---------------------------------------------------------------------------
// The board's parts
// ---------------------------------------------------------------------------

/** A part's box clearance per face of its outline, mm: its two sides, the end toward the wall or the port (`face`), the
 * inboard end (`back`), under its board and over its tallest component. */
export interface LykillBoxClearance {
  sides: number;
  face: number;
  back: number;
  below: number;
  over: number;
}

/** The room a part on a wall keeps, mm: between its landing point and the parts seated before it (`landing`), over its
 * body where its sleeve is cut round the keys (`keepOutOver`), and short of the case's outer face for its arms' blocks
 * (`blockOuterMargin`). */
export interface LykillWallFit {
  landing: number;
  keepOutOver: number;
  blockOuterMargin: number;
}

/**
 * An instance's own numbers over the ones its part declares, only the fields the user moved: `box`, its box's clearance
 * per face; `wall`, the room a part on a wall keeps (`LykillWallFit`); `insertLengthMm`, on a part standing on the
 * baseplate, the insert length its base is cut for, mm (absent: its folder's).
 */
export interface LykillPartFit {
  box?: Partial<LykillBoxClearance>;
  wall?: Partial<LykillWallFit>;
  insertLengthMm?: number;
}
