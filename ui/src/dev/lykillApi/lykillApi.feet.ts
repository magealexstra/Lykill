/**
 * lykillApi.feet -- the feet commands (`FEET_COMMANDS`): `feet` reads each half's feet; `foot add|select|move|centre`
 * does what the Desk Interaction card's rows, the handles and the gizmo do.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CommandOutcome } from './lykillApi.types';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { oneOf, done } from './lykillApi.args';
import { feetNow } from './lykillApi.reads';
import type { SelectedFoot } from '@/types/keyboardTypes.feet';

/** `foot add|select|move|centre`: the Desk Interaction card's feet, as its rows, the handles and the gizmo do them. */
function footCommand(args: string[]): CommandOutcome {
  const k = useKeyboardStore.getState();
  if (args[0] === 'add') {
    const [x, y] = args.slice(1, 3).map(Number);
    const side = args.length === 4 ? oneOf([args[3]], ['left', 'right'] as const) : null;
    if ((args.length !== 3 && args.length !== 4) || ![x, y].every(Number.isFinite) || (args.length === 4 && !side)) {
      return { error: 'foot add takes x, y (mm) and an optional half, left or right' };
    }
    k.addPlacedFoot(side ? { [side]: { x, y } } : { left: { x, y }, right: { x, y } });
    return done();
  }
  if (args[0] === 'select') {
    const side = args.length >= 3 ? oneOf([args[1]], ['left', 'right'] as const) : null;
    const foot: SelectedFoot | null = side === null ? null
      : args.length === 3 && args[2] === 'mount' ? { side, at: 'mount' }
      : args.length === 4 && args[2] === 'placed' ? { side, at: 'placed', id: args[3] }
      : null;
    if (!foot) return { error: 'foot select takes left|right then placed <id> or mount' };
    k.selectFoot(foot);
    k.openEditMenu();
    return done();
  }
  if (args[0] === 'move') {
    const [x, y] = args.slice(1).map(Number);
    if (args.length !== 3 || ![x, y].every(Number.isFinite)) return { error: 'foot move takes x and y (mm)' };
    if (!k.selectedFoot) return { error: 'foot move: no foot is selected (foot select first)' };
    k.moveFoot(k.selectedFoot, { x, y });
    return done();
  }
  if (args.length === 1 && args[0] === 'centre') {
    k.returnMountLegToCentre();
    return done();
  }
  return { error: 'foot takes add <x> <y> [half], select <half> placed <id>|mount, move <x> <y>, or centre' };
}

export const FEET_COMMANDS: Record<string, (args: string[]) => CommandOutcome> = {
  feet: (args) => (args.length > 0 ? { error: 'feet takes no arguments' } : feetNow()),
  foot: (args) => footCommand(args),
};
