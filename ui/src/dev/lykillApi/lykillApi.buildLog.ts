/**
 * lykillApi.buildLog -- the dev API's read of a sculpted half's build log.
 *
 *   `buildLog [left|right] [text...]`: the lines the shell on screen was built with (the plate's joins and join lean,
 *     the walls, the hardware), as the half's worker wrote them and the half published them (the geometry store's
 *     `sculptedBuildLogLeft` / `Right`). Both halves by default. With `text`, only the lines that hold it, whatever
 *     their case. A read: it changes nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useGeometryStore } from '@/stores/geometryStore';
import type { CommandOutcome } from './lykillApi.types';

/** `buildLog [left|right] [text...]` (see the header). */
export function buildLogNow(args: string[]): CommandOutcome {
  const side = args[0] === 'left' || args[0] === 'right' ? args[0] : null;
  const text = (side ? args.slice(1) : args).join(' ').toLowerCase();
  const g = useGeometryStore.getState();
  const half = (s: 'left' | 'right') => {
    const log = s === 'left' ? g.sculptedBuildLogLeft : g.sculptedBuildLogRight;
    if (!log) return { lines: 0, why: 'no sculpted shell on screen for this half' };
    const shown = text === '' ? log : log.filter((line) => line.toLowerCase().includes(text));
    return { lines: log.length, shown: shown.length, log: shown };
  };
  return side ? { [side]: half(side) } : { left: half('left'), right: half('right') };
}
