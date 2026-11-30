/**
 * flatEdits.holeTones.ts -- THE TONE OF A HOLE'S DOT: the collisions bar's own tone for the lines that name the hole.
 *
 * A dot with no line in the bar is clean, one a caution line names is a caution, one a blocking line names is blocking,
 * and a dot named by both is blocking. Which kind of line is which is the bar's own rule (`blocksExport`, whose complement
 * is `isCautionKind`), so a dot and its line always agree.
 *
 * HOW A DOT FINDS ITS LINES. A Cutter hole's line carries the hole's id (`hole_uncut`, `holes/holes.issues.ts`,
 * `CaseFailure.holeId`), so the dot takes the lines of its half that carry its id, whatever their words. A bored part's bore is its part's: the dot takes every line of its half
 * that names the part instance, by the reading a click on the line uses (`partIdsOfLine`, `collisionLinePick.ts`). A craft's
 * hole is named in the words of its panel's line, a board warning (an aurora card), so a line that names it is a caution.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { blocksExport, type KeycapCollisionResult } from '../../validation/types';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

/** What the bar says about a dot. */
export type DotTone = 'clean' | 'caution' | 'blocking';

/** A line of the bar as the tone reads it: its kind, half and words, and the bodies it names (the line pick's reading of
 * a line, `PickableLine`). */
export type ToneLine = Pick<KeycapCollisionResult, 'collisionType' | 'side' | 'message' | 'keyIdA' | 'keyIdB' | 'labelA' | 'labelB' | 'bodyNames' | 'partId' | 'holeId'>;

/** The dot a tone is asked for: a Cutter hole by its id (the key its lines carry), or a bore by its part instance. */
export type DotSubject =
  | { kind: 'hole'; side: HalfSide; holeId: string }
  | { kind: 'bore'; side: HalfSide; partId: string };

/** The ids of the part instances a line names (`partIdsOfLine`). */
export type PartIdsOf = (line: ToneLine) => readonly string[];

/** The tone of `dot` among `lines`. */
export function toneOfDot(dot: DotSubject, lines: readonly ToneLine[], partIdsOf: PartIdsOf): DotTone {
  let tone: DotTone = 'clean';
  for (const line of lines) {
    if (line.side !== dot.side) continue;
    const named = dot.kind === 'hole' ? line.holeId === dot.holeId :partIdsOf(line).includes(dot.partId);
    if (!named) continue;
    if (blocksExport(line.collisionType)) return 'blocking';
    tone = 'caution';
  }
  return tone;
}

/** The tone of a craft's hole named `holeName` on the panel the craft's lines call `panelName`: a line that names it is a
 * board warning, so a caution; none, clean. */
export function toneOfCraftHole(lines: readonly { message: string }[], panelName: string, holeName: string): DotTone {
  const subject = `The panel of ${panelName}: the ${holeName} `;
  return lines.some((line) => line.message.startsWith(subject)) ? 'caution' : 'clean';
}
