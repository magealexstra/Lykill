/**
 * GeometryHealthBanner.fixes.tsx -- a line's fix (`LineFix`) turned into what the bar's card draws: the buttons it acts
 * with and the info behind the line. The undo takes back the last step, named by the caller (`undoStepName`); the ask
 * answers the Assign act that waits (`assignAskYes`, `assignAskNo`) and lists the renames behind it; the Push clear
 * slides the thumb clusters the card names clear of the finger keys (`pushClear.store.ts`), a card's act, since a
 * mirrored card pushes both halves; the Ease the bar moves the bar the card names one step down its easing fine tune
 * (`GeometryHealthBanner.easeBar.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { MoveRight, SlidersHorizontal, Undo2 } from 'lucide-react';
import type { BarCardAction, BarCardProps } from '@/components/common/BarCard';
import { assignAskNo, assignAskYes } from '@/stores/assignStore.edits';
import type { BarLineCard, KeycapCollisionResult, LineFix } from './types';
import { cardActLines } from './barCards';
import { pushThumbClustersClear } from './pushClear.store';
import { easeBarOnce } from './GeometryHealthBanner.easeBar';

/** The hands a card's Push clear slides: each of its lines' (both halves of a mirrored card), once; none on a card
 * whose lines carry no Push clear. */
export function pushClearHandsOf(card: BarLineCard<KeycapCollisionResult>): ('left' | 'right')[] {
  const hands = cardActLines(card).flatMap((l) => (l.fix?.kind === 'push_clear' ? [l.fix.hand] : []));
  return [...new Set(hands)];
}

/** The Push clear of a card whose lines carry it (`pushClear.ts`): one button for every hand the card names. */
export function pushClearActionsOf(card: BarLineCard<KeycapCollisionResult>): BarCardAction[] {
  const hands = pushClearHandsOf(card);
  if (hands.length === 0) return [];
  return [{ id: 'push-clear', label: 'Push clear', icon: <MoveRight className="w-3.5 h-3.5" />, onClick: () => { pushThumbClustersClear(hands); } }];
}

/** The buttons of `fix`. The Ease the bar is the bar the fix names, nothing else. `undoName` is the step an undo would take back (null with nothing to undo: no button), `undo`
 * takes it back. A line with no fix has none. */
export function fixActionsOf(fix: LineFix | undefined, undoName: string | null, undo: () => void): BarCardAction[] {
  if (fix?.kind === 'undo') {
    return undoName === null ? [] : [{ id: 'undo', label: `Undo ${undoName}`, icon: <Undo2 className="w-3.5 h-3.5" />, onClick: undo }];
  }
  if (fix?.kind === 'ask') {
    return [
      { id: 'go-ahead', label: 'Go ahead', onClick: assignAskYes },
      { id: 'cancel', label: 'Cancel', onClick: assignAskNo },
    ];
  }
  if (fix?.kind === 'ease_bar') {
    const { bar } = fix;
    return [{ id: 'ease-bar', label: 'Ease the bar', icon: <SlidersHorizontal className="w-3.5 h-3.5" />, onClick: () => { easeBarOnce(bar); } }];
  }
  return [];
}

/** The info behind the line of `fix`: the renames an Assign act waiting for a yes makes, none for any other. */
export function fixInfoOf(fix: LineFix | undefined): BarCardProps['info'] {
  if (fix?.kind !== 'ask' || fix.renames.length === 0) return undefined;
  return {
    title: 'Renames',
    content: (
      <ul className="space-y-1 font-mono">
        {fix.renames.map(([from, to]) => <li key={from}>{`${from} -> ${to}`}</li>)}
      </ul>
    ),
  };
}
