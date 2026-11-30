/**
 * exportRule.ts -- the export reads the collisions bar. The bar is the one place the app tells the
 * user a board is wrong, so whether an export may go is one question put to it: does it hold a failure of a blocking kind
 * (`blocksExport`, `types.ts`) on a half being exported. `useViewportValidation` hands the bar's report here each time it
 * changes (`publishBarReport`): every line it lists, the key pairs, the case's failures and every other line, so a line
 * blocks while the bar shows it and stops blocking the moment it leaves. The stop's lines (a held move, a refused drag
 * sample) are not handed: they say why a move came up short and block nothing. The bar learns of a line a render after it
 * is made, so what the export reads itself, or is handed with a bound body, it counts in place of the bar's own lines
 * of that kind (`FreshRead`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';
import { blocksExport, type ClearanceCollisionType, type ClearanceValidationReport } from './types';

type Side = 'left' | 'right';

/** The bar's lines of a blocking kind, by half and kind; null while no bar reports a board (before the board is ready,
 * and once the viewport is gone), which is no report and not an empty one. */
let blockingLines: ReadonlyArray<{ side: Side; kind: ClearanceCollisionType }> | null = null;
const listeners = new Set<() => void>();

/** The bar's report, as the bar lists it: its collisions; null when the bar has no board to report. */
export function publishBarReport(report: Pick<ClearanceValidationReport, 'collisions'> | null): void {
  const next = report === null ? null : report.collisions
    .filter((c) => blocksExport(c.collisionType))
    .map((c) => ({ side: c.side, kind: c.collisionType }));
  const held = blockingLines;
  const same = next === null || held === null
    ? next === held
    : next.length === held.length && next.every((c, i) => c.side === held[i].side && c.kind === held[i].kind);
  if (same) return;
  blockingLines = next;
  listeners.forEach((listener) => listener());
}

/** Whether the bar reports a board: an export reads its count only while it does, since no report is not a clean one. */
export function barReportsBoard(): boolean {
  return blockingLines !== null;
}

/** The refusal an export gives while the bar reports no board (`barReportsBoard`). */
export const BAR_NOT_READY_MESSAGE = 'Nothing was exported: the collisions bar has not read the board yet, so nothing says it is free of failures';

/** A kind of failure on a half that the caller has just read itself, `count` lines of it: the export's own readings
 * (the flat plate's tripwire, the final walls) are complete the moment they are made, while the bar learns of them a
 * render later. */
export interface FreshRead {
  side: Side;
  kind: ClearanceCollisionType;
  count: number;
}

/** What a count of the bar's blocking lines reads: the kinds that count (absent: every blocking kind) and the lines the
 * caller has just read itself (`FreshRead`), which stand in for the bar's own lines of that kind on that half. */
export interface BlockingScope {
  kinds?: ReadonlySet<ClearanceCollisionType>;
  fresh?: readonly FreshRead[];
}

/** How many failures of a blocking kind the bar holds on the halves `sides`; a kind the caller has read fresh counts as
 * the caller read it, never as the bar last held it. */
export function blockingBarFailureCount(sides: ReadonlyArray<Side>, scope: BlockingScope = {}): number {
  const { kinds, fresh = [] } = scope;
  const counts = (kind: ClearanceCollisionType): boolean => kinds === undefined || kinds.has(kind);
  const replaced = (side: Side, kind: ClearanceCollisionType): boolean => fresh.some((f) => f.side === side && f.kind === kind);
  const held = (blockingLines ?? []).filter((c) => sides.includes(c.side) && counts(c.kind) && !replaced(c.side, c.kind)).length;
  return held + fresh.filter((f) => sides.includes(f.side) && counts(f.kind) && blocksExport(f.kind)).reduce((n, f) => n + f.count, 0);
}

/** The kinds that stop the faceplate test fit: the faceplate is the plate with its sockets, so only a key standing in
 * another key (the sockets would merge) is a line about it. Every other blocking kind is about the walls, the
 * baseplate, the hardware or the finished case, none of which the faceplate holds; a fault of the faceplate's own build
 * is its own refusal (`makeSculptedFaceplate`). */
export const FACEPLATE_BLOCKING_KINDS: ReadonlySet<ClearanceCollisionType> = new Set<ClearanceCollisionType>(['rest_intersection']);

/** The same count, following the bar as it changes. `kinds` is the count's identity: pass a set that is stable. */
export function useBlockingBarFailureCount(sides: ReadonlyArray<Side>, kinds?: ReadonlySet<ClearanceCollisionType>): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => blockingBarFailureCount(sides, { kinds }),
    () => blockingBarFailureCount(sides, { kinds }),
  );
}

/** The one line the export's button and refusal give: it names no reason, the bar does. */
export function describeBarBlock(count: number): string {
  return `the collisions bar lists ${count} ${count === 1 ? 'failure' : 'failures'}`;
}
