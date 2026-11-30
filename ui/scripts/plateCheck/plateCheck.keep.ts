/**
 * plateCheck.keep.ts -- `--keep`: what the app's stage cache keeps when a key moves.
 *
 * The half is built with the app's stage cache (`createSculptedStageCache`) and the screen's build (`screen`), as the
 * live build runs it: a first build, a second on the height the first stored (the app hands each build the last one's
 * record), a third on the same inputs, then the key moved by the nudge card's call (`keyMovedLines`) and built a fourth
 * time. One block: a row per build, each stage kept or built, a built stage with the build's own reason (its `walls
 * built:` and `bosses and baseplate built:` lines), a kept one with how far what it reads moved, the times. Nothing
 * else is checked; the half's verdict is not printed.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { createSculptedStageCache, type SculptedStageCache } from '@/components/viewport/sculpted/sculptedEdits';
import { SCULPTED_ENGINE_VERSION } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import type { SculptedCoarseShell } from '@/components/viewport/sculpted/sculptedShell';
import { useBoardStore } from '@/stores/boardStore';
import type { InitialStateFields } from '@/stores/initialKeyboardState';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import { keyMovedLines, type KeyMove } from './plateCheck.ergonomic';
import type { LykillWelledHalfHeight, LykillWelledHeight } from '@/types/lykillBoard.welledLayout';

/** One build of the half on `state`, the stored height `record` and the shared `cache`. */
export type KeepBuild = (state: InitialStateFields, record: LykillWelledHeight | null, cache: SculptedStageCache) => SculptedCoarseShell;

/** `record` with this half's entry `half` written in, as the project stores a build's height. */
export function heightWith(record: LykillWelledHeight | null, side: 'left' | 'right', half: LykillWelledHalfHeight): LykillWelledHeight {
  const halves = record && record.engine === SCULPTED_ENGINE_VERSION ? record.halves : {};
  return { engine: SCULPTED_ENGINE_VERSION, halves: { ...halves, [side]: half } };
}

/** The build's own word on `stage` (`walls built: ...`, `walls kept: ...`), without its head; null where it said none. */
function saidOf(shell: SculptedCoarseShell, stage: string): string | null {
  const line = shell.log.find((l) => l.startsWith(`${stage} built: `) || l.startsWith(`${stage} kept: `));
  return line ? line.slice(line.indexOf(': ') + 2) : null;
}

/** One stage as a row cell: kept (with how far what it reads moved, where the screen kept it by that), or built (its ms
 * and why). A built stage the build gave no reason for differs from the last run in its inputs (its key or the stage before it). */
function stageCell(name: string, reused: boolean, ms: number, said: string | null, cold: boolean): string {
  if (reused) return `${name} kept${said ? ` (${said})` : ''}`;
  const why = said ?? (cold ? 'nothing kept yet' : "its inputs differ from the last run's");
  return `${name} built ${ms.toFixed(0)} ms: ${why}`;
}

/** One build's row: its stages as the cache served them, then the total. The mounting stage only where the build ran it. */
function rowOf(title: string, shell: SculptedCoarseShell, withMounting: boolean, cold: boolean): string {
  const { reused, plateMs, wallsMs, mountingMs, totalMs } = shell.timings;
  const cells = [
    stageCell('plate', reused.plate, plateMs, null, cold),
    stageCell('walls', reused.walls, wallsMs, saidOf(shell, 'walls'), cold),
    ...(withMounting ? [stageCell('mounting', reused.mounting, mountingMs, saidOf(shell, 'bosses and baseplate'), cold)] : []),
  ];
  return `  ${title.padEnd(15)} ${cells.join(' | ')} | total ${totalMs.toFixed(0)} ms`;
}

/**
 * The block for `--keep`: the half built, built again on the height it stored, built a third time unchanged, then
 * `move` made on the store and the half built a fourth time on the store as it then stands. `halfNodes` are the half's
 * keys (a key of the other half is refused). `withMounting`: the builds run the mounting stage.
 */
export function keepBlock(
  boardId: string, label: string, side: 'left' | 'right', move: KeyMove, halfNodes: readonly KeyNode[], withMounting: boolean,
  state: InitialStateFields, record: LykillWelledHeight | null, build: KeepBuild,
): string[] {
  if (!halfNodes.some((n) => n.keyId === move.id)) throw new Error(`--keep names ${move.id}: not a key of the ${side} half`);
  const cache = createSculptedStageCache();
  let stored = record;
  const built = (on: InitialStateFields): SculptedCoarseShell => {
    const shell = build(on, stored, cache);
    if (shell.height?.record) stored = heightWith(stored, side, shell.height.record);
    return shell;
  };
  const first = built(state);
  const settled = built(state);
  const same = built(state);
  const board = useBoardStore.getState().activeBoard;
  if (!board) throw new Error(`--keep: ${boardId} is not loaded`);
  const [moved] = keyMovedLines(boardId, board, [move]);
  const after = built(useKeyboardStore.getState() as unknown as InitialStateFields);
  return [
    `${label}: keep, the stage cache across a key move`,
    `  ${moved}`,
    rowOf('first build', first, withMounting, true),
    rowOf('stored height', settled, withMounting, false),
    rowOf('same again', same, withMounting, false),
    rowOf('after the move', after, withMounting, false),
  ];
}
