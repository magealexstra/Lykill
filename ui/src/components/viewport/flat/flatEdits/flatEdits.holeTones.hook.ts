/**
 * flatEdits.holeTones.hook.ts -- the tone of a hole's dot, read from the collisions bar's report.
 *
 * `useDotTones` reads the geometry store's validation report, the one the bar draws, and gives back the tone of any dot
 * (`toneOfDot`); `useCraftHoleTones` reads the craft's lines for a craft's holes. Nothing is re-run: a line is read once
 * per report and the tones follow the bar as it changes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useGeometryStore } from '@/stores/geometryStore';
import { useCraftStore } from '@/stores/craftStore';
import { partIdsOfLine } from '../../validation/collisionLinePick';
import { toneOfCraftHole, toneOfDot, type DotSubject, type DotTone, type ToneLine } from './flatEdits.holeTones';
import type { EditGizmoColors } from './flatEdits.gizmoColors';

/** The gizmo colour a tone is drawn in: the bar's own sage, aurora or coral. */
export const toneColorOf = (colors: EditGizmoColors, tone: DotTone): string =>
  tone === 'blocking' ? colors.toneBlocking : tone === 'caution' ? colors.toneCaution : colors.toneClean;

/** The tone of any dot among the lines of the bar's report now. */
export function useDotTones(): (dot: DotSubject) => DotTone {
  const report = useGeometryStore((s) => s.validationReport);
  return useMemo(() => {
    const lines: readonly ToneLine[] = report?.collisions ?? [];
    // The parts a line names are read once per line, when a bore first asks.
    const parts = new Map<ToneLine, readonly string[]>();
    const partIdsOf = (line: ToneLine): readonly string[] => {
      const have = parts.get(line);
      if (have) return have;
      const ids = partIdsOfLine(line);
      parts.set(line, ids);
      return ids;
    };
    return (dot) => toneOfDot(dot, lines, partIdsOf);
  }, [report]);
}

/** The tone of a craft's hole `holeName` on `panelName` among the craft's lines now. */
export function useCraftHoleTones(): (panelName: string, holeName: string) => DotTone {
  const failures = useCraftStore((s) => s.failures);
  return useMemo(() => {
    const lines = Object.values(failures).flat();
    return (panelName, holeName) => toneOfCraftHole(lines, panelName, holeName);
  }, [failures]);
}
