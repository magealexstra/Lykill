/**
 * shellExport.stl.ts -- turns the gate's exportable plates (or, on a sculpted board, whole cases)
 * into binary STL bytes.
 *
 * The STL writer itself is injected rather than imported: the one writer in the app lives in
 * `services/exportService/` (`exportBufferGeometryToBinarySTL`), and that module already imports
 * this family, so importing it back would close an import cycle. The byte format does not change
 * between engines -- only which mesh is handed to it.
 *
 * Whether a case may be written is not decided here: the collisions bar's blocking kinds decide it
 * (`validation/exportRule.ts`), the flat plate's tripwire included
 * (`shellExport.tripwire.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import { getExportablePlateBindings, type DisplayedPlateSide, type ExportBodyAdjust } from './shellExport.gate';

export type BinaryStlWriter = (geometry: THREE.BufferGeometry, headerTitle: string) => Uint8Array;

export interface GatedPlateStlResult {
  /** Keyed as the gate keys a side's body (`standalone_switch_plate` or `sculpted_case`, or
   * `..._left`/`_right`). */
  bytes: Map<string, Uint8Array>;
}

/**
 * Every currently exportable plate mesh written to binary STL bytes. Whether the export may go at all is the
 * collisions bar's (`validation/exportRule.ts`); the service asks it, the tripwire read first
 * (`shellExport.tripwire.ts`), before it calls this.
 */
export function exportGatedPlateStlBytes(
  writeStl: BinaryStlWriter,
  sides: DisplayedPlateSide[] = ['left', 'right'],
  headerPrefix = 'Lykill',
  adjust?: ExportBodyAdjust,
): GatedPlateStlResult {
  const bytes = new Map<string, Uint8Array>();
  for (const { side, key, binding } of getExportablePlateBindings(sides)) {
    // The export's own additions (the MCU mount's body into a sculpted case).
    const geometry = adjust ? adjust(binding.geometry, side, binding.bodyKey ?? 'standalone_switch_plate') : binding.geometry;
    bytes.set(key, writeStl(geometry, `${headerPrefix} ${key}`));
  }
  return { bytes };
}
