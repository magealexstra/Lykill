/**
 * mountToWall.wallSeat/ -- THE SEAT IS RELATIVE TO ITS WALL: a seat held against a wall (`LykillPartWallSeat`) turned
 * into the pose the rule takes (`resolveWallSeat`), a pose read back against the nearest wall (`readWallSeat`: a free
 * part's release or step), the wall a part's axis points at (`wallFacedBy`: the snap's), a plan shift as it moves a seat
 * along its wall and out of it (`shiftOnWall`: a drag's read of a moved seat), and
 * the LANDING PLACES of a part with no seat (`landingPlacesOf`). All on the region inside the walls as built (the outline
 * `mountToWall.rule.ts` slices, the half's own frame; a welled half's at one height under its plate, so the corner and
 * the place are the same whatever the floor's depth) and its walls' corners (`WallRegion`), so a seat follows its wall
 * when the case changes with the hand size, the strike or a key's move. The two engines read a region's walls two ways:
 * the welled engine's corners from the keys and its places on the ring (`KeyWallRegion`, `wallRegionOf`), the flat
 * engine's corners and places on the outline itself (`OutlineWallRegion`).
 *
 * THE PLACE IS MEASURED FROM THE HALF'S ANCHOR (`regionAnchorOf`, `mountToWall.anchor.ts`): a welled region's anchor
 * (the thumb's, `KeyWallRegion.anchor`), a flat region's own origin. A seat's `alongMm` is how far along its wall's frame
 * x its place stands from the anchor's point read in that frame (`anchorXOn`), positive toward the wall's far end; the
 * corners bound the wall's run, and are never the measure of a place, so a key's move that changes a
 * corner moves no part. A seat read back, snapped or given at a landing is written in this form, the anchor stamped on it
 * (`regionAnchorField`).
 *
 * THE WALL. The half is read as a LEFT half (a right half's outline reflected in x; a one-body board as it is), so the
 * INNER side is +x. Each wall is read in its own frame, the outline turned so the wall faces +y: the back as it is,
 * the inner side a quarter turn counter-clockwise, the outer side a quarter turn clockwise, the front a half turn.
 * The back wall starts at its inner end, THE INNER BACK CORNER; a side wall at its back end; the front wall at its inner
 * end. A corner is looked for in a BAND, the back third of a depth in the wall's frame, which keeps a thumb cluster that
 * stands out past a corner from being taken for it.
 *
 * THE WELLED ENGINE'S WALLS. The outline is a RING (counter-clockwise, measured by its length along it), and the wall is
 * its RUN: the arc of the ring between the wall's two corners, the stretch that faces +y.
 *
 * Its CORNERS are read from the keys, never from the outline's extent (`wallRegionOf`, once where the region is read): a
 * part's own web arm reshapes the outline, never the keys, so no part's move carries a corner. The four walls meet at
 * the ring's four corners, each toward one diagonal of the plan (the inner back toward +x +y). A wall's band is the
 * keys' back third of their depth in its frame. A corner's CORNER KEY is the key socket's corner, in either of its two
 * walls' bands, that stands farthest along its diagonal (the greatest `y + x`, `y - x`, ...); the corner is where the
 * diagonal from it (45 degrees) leaves the region (on a round about that key, where the round is at 45 degrees). One
 * point, read once, for both its walls.
 *
 * Its PLACE IS READ ON THE RING, the same whichever wall names it. `alongMm` is how far from the anchor (see THE PLACE
 * above), along the wall's frame x, the place stands; its RING POINT is where that frame-x line meets the wall's own run (the
 * highest such meeting on the run; the ring elsewhere, a thumb block or a part's arm past the corner, is not this
 * wall). The FACE is a line fitted to the ring sampled by length along it across the part's width about that point
 * (`faceAt`, square to the samples: the same line in every frame), the wall's face and its slant there; on a straight
 * stretch it lies on the wall, on a round it is the round's chord, turning with it. The part's wall-facing END (the end's
 * point: the seat point (`mountToWall.seat.ts`: the middle of the mount's end face) pushed along its yaw by its setback,
 * how far it stands behind the end, the part lying flat) stands on the face's normal through the ring point, `gapMm`
 * off the face, square to it (negative: inside the wall); `turnDeg` is the part's turn off the face's own normal, so a
 * part square to the wall stays square when the wall slants. At a corner both walls read the one ring point and the one
 * stretch of ring about it, so they draw the one place. A seat's place is ON the wall where its frame-x line meets the
 * wall's run. A pose is read back (`readWallSeat`) at the ring point whose face's normal passes through its end's point.
 *
 * THE FLAT ENGINE'S WALLS. The wall is the outline's TOP EDGE in the wall's frame (`topEdgeAt`).
 *
 * Its CORNER: a wall's start is the vertex of the outline, in the back third of its depth in the wall's frame, that
 * stands farthest toward the wall and its starting end together (the greatest `y + x` or `y - x`: on a rounded corner
 * the point where the round is at 45 degrees); its far corner the same toward its other end.
 *
 * Its PLACE, READ AT THE SEAT POINT: `alongMm` is how far from the half's own origin (see THE PLACE above), along the
 * wall's frame x, the part's wall-facing end (the end's point, as above) sits. Over the part's span centred there the top edge is sampled and a
 * line fitted (least squares): the wall's face and its slant. `gapMm` is the end's point to that line, square to it
 * (negative: inside the wall); `turnDeg` the part's turn off the line's own normal. A seat's place is ON the wall where
 * the wall's edge stands under the place itself. THE SPAN MAY RUN PAST THE WALL'S END where the wall turns its corner:
 * a side of the span with a sample off the wall is left out and the face is read over the place and the side that
 * stands on the wall, so a part by a wall's end holds flush there and its sleeve bridges the rest. A pose is read back
 * at its end's point's own frame x.
 *
 * THE WIDTH a wall is read over (`seatSpanOf`): the part's width about its seat point, its farther side taken on both,
 * so a place reads the same on both halves and a seat resolves where it was read back, whichever half's seat it is.
 *
 * WHAT HOLDS. A seat resolves when its wall has corners, its place is ON the wall (as each engine reads it, above), the
 * face is not steeper than `MAX_SLANT_DEG` off the wall's frame there, and the part's middle (the middle of its length
 * on the seat point's line: the seat point itself stands on the end face, in the wall) lands inside the outline. Else
 * the test that refused it with its numbers, for the log and the bar; the rule poses the part at its landing point and
 * the app holds it where it was last drawn (`mountToWall.hook.ts`).
 *
 * A pose is read back against the wall its end's point is nearest (the least gap in size) among the walls on which it
 * resolves back, or against the one wall a caller names (a part turned where it stands keeps its wall); `null` when it
 * resolves on none (the pose stays as it is).
 *
 * THE WALL A PART FACES (`wallFacedBy`, Snap to Surface's): a part standing AT its own wall (its end within the reach
 * a face reads its wall in) faces that wall where it is turned no more than half a right angle off its square (read
 * against it, so a part square on a steep stretch of its wall stays on it). Any other part, one moved off its wall
 * across the case included, faces the wall it stands before: of the walls its axis in plan meets ahead of its seat
 * point, the one the axis faces most squarely, so a part beside a side wall and facing it snaps there, never back onto
 * the wall its seat names; meeting none (a part through its wall), the wall whose frame faces the axis most squarely
 * (read by direction, not by where the axis leaves the region: a part pushed in near a wall's end has its axis leave
 * through the neighbouring wall's round, which is not the wall it faces). Its PLACE on that wall: where the
 * line through the seat point along the axis meets the wall's run (the first meeting ahead of the seat point; for a part
 * through the wall, the nearest behind it), else, where the line misses the run, the seat point's own frame x, the
 * place of the wall nearest the part's line. Either is kept on the wall, the part's edge at a corner at most (half its
 * width from a wall's end).
 *
 * A PLAIN MOVE is rigid (`mountToWall.move.ts`): its moved pose is read back as a seat, on the wall its seat names
 * while that wall holds it, else on another; no move walks a place round a corner or stops it at one.
 *
 * THE LANDING. A part with no seat lands on the wall its folder declares (`landing`, `landingWallOf`), snapped: square to the wall, its face at
 * its distance, on the seat floor. Its places are taken in order along the wall from its start, each where it
 * resolves, its plan footprint (its seat box's) stands inside the region, and it keeps clear of the parts seated before
 * it; the places on a straight stretch of the wall (the wall across the part's width within `STRAIGHT_STRAY_MM` of its
 * face) all come before the places on a corner round. The snap
 * squares it at the first of them where the wall stands across its section (`mountToWall.snap/`).
 *
 * THE FILES: the walls' frames and what both readings share (`.frame`), the welled engine's reading (`.ring`), the flat
 * engine's (`.outline`), and the seat, the read back and the landing on either (`.seat`).
 *
 * Pure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { wallRegionOf } from './mountToWall.wallSeat.ring';

export {
  regionAnchorOf,
  regionAnchorField,
  wallSeatReanchored,
  resolveWallSeat,
  resolveWallSeatOn,
  shiftOnWall,
  wallFacedBy,
  type FacedWall,
  readWallSeat,
  landingPlacesOf,
  landingWallOf,
} from './mountToWall.wallSeat.seat';
