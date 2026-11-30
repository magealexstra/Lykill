/**
 * WristRestMesh.label -- the name a wrist rest goes by in every line that says something about it (the bar, the log,
 * the exports' messages). A split board has two halves and its rests are named by them; a one-body board has no
 * half, so its one rest is named plainly and the two of a pair by their side. Every line about a rest takes its
 * name from here and builds none of its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isSingleBodyBoard } from '../flat/flatEdits/flatEdits.store';
import { CASE_COMPONENT_NAME } from '../shell/shellExport/shellExport.componentName';
import { halfName } from '../validation/halfName';

/** The side the rest is named by on the active board, lowercase: the half on a split board, the side of the pair on a
 * one-body board with two rests, `null` for the one rest of a one-body board. */
export function wristRestSideWord(side: 'left' | 'right'): 'left' | 'right' | null {
  if (!isSingleBodyBoard(useBoardStore.getState().activeBoard)) return side;
  return useKeyboardStore.getState().wristRestTwoRests === true ? side : null;
}

/** The sides a list of slots is named by, the one rest's having none. */
export function wristRestSideWords(sides: readonly ('left' | 'right')[]): string[] {
  return sides.flatMap((side) => wristRestSideWord(side) ?? []);
}

/** The rest's name at the head of a line: "Left half: Wrist rest" and "Right half: Wrist rest" on a split board, "Wrist
 * rest" for the one rest of a one-body board, "Left wrist rest" and "Right wrist rest" for its pair. */
export function wristRestLabel(side: 'left' | 'right'): string {
  const word = wristRestSideWord(side);
  if (word === null) return CASE_COMPONENT_NAME.wrist_rest;
  if (!isSingleBodyBoard(useBoardStore.getState().activeBoard)) return `${halfName(word)}: ${CASE_COMPONENT_NAME.wrist_rest}`;
  return `${word === 'right' ? 'Right' : 'Left'} wrist rest`;
}

/** The name of a component that stands once on each half ("Left half: Tenting wedge" on a split board), and plainly
 * ("Tenting wedge") on a one-body board, which has no half to name. */
export function halfComponentLabel(side: 'left' | 'right', component: string): string {
  if (isSingleBodyBoard(useBoardStore.getState().activeBoard)) return component;
  return `${halfName(side)}: ${component}`;
}
