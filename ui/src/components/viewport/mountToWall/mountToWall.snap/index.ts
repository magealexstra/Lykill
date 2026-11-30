/**
 * mountToWall.snap/ -- THE SNAP: a part that attaches inside the case held against its wall, square to the wall's own
 * angle at that place, its face at its distance (`WallFace`, declared with the part: a wall mount's end face flush
 * with the wall's outer face; a mount SET INTO its wall, its end face `embedMm` past the wall's inner face where the ray
 * the reading stands on enters it, held short of the outer face at every ray of the face, and after its push and its
 * tilt drawn back along its axis wherever either carried it past that face, `heldInsideOuterFace`, read only by rays
 * that start inside the case, so a wall behind the part is never taken for its own). One rule for every part, read
 * with rays
 * over the walls as built (`WallsMesh`, the half's own frame), so the rule at a build and a drag in the app read the
 * same walls and a drag never rebuilds the case.
 *
 * THE FACE AND THE PIVOT. A part's attachment face is its seated box's low-z face (`attachFaceOf`); its axis (out of
 * the face, toward the wall) is the seated -z as posed, which is the part frame's +Y (`seatTurnOf`). THE PIVOT every
 * move of the part goes about is its seat point as posed (`mountToWall.seat.ts`: its first opening's centre). The face
 * is read AT THE SEAT POINT: its point is where the seat point's line along the axis meets it (at the face's middle height), the
 * point its depth is measured at and the square turns about, and its rays span the face's nearer side on both sides
 * of that point (`seatSpanOf`), so the reading is the same on both halves.
 *
 * THE WALL AT A FACE (`readWallAt`): a grid of rays over the face, from behind it (inside the case) along its axis,
 * passes through the wall's solid to its outer face, the surface every part registers to. THE FACE THE PART STANDS ON
 * is the outer face the ray nearest the face's point leaves by among the faces the part faces (within
 * `FACING_ANGLE_DEG` of its axis as it came to the square: a face across a corner is another wall's, never squared to,
 * and the square's passes do not walk round a corner's facets), else the face nearest square to that axis where it
 * faces none; the reading is that face's own: its normal (out of
 * the case, into the wall: a slant and a lean alike), how far the face's point stands into the wall past it, and the
 * angle between the face's axis and the normal. So a stepped wall is squared to the face under the part, never to a
 * plane over the step or to the facets of a corner's round beside it. The lean is read only where the face is met
 * over its height (rays of two rows leave by faces within `FACE_TOL_DEG` of it); a face met along one row is taken as
 * standing level.
 *
 * THE SURFACE AHEAD (`surfaceAheadOf`): what a ray from a face meets first, met from in front, the one reading both the
 * keyboard's snap (the wall at every ray over the face) and a craft's Snap to Surface (the panel a part's face points
 * at, `craftSnap.ts`) take; and THE SQUARE'S TURN (`squareTurnOf`), the turn both lay a part's axis on the surface by.
 *
 * SQUARE (`squaredSeat`): the part turned about its face's point by the least turn that lays its axis on the normal
 * (its turn about the normal kept; `squareTurnOf`), then moved along the normal until its face stands at its distance; read again and
 * done again, so a curved wall is followed. So by default a part LEANS WITH ITS WALL, flush to its face. A LEVEL part
 * (Zero to Board's hold, `LykillPartWallSeat.level`) keeps its pitch and roll at the board's 0: it is turned about the
 * vertical only, its axis onto the normal's plan direction, and moved level along that direction until its face's
 * TOP edge stands at its distance, so the face touches the wall at its top and stands inside it below.
 *
 * THE SNAPPED SEAT (`snappedWallSeat`, `isSnappedWallSeat`): Snap to Surface's and the Alt drop's, the one snap (a plain
 * drag never snaps). The part is held as the wall seat with its gap the part's distance (`-intoMm`), no turn off the
 * wall, no pitch, no push out and no level hold; its roll is its turn about the wall's normal. That seat is resolved in
 * plan (`mountToWall.wallSeat/`) and squared here, so it stands flush on its wall and stays square there when the case
 * changes round it. The seat is read at the place along its wall and the height where the part stood: the plan's wall
 * (the region's edge) and the outer face the square reads differ by the wall's thickness along the face's normal, so
 * the place and height read are corrected by what the square moves them. It is made only where it resolves and squares
 * on the walls as built, so a snap is never refused on its release. THE WALL IT SNAPS TO is the wall the part FACES
 * where it is drawn (`facedWallOf`: a part at its own wall, past half a right angle off that wall's square; a part moved
 * off its wall, the wall its axis meets ahead of it; `mountToWall.wallSeat/`), never the wall it lands on for being on
 * it; a part facing another wall than its own snaps onto that wall at the place its axis meets it
 * (`snappedFacingSeat`), so a part turned toward a wall is carried along its own axis onto it, square; where its axis
 * meets no place of that wall, at the place of that wall nearest its line, the part's edge at a corner at most; where
 * the seat there does not hold, at the place of that wall nearest it.
 *
 * A SEAT ON ITS WALL (`isOnWallSeat`): a wall seat at the part's distance, snapped or TURNED THERE. Its place (the wall,
 * the place along it, the height) is resolved and squared as a snapped seat's with no tilt, PUSHED OUT LEVEL by its
 * `proudMm` along the square's axis laid level (`pushedLevel`: its face that far past the square, out of the case; a
 * step at the mount's top or across an overhang; negative, that far in from it, a drag in), so the push never changes
 * its height and its wall is read at the height the part stands at however far it is pushed; the part is then turned
 * about its seat point by its tilt, held relative to that square (`onWallPose`: its turn about its up, its pitch about
 * its width, its roll about its axis, the seat's order, `seatTurnOf`). So a part turned on its wall stays on it at its
 * distance whatever the case does round it, and a turn back to 0 is the snapped seat again. A DOF turn of a part on its
 * wall adds to that tilt (`turnedOnWall`). The square, its seat point and its level push direction (`wallSquareOf`) are
 * what a drag reads its moved pose back against (its place, height and push, then its tilt, `tiltOffSquare`). Any other
 * seat is a free part's and stands as it is.
 *
 * THE SEAT ON THE WALLS (`seatOnWalls`), as the rule resolves it once per build: a pose as it is; a free wall seat
 * resolved in plan; a snapped one resolved in plan and squared; none: the part's LANDING POINT, the first of its
 * landing places (`landingPlacesOf`) where, snapped and raised up its wall until the squared part's lowest point stands
 * on the seat floor (a part squared to a wall that leans tips down at its far end, and a part never stands under the
 * floor it is seated over), THE WALL STANDS ACROSS ITS WHOLE BAND (every ray over the band meets it, the live check's
 * own reading, `mountToWall.band.ts`), so both halves land at the one place. The places are tried every
 * `LANDING_PROBE_MM` along the wall, and a probe that holds is searched back from, in order, so a band no wall holds
 * costs a few places, not every half millimetre. A PART IS
 * NEVER REFUSED: a landing that finds no free place poses the part at its first landing place with the places taken
 * and the wall's reach ignored; a wall seat that does not resolve takes no pose and costs no search (one resolve gives
 * the pose or the refusal), and a build poses it at its landing instead (`leaveUnposed` false: the picture is the
 * build's inputs alone, never where an earlier build drew the part; a reader of the landing leaves it unposed); a plan seat is posed as it is, and set in where a wall lies under its band, its sleeve standing at that pose
 * with no stop. The failure the bar names says why a seat did not hold, and the test that refused a wall seat with its
 * numbers goes to the log (`SeatOnWalls.refusal`); the rule builds that part unmounted. Only a part with no face to land
 * by, or walls with no region inside them, has no pose.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export {
  wallsMeshOf,
  wallTrisOf,
  attachCentreOf,
  attachFaceOf,
  surfaceAheadOf,
  squareTurnOf,
  levelledSeat,
} from './mountToWall.snap.surface';

export {
  isOnWallSeat,
  isOnWallRead,
  pushedOut,
  onWallPose,
  tiltOffSquare,
  wallSquareOf,
} from './mountToWall.snap.onWall';

export { snappedWallSeat, facedWallOf, snappedFacingSeat } from './mountToWall.snap.snapped';

export {
  READ_BACK_MM,
  bandTallLine,
  seatedFootprintOf,
  seatOnWalls,
} from './mountToWall.snap.landing';
