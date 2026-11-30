/**
 * sculptedPlate.joinLean -- the join lean: the web that ties the plate's pieces (the finger matrix, the thumb block,
 * each lone piece) is thin across a steep join as a pair's is (`sculptedPlate.lean.ts`). The sides that lean are read
 * off the plan's web: every side of a body that a cross-piece web hull meets, facing toward the other piece, may lean
 * toward it, its head (its top corners) or its foot (its bottom corners), and only on the stretch of the side its own
 * hulls meet (a side's face is one quad, so the stretch is the corner the hulls meet, or both). Each join first takes
 * ONE L for every side, at the end whose push thickens the side's thinnest hull, the least that brings every
 * cross-piece hull of the join to `SOCKET_WEB_MIN_MM`, measured on the hull itself, top face to bottom face; where that
 * falls short (the join's hulls pull its sides different ways: a head that thickens one hull thins the next), each
 * corner's push, head and foot, is its own and the pushes are searched together (`judgeJoins`; the pushes go in
 * through `leanSockets`'s `joins`, one side push per pushed axis of each corner). A corner two of a join's leaning sides
 * share at one end takes ONE push, along the plan line from it toward the other piece's hull corners it meets, never
 * the two sides' pushes added. A foot whose top stands on the drawn plan's perimeter stops where it would pass the
 * perimeter's top edge it hangs under by more than `FOOT_PAST_TOP_MM`, so the perimeter's top and bottom never meet.
 * The joins lean in turn, each judged with every other join's pushes in, until no push moves. The
 * plan is read once, drawn on the pieces placed with their own pairs and no join lean; the plate is then built on the
 * same triangles (`sculptedPlate.build.ts`). A head's plan room never reads its own join's pushes as they stood, so the
 * rounds settle: it is read on the other joins' tops as they stand, so two heads pushed toward each other stop at
 * touching, and on its own join's bodies in turn, so two heads of one join share the room between them. A side the
 * drawn plan's notch walk keeps as a kept notch's face is
 * left as posed (`posed`); one kept only on the leaned plate has its push dropped by the build, and the join's other
 * sides keep theirs. Where the pushes cannot bring a join to the web minimum, the bar says what holds it: the caps
 * (the join would go further with them lifted) or the geometry (the most its sides reach with every cap lifted).
 *
 * The family: `.types.ts` (the records and the lean's figures), `.judge.ts` (`judgeJoins`, the lean itself),
 * `.report.ts` (the bar's lines and the log), and beside the folder `sculptedPlate.joinLean.step.ts` (the hull's
 * measure and the search's step).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { type JoinPiece } from './sculptedPlate.joinLean.types';

export { joinShortLines, joinLeanLog } from './sculptedPlate.joinLean.report';

export { joinSideKey, judgeJoins } from './sculptedPlate.joinLean.judge';
