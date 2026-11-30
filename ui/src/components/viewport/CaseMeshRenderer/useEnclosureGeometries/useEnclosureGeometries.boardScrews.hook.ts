/**
 * useEnclosureGeometries.boardScrews.hook -- A FLAT HALF'S SCREWS ON THE BOARD'S FLOOR, from its met read to the answer
 * its side is built on (`useEnclosureGeometries.sideBuilder.read.ts`, `useEnclosureGeometries.halfLift.ts`). Each half
 * solves its own screws on its own outline; the halves share only the floor:
 *   1. THE FIRST PLAN: the met read planned on its own outline (`answerStage`);
 *   2. THE KEEP-OUT CHECK: each half reads the keep-out raise its bosses ask on its met floor (`planKeepOutRaise`) and
 *      publishes it with its need on a meet again (`remeetNeedMm`); the decision reads both halves'
 *      (`useBoardScrewShorts`). Where neither asks any, the first plan is the answer;
 *   3. THE MEET AGAIN: where either asks one, each half is met again at its need or the other's (`remeetLiftMm`), and
 *      planned once more there. A raise its bosses still ask then is a red line in the collisions bar for each such
 *      boss (`remeetShortLines`); the halves are never met a third time.
 * A half that plans no screws (below the Hardware pill, no walls) takes its met read as it is, and publishes a check of
 * nothing, so the other half never waits on it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import { useEffect, useMemo } from 'react';
import { errorText } from '../../validation/caseFailures';
import { planKeepOutRaise, type HalfMeet, type HalfRead, type PlanKeepOutRaise } from './useEnclosureGeometries.sideBuilder';
import {
  BLOCKED_BY_LEFT, BLOCKED_BY_RIGHT, boardScrewsKey, useBoardScrewShorts, type BoardScrewShort,
} from './useEnclosureGeometries.fastenerPublish';
import { remeetLiftMm, remeetLine, remeetNeedMm, remeetShortLines } from './useEnclosureGeometries.halfLift';
import { answerStage, meetAgainStage, type FlatStages } from './useEnclosureGeometries.stageKeys';

/** A stage's value, or why it could not be made. */
export interface Asked<T> {
  value: T | null;
  failure: string | null;
}

/** The answer a half's side is built on and the red lines of the raise its bosses still ask. */
export interface BoardAnswer {
  answered: Asked<HalfRead>;
  shortLines: string[];
}

/** The met read `meet` planned on its own outline under the stage `name`; a plan that throws is its failure. */
function planOf(stages: FlatStages, meet: Asked<HalfMeet>, name: 'answer' | 'answerAgain', side: 'left' | 'right'): Asked<HalfRead> {
  if (!meet.value) return { value: null, failure: meet.failure };
  try {
    return { value: answerStage(stages, meet.value, name).value, failure: null };
  } catch (err) {
    console.debug(`walls plan (${side}) failed:`, err);
    return { value: null, failure: errorText(err) };
  }
}

/**
 * THE SCREWS of one half on the board's floor (see the header): the answer its side is built on, `null` while the
 * other half's check for its key is not in. `read`: its asked read; `met`: its first meet; `needs`: the two halves'
 * needs the first meet was made with; `solving`: it plans screws; `current`: its input is the current one, so it
 * publishes.
 */
