/**
 * production.finishBeforeExport.ts -- the wait a case export does so it never writes a case short of its hardware.
 *
 * While the user edits, a half builds only what the header's stage pills ask for: the plate alone, the walls, or the
 * hardware (the mounting). An export (the STL bundle) asks for the whole chain once itself
 * (`geometryStore.buildCaseStageOnce('hardware')`, the Hardware pill's click) and waits here until every half in scope
 *   1. shows its hardware, built for the current inputs (`geometryStore.caseShown{Side}`: stage `hardware`, not
 *      building), and
 *   2. is settled at the export gate (`shell/shellExport`): the plate or case mesh bound for the current inputs
 *      (`isPlateExportable`), and a flat half's walls bound for the current inputs and part reports
 *      (`wallsAreCurrent`); a failing plate is bound too, and the export then reads the collisions bar for it
 *      (`validation/exportRule.ts`).
 * Step 2 matters: a sculpted half shows its hardware before its export solid exists, which it makes only while this
 * wait stands, so exporting on step 1 alone would write nothing for it.
 *
 * A case is built from scratch for every export (`geometryStore.caseFromScratch`, set for the length of the wait): a
 * sculpted half's worker drops every stage it holds and builds the case again, a flat half empties its stage cache, so
 * what is written reuses nothing stored.
 *
 * The wait ends in one of: `ok`; a half's build failed (`CaseShown.failed`; the reason is the collisions bar's own line); an edit cancelled
 * it (an edit of the design drops the once-built stage, `geometryStore.dropCaseOnce`, unless Hardware is checked; the build's
 * own writes and the export's flags are no edit, `projectStore.ts`); a half left
 * the viewport; or the time limit.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { afterNextPaint } from '@/components/common/afterNextPaint';
import { isPlateExportable, wallsAreCurrent } from '@/components/viewport/shell/shellExport';
import { caseBuildStage, caseStageReaches, useGeometryStore, type CaseShown } from '@/stores/geometryStore';

type Side = 'left' | 'right';

/** The export cards' line: an export builds the hardware and, on a sculpted board, the case as one solid first (the STL
 * button's tooltip, the card's info popover). */
export const FINISH_ON_EXPORT_NOTE = 'An export builds the walls and the hardware first when they are not on screen, and on '
  + 'a sculpted board makes the case as one solid: the bosses and arms fused, the parts set in their sleeves and the '
  + 'socket models in their holes. That takes a few seconds on a dactyl, and an edit made while it runs stops the export.';

/** How long the whole wait may take before the export is refused: the solid is a few seconds on a dactyl, so this is
 * several times the longest honest run. */
const FINISH_WAIT_LIMIT_MS = 90_000;
/** An already finished flat case only waits for its plate to bind for the current inputs; if it never does, the export
 * is refused, naming the half. */
const CHECKS_ONLY_LIMIT_MS = 15_000;
const POLL_MS = 100;

type FinishOutcome = { ok: true } | { ok: false; reason: string };

export function caseShownOf(state: { caseShownLeft: CaseShown | null; caseShownRight: CaseShown | null }, side: Side): CaseShown | null {
  return side === 'right' ? state.caseShownRight : state.caseShownLeft;
}

/** A half shows its hardware for the current inputs: what an export writes. */
export const caseHalfFinished = (shown: CaseShown): boolean => shown.stage === 'hardware' && !shown.building;

/** What the collisions bar says of a half whose build failed (its `component_withheld`, `walls_failed` and `build_failed`
 * lines): one source. */
function barLinesOf(side: Side): string {
  const lines = useGeometryStore.getState()[side === 'right' ? 'caseFailuresRight' : 'caseFailuresLeft']
    .filter((f) => f.kind === 'component_withheld' || f.kind === 'walls_failed' || f.kind === 'build_failed').map((f) => f.message);
  return lines.length > 0 ? lines.join(' ') : `The ${side} half's case could not be built; the collisions bar lists why.`;
}

function shownOf(side: Side): CaseShown | null {
  return caseShownOf(useGeometryStore.getState(), side);
}

/** A half's export gate has nothing more to wait for: its mesh is bound for the current inputs, and its flat walls
 * (where it has them) for the current inputs and part reports. */
