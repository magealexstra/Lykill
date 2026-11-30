/**
 * SelectionGizmo.stopLines -- a stop shows its cause. The lines a move is stopped by stand here in the collisions bar's
 * own form; `useViewportValidation` reads them (`useStopLines`) and folds them into the report (`withStopLines`).
 *
 * A HELD MOVE (`move_held`): a key or part move the stop held short (`stopAtContact`, `holdSteps`), a screw slide held
 * against a socket or the PCB (`flatEdits.fastenerGizmo.tsx`), or a part held by its own constraint (a part standing on
 * the baseplate held at a wall, `publishPartHold`: each part's line a source of its own beside the stop's, so neither
 * publish takes the other's line away). The held place is clear, so the line is never a
 * collision: it is listed apart (`held`), counted in nothing, and blocks no export. It says why the move came up short:
 * its bodies light amber for `HELD_LIGHT_MS`, and the line stands in the bar for `HELD_LINE_MS`, then it goes and the
 * bar reads whatever else is true. Each publish stands its lines in place of the last at once, and a held line it
 * brings starts its own times; a clear move publishes none, which takes the old line and its light away.
 *
 * Any other line here (a direct-drag sample refused for its grazing ray, `grazingLineOf`) is a red line of the report
 * as it was, standing until the next publish.
 *
 * The lines are never part of the bar's report the export reads (`publishBarReport`).
 *
 * The times live here alone: two timeouts a source, set only while a held line of it stands, so nothing runs while
 * none does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';
import { isHeldLine, type ClearanceValidationReport, type KeycapCollisionResult } from '../validation/types';

/** How long a held move's bodies light amber, ms. */
const HELD_LIGHT_MS = 5000;
/** How long a held move's line stands in the bar, ms. */
const HELD_LINE_MS = 30000;

/** The stop's lines as they stand, and whether the held lines' bodies are lit. */
export interface StopLines {
  lines: readonly KeycapCollisionResult[];
  lit: boolean;
}

const NONE: readonly KeycapCollisionResult[] = [];
const NOTHING: StopLines = { lines: NONE, lit: false };
let shown: StopLines = NOTHING;
const listeners = new Set<() => void>();

/** One source of lines (the stop's, one held part's) as it stands: its lines, whether its bodies are lit, and its two
 * timeouts, set only while a held line of it stands. */
interface LineSource {
  lines: readonly KeycapCollisionResult[];
  lit: boolean;
  lightTimer: ReturnType<typeof setTimeout> | null;
  lineTimer: ReturnType<typeof setTimeout> | null;
}

const newSource = (): LineSource => ({ lines: NONE, lit: false, lightTimer: null, lineTimer: null });

/** The stop's lines (`publishStopLines`), and each held part's (`publishPartHold`) by its instance id and half. */
const stopSource = newSource();
const partSources = new Map<string, LineSource>();

const sameLines = (a: readonly KeycapCollisionResult[], b: readonly KeycapCollisionResult[]): boolean =>
  a === b || (a.length === b.length && JSON.stringify(a) === JSON.stringify(b));

/** Every source's lines shown, lit while any source is; listeners hear only a change of the lines or the light. */
function show(): void {
  const sources = [stopSource, ...partSources.values()];
  const lines = sources.flatMap((s) => s.lines);
  const lit = sources.some((s) => s.lit);
  if (lit === shown.lit && sameLines(lines, shown.lines)) return;
  shown = lines.length === 0 ? NOTHING : { lines, lit };
  listeners.forEach((listener) => listener());
}

function stopTimers(source: LineSource): void {
  if (source.lightTimer) clearTimeout(source.lightTimer);
  if (source.lineTimer) clearTimeout(source.lineTimer);
  source.lightTimer = null;
  source.lineTimer = null;
}

/** `source` standing `next` in place of its last lines, a held line among them starting its own times (see the
 * header). */
function publishTo(source: LineSource, next: readonly KeycapCollisionResult[]): void {
  stopTimers(source);
  const held = next.some((l) => isHeldLine(l.collisionType));
  if (held) {
    source.lightTimer = setTimeout(() => {
      source.lightTimer = null;
      source.lit = false;
      show();
    }, HELD_LIGHT_MS);
    source.lineTimer = setTimeout(() => {
      source.lineTimer = null;
      source.lines = source.lines.filter((l) => !isHeldLine(l.collisionType));
      source.lit = false;
      show();
    }, HELD_LINE_MS);
  }
  source.lines = next.length === 0 ? NONE : next;
  source.lit = held;
  show();
}

/** The lines a move is stopped by as they stand now; `[]` clears them (see the header). */
export function publishStopLines(next: readonly KeycapCollisionResult[]): void {
  publishTo(stopSource, next);
}

/** The line a part's own hold stands its move at (the wall's hold on a part standing on the baseplate,
 * `mountToWall.wallHold.ts`), a held line on its own times beside the stop's; `null` clears it, the move clear. */
export function publishPartHold(id: string, side: 'left' | 'right', line: KeycapCollisionResult | null): void {
  const key = `${side}:${id}`;
  const source = partSources.get(key);
  if (!line) {
    if (!source) return;
    stopTimers(source);
    partSources.delete(key);
    show();
    return;
  }
  const own = source ?? newSource();
  partSources.set(key, own);
  publishTo(own, [line]);
}

/** A drag's end: the lines tied to the drag go, a held line stays on its times (see the header). */
export function endStopLines(): void {
  const held = stopSource.lines.filter((l) => isHeldLine(l.collisionType));
  if (held.length === 0) publishStopLines([]);
  else {
    stopSource.lines = held;
    show();
  }
}

/** The stop's lines as they stand now (the headless check's `--hold` line). */
export const readStopLines = (): readonly KeycapCollisionResult[] => shown.lines;

/** The stop's lines and their light, following them as they change. */
export function useStopLines(): StopLines {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => shown,
    () => NOTHING,
  );
}

/**
 * The report with the stop's lines (see the header): a held move's lines listed apart (`held`), counted in nothing,
 * their bodies amber while lit (red wins on a body a collision reaches); any other line listed first as a collision,
 * its bodies in `collidingKeyIds`. The report as it is with none.
 */
export function withStopLines(report: ClearanceValidationReport, stop: StopLines): ClearanceValidationReport {
  if (stop.lines.length === 0) return report;
  const held = stop.lines.filter((l) => isHeldLine(l.collisionType));
  const others = stop.lines.filter((l) => !isHeldLine(l.collisionType));
  const collidingKeyIds = new Set(report.collidingKeyIds);
  const deficitKeyIds = new Set(report.deficitKeyIds);
  for (const line of others) {
    for (const id of [line.keyIdA, line.keyIdB]) {
      collidingKeyIds.add(id);
      deficitKeyIds.delete(id);
    }
  }
  if (stop.lit) {
    for (const line of held) {
      for (const id of [line.keyIdA, line.keyIdB]) if (!collidingKeyIds.has(id)) deficitKeyIds.add(id);
    }
  }
  const withHeld = { ...report, held: [...held, ...(report.held ?? [])], collidingKeyIds, deficitKeyIds };
  if (others.length === 0) return withHeld;
  const totalErrors = report.totalErrors + others.length;
  return {
    ...withHeld,
    isValid: false,
    hasCollisions: true,
    totalErrors,
    collisions: [...others, ...report.collisions],
    summary: `${totalErrors} collision(s) and ${report.totalDeficits} clearance deficit(s) detected, ${others.length} of them held by the drag in progress.`,
  };
}