export function useHalfBoardScrews(args: {
  side: 'left' | 'right';
  stages: FlatStages;
  read: HalfRead | null;
  met: Asked<HalfMeet>;
  carryKey: string;
  needs: { leftMm: number; rightMm: number };
  encoderDropMm: number;
  solving: boolean;
  current: boolean;
  /** The board mounts the other half (`sideHasBody`); false: nothing of the other half is read or waited for. */
  hasOtherHalf: boolean;
}): BoardAnswer | null {
  const { side, stages, read, met, carryKey, needs, encoderDropMm, solving, current, hasOtherHalf } = args;
  // THE FIRST PLAN.
  const firstKey = boardScrewsKey(carryKey, needs.leftMm, needs.rightMm);
  const first = useMemo(() => planOf(stages, met, 'answer', side), [stages, met, side]);
  const firstRead = first.value;

  // THE KEEP-OUT CHECK of the first plan on this half's met floor, published with its need on a meet again; a half that
  // plans no screws checks nothing.
  const short = useMemo((): PlanKeepOutRaise | null => (firstRead?.plan ? planKeepOutRaise(firstRead.input, firstRead.plan) : null), [firstRead]);
  const ownShort = useMemo((): BoardScrewShort | null => {
    if (!solving) return { shortMm: 0, needMm: (side === 'left' ? needs.leftMm : needs.rightMm) };
    if (first.failure) return { failure: first.failure };
    if (!firstRead || !short) return null;
    return { shortMm: short.raiseMm, needMm: remeetNeedMm(firstRead.raiseMm, short.raiseMm, encoderDropMm) };
  }, [solving, side, needs.leftMm, needs.rightMm, first.failure, firstRead, short, encoderDropMm]);
  const otherShort = useBoardScrewShorts(side, current ? firstKey : null, ownShort, hasOtherHalf);

  // THE MEET AGAIN, where either half's bosses ask more drop.
  const asking = solving && ownShort !== null && !('failure' in ownShort) && otherShort !== null && !('failure' in otherShort)
    && (ownShort.shortMm > 0 || otherShort.shortMm > 0);
  const againOwn = asking && ownShort && !('failure' in ownShort) ? ownShort.needMm : null;
  const againOther = asking && otherShort && !('failure' in otherShort) ? otherShort.needMm : null;
  const againShort = asking && ownShort && !('failure' in ownShort) ? ownShort.shortMm : 0;
  const again = useMemo(
    () => (againOwn !== null && againOther !== null ? { own: againOwn, other: againOther, shortMm: againShort } : null),
    [againOwn, againOther, againShort],
  );
  const metAgain = useMemo((): Asked<HalfMeet> => {
    if (!again || !read) return { value: null, failure: null };
    const dropMm = remeetLiftMm(again.own, again.other, encoderDropMm);
    try {
      const own = Math.abs(dropMm - read.raiseMm) < 1e-9;
      return { value: meetAgainStage(stages, read, own ? null : dropMm, remeetLine(dropMm, again.shortMm)).value, failure: null };
    } catch (err) {
      console.debug(`walls meet again (${side}) failed:`, err);
      return { value: null, failure: errorText(err) };
    }
  }, [again, read, encoderDropMm, stages, side]);
  const second = useMemo(() => (again ? planOf(stages, metAgain, 'answerAgain', side) : null), [again, stages, metAgain, side]);
  const secondRead = second?.value ?? null;
  const shortLines = useMemo(
    () => (secondRead?.plan ? remeetShortLines(planKeepOutRaise(secondRead.input, secondRead.plan)) : []),
    [secondRead],
  );

  // The order's line: what the check found, and whether the halves met again.
  const checkLine = !solving || !short || !otherShort || 'failure' in otherShort ? null
    : `keep-out check of the screws on the met floor: this half ${short.raiseMm.toFixed(2)} mm, the other ${otherShort.shortMm.toFixed(2)} mm`
      + (again ? `: met again at this half's need ${again.own.toFixed(2)} mm, the other's ${again.other.toFixed(2)} mm` : ': the plan stands');
  useEffect(() => {
    if (checkLine) console.info(`buildSideEnclosure (${side}): ${checkLine}`);
  }, [side, checkLine]);

  return useMemo((): BoardAnswer | null => {
    if (!solving) return { answered: first, shortLines: [] };
    if (first.failure !== null || !ownShort || 'failure' in ownShort) return { answered: first, shortLines: [] };
    if (!otherShort) return null;
    if ('failure' in otherShort) return { answered: { value: null, failure: side === 'left' ? BLOCKED_BY_RIGHT : BLOCKED_BY_LEFT }, shortLines: [] };
    if (!again) return { answered: first, shortLines: [] };
    return second && { answered: second, shortLines };
  }, [solving, first, ownShort, otherShort, again, second, shortLines, side]);
}
