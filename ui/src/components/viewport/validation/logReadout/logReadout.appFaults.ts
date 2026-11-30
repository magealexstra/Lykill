/**
 * logReadout.appFaults.ts -- the faults that belong to no board, written to the log at error level: a thumb cluster
 * file left out of the cluster list for failing validation, a craft file whose kind cannot be read, and each measured clearance the last written hardware
 * gauge misses. They are ours to fix, not the board's, so they stand in no half's lines of the bar; each is written
 * again on every board load and every change of what it reads (`useViewportValidation`), so the ring's turnover never
 * loses a fault that still stands.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { appendLog } from '@/stores/logStore';
import type { InvalidThumbClusterFile } from '@/data/thumbClusterLoader';
import type { InvalidCraftFile } from '@/data/smidLoader';
import type { GaugeMisses } from '../../hardwareGauge/hardwareGauge.misses';

/** Each cluster file that fails validation, an error entry each. */
export function logInvalidClusterFiles(files: readonly InvalidThumbClusterFile[]): void {
  for (const file of files) {
    appendLog({ level: 'error', source: 'app', message: `Thumb cluster file '${file.id}' is left out of the cluster list: ${file.reason}` });
  }
}

/** Each craft file whose kind the craft index could not read, an error entry each (the Craft tab still lists it and
 * refuses it when opened). */
export function logInvalidCraftFiles(files: readonly InvalidCraftFile[]): void {
  for (const file of files) {
    appendLog({ level: 'error', source: 'app', message: `Craft file assets/smid/${file.id}/lykill-smid.json: ${file.reason}` });
  }
}

/** Each measured clearance the last written gauge misses, an error entry each; none for no gauge. */
export function logGaugeMisses(gauge: GaugeMisses | null): void {
  for (const miss of gauge?.misses ?? []) {
    appendLog({ level: 'error', source: 'app', message: `Hardware gauge ${gauge?.fileName}, written as built: ${miss}` });
  }
}