function gateSettled(side: Side): boolean {
  return isPlateExportable(side) && wallsAreCurrent(side);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds the case's hardware for an export of `sides` and resolves when it can be written, or says why it cannot.
 * A board with no half either engine builds resolves at once. `onNote` receives the line the export's spinner shows.
 */
export async function finishCaseBeforeExport(
  sides: ReadonlyArray<Side>,
  onNote: (note: string) => void,
): Promise<FinishOutcome> {
  const halves = sides.filter((side) => shownOf(side) !== null);
  if (halves.length === 0) return { ok: true };
  const sculpted = halves.some((side) => shownOf(side)?.engine === 'sculpted');
  // The case is built from scratch for the export: while the flag stands, a sculpted half makes its export solid in
  // its worker, reusing no stored stage (`sculptedShell.hook.ts`), and a flat half empties its stage cache and keeps no
  // stage by its measure (`useEnclosureGeometries.stageKeys.ts`), so the wait below ends on those.
  useGeometryStore.getState().setCaseFromScratch(true);
  try {
    await afterNextPaint();
    return await waitForFinishedCase(halves, sculpted, onNote);
  } finally {
    useGeometryStore.getState().setCaseFromScratch(false);
  }
}

/** The wait of `finishCaseBeforeExport` on `halves`, each of which shows a case; `sculpted`: one of them is a sculpted
 * half, whose case is built again from scratch. */
async function waitForFinishedCase(
  halves: ReadonlyArray<Side>,
  sculpted: boolean,
  onNote: (note: string) => void,
): Promise<FinishOutcome> {
  // Asked when a half is short of its hardware, and always for a sculpted half (its case is built again): an already
  // finished flat case is just waited on for its checks. The request is a click of Hardware, so a half whose build
  // failed tries it again; the paint lets the halves read it.
  const weRequested = sculpted || halves.some((side) => !caseHalfFinished(shownOf(side)!));
  if (weRequested) {
    useGeometryStore.getState().buildCaseStageOnce('hardware');
    await afterNextPaint();
  }

  const startedAt = performance.now();
  let announced = '';
  const note = (text: string): void => { if (text !== announced) { announced = text; onNote(text); } };

  for (;;) {
    const elapsed = performance.now() - startedAt;

    if (weRequested && !caseStageReaches(caseBuildStage(useGeometryStore.getState()), 'hardware')) {
      return { ok: false, reason: 'The export was stopped: an edit while the case was being built cancelled the build. Nothing was exported; export again when the edit is done.' };
    }

    let allShown = true;
    for (const side of halves) {
      const shown = shownOf(side);
      if (shown === null) {
        return { ok: false, reason: `The export was stopped: the ${side} half left the viewport while its case was being built. Nothing was exported.` };
      }
      if (shown.failed) {
        return { ok: false, reason: `${barLinesOf(side)} Nothing was exported.` };
      }
      if (!caseHalfFinished(shown)) allShown = false;
    }

    if (allShown && halves.every(gateSettled)) {
      // The export reads the gate in the same turn it is entered: let the render that bound it, and the
      // baseplate bound beside it, finish first, then confirm the gate still holds.
      await afterNextPaint();
      if (halves.every((side) => { const shown = shownOf(side); return shown !== null && caseHalfFinished(shown) && gateSettled(side); })) return { ok: true };
      continue;
    }

    const unsettled = halves.filter((side) => !gateSettled(side));
    if (!weRequested && elapsed > CHECKS_ONLY_LIMIT_MS && unsettled.length > 0) {
      const unbound = unsettled.filter((side) => !isPlateExportable(side));
      const staleWalls = unsettled.filter((side) => !wallsAreCurrent(side));
      const within = `within ${Math.round(CHECKS_ONLY_LIMIT_MS / 1000)} s`;
      const lines = [
        ...(unbound.length > 0 ? [`The ${unbound.join(' and ')} half's plate was not bound for the current inputs ${within}, so its checks did not run.`] : []),
        ...(staleWalls.length > 0 ? [`The ${staleWalls.join(' and ')} half's walls were not built for the current inputs and part reports ${within}.`] : []),
      ];
      return { ok: false, reason: `${lines.join(' ')} Nothing was exported.` };
    }
    if (elapsed > FINISH_WAIT_LIMIT_MS) {
      return {
        ok: false,
        reason: allShown
          ? `The case's checks did not complete within ${Math.round(FINISH_WAIT_LIMIT_MS / 1000)} s. Nothing was exported.`
          : `The case was not built within ${Math.round(FINISH_WAIT_LIMIT_MS / 1000)} s. Nothing was exported.`,
      };
    }

    note(allShown
      ? (sculpted ? 'Making the case as one solid before the export...' : 'Checking the case before the export...')
      : 'Building the walls and the hardware before the export...');
    await sleep(POLL_MS);
  }
}
