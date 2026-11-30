/**
 * Official Peripheral Hardware Catalog.
 *
 * Indexes the on-disk peripheral assets (switches, sockets, keycaps, microcontrollers, encoders, displays,
 * joysticks, and connectors) from `virtual:peripheral-catalog`, which `vite.peripheralCatalog/` builds from the
 * part folders under assets/peripherals/ (typed in `peripheralCatalog.virtual.d.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { peripheralCatalog } from 'virtual:peripheral-catalog';
import type { PartDeclaration } from './peripheralCatalog.part';

export interface PeripheralCatalogEntry {
  id: string;
  name: string;
  category: string;
  family: string;
  variant: string;
  relPath: string;
  glbPath: string;
  /** The picker's pre-rendered thumbnail (`npm run parts:thumbs`, the part folder's `thumb.png`); '' when the entry has none. */
  thumbPath: string;
  glbPaths?: string[];
  /** The folder's `dimensions.json` less its `part` block. */
  dimensions?: Record<string, unknown>;
  /** The folder's `part` block (`peripheralCatalog.part.ts`), checked whole at build; absent where the folder declares
   * none, which makes it an entry and nothing more, and where it is not whole (`partLeftOut`). */
  part?: PartDeclaration;
  /** Why the folder's `part` block is left out, naming the folder and the field: the folder is an entry with no part,
   * listed and seated nowhere. Absent where the block is whole or there is none. */
  partLeftOut?: string;
  /** One line for each `thumb` of the folder's `part` block that names a file the folder does not hold: the part is kept,
   * listed with no picture. Absent where none is missing. */
  partThumbsMissing?: string[];
  /** One line for each figure the folder's part leaves undeclared that its box or its cut reads (`box.clearanceMm`, the cut's
   * rounding): the part is kept and drawn, the figure named missing where it is read. Absent where none is missing. */
  partFiguresMissing?: string[];
  author?: string;
  license?: string;
}

/**
 * Authoritative in-memory dictionary of all the synchronized peripherals.
 * Keyed by relative storehouse path (e.g. 'switches/mx/cherry_mx_standard').
 */
export const PERIPHERAL_CATALOG: Record<string, PeripheralCatalogEntry> = peripheralCatalog;

/**
 * Ordered list of all the peripheral entries.
 */
export const PERIPHERAL_LIST: PeripheralCatalogEntry[] = Object.values(PERIPHERAL_CATALOG);

/** One line per folder whose `part` block is left out (`partLeftOut`), per thumbnail missing (`partThumbsMissing`) and per
 * figure a part leaves undeclared (`partFiguresMissing`), for the app's log at start. */
export const catalogWarningLines = (): string[] =>
  PERIPHERAL_LIST.flatMap((entry) => [
    ...(entry.partLeftOut ? [`peripheral catalog: part left out: ${entry.partLeftOut}`] : []),
    ...(entry.partThumbsMissing ?? []).map((line) => `peripheral catalog: thumbnail missing: ${line}`),
    ...(entry.partFiguresMissing ?? []).map((line) => `peripheral catalog: figure missing: ${line}`),
  ]);
