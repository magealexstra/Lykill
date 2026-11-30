/**
 * addRefusal.ts -- why the last key add was refused, for the collisions bar: a new key that stands in no cell of the
 * table, so no group can take it (`keyboardStore.offPcbSwitches.actions.ts`). The add writes nothing; the bar lists
 * each line as an amber `act_refused` line (`useViewportValidation`) while the board it was for is shown. An add of
 * that board that goes through clears it.
 *
 * The plus overlay evaluates the same add while it renders, so a refusal is published after the render (a microtask)
 * and only when its lines differ from the ones standing or about to stand: an evaluation repeated every render
 * publishes once.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { createRefusalStore, type Refusal } from './refusalStore';

const store = createRefusalStore();
let standingKey = '';

/** The lines an add was refused with; `null`, or a refusal with no lines, clears them. Repeating the same refusal
 * publishes nothing. */
export function publishAddRefusal(next: Refusal | null): void {
  const key = next && next.lines.length > 0 ? JSON.stringify(next) : '';
  if (key === standingKey) return;
  standingKey = key;
  queueMicrotask(() => store.publish(next));
}

/** The last add's refusal, following it as it changes. */
export const useAddRefusal = store.useRefusal;
