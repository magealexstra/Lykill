/**
 * partCatalog -- EVERY PART OPTION, MADE FROM THE APP'S CATALOG. `partCatalog.options.ts` makes the wall part options and
 * the kinds, and `partCatalog.sockets.ts` the key socket variants and the encoder sockets, from catalog entries; this
 * file reads them from the peripheral catalog (`peripheralCatalog.ts`) and holds the result: the wall part kinds in seat
 * order (`CATALOG_PART_KINDS`, which `wallPartKinds.ts` builds its specs from), the MCUs with the lookups that read them
 * (an unknown MCU id throws, naming it), the sockets (`CATALOG_SOCKETS`, which `socketVariants.ts` and
 * `keyModels.rotaryParts.ts` list from), and the parts that take a key's place (`KEY_PARTS`, made by
 * `partCatalog.keyParts.ts`: the switch standards, which `resolveKeyPart`, the switch loader and
 * `switchGeometry.ts` read; `KEY_ROTARY_PARTS`, its rotary twin, which `keyModels.rotaryParts.ts` reads, and `KEY_ROTARY_PART_LIST`, the same in the picker's order), and the categories the picker lists
 * the parts under (`CATALOG_CATEGORIES`, made by `partCatalog.categories.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { SwitchType } from '../types/keyboardTypes.catalogEnums';
import { PERIPHERAL_LIST } from './peripheralCatalog';
import { catalogPartKindsOf, type CatalogPartKind, type McuOption } from './partCatalog.options';
import { socketCatalogOf, type RotarySocketModel, type SocketCatalog } from './partCatalog.sockets';
import { catalogCategoriesOf, type CatalogCategory } from './partCatalog.categories';
import { ALL_ROTARY_FAMILIES, keyPartsOf, keyRotaryPartsOf, type KeyPartOption, type KeyRotaryOption, type KeySwitchOption } from './partCatalog.keyParts';

const CATALOG = catalogPartKindsOf(PERIPHERAL_LIST);

/** Every rotary part the catalog declares (kind `keyRotary`), by family. */
export const KEY_ROTARY_PARTS: Readonly<Record<string, KeyRotaryOption>> = keyRotaryPartsOf(PERIPHERAL_LIST);

/** The rotary parts the catalog declares, in the order the part picker offers them. */
export const KEY_ROTARY_PART_LIST: readonly KeyRotaryOption[] = ALL_ROTARY_FAMILIES.flatMap((family) => (Object.prototype.hasOwnProperty.call(KEY_ROTARY_PARTS, family) ? [KEY_ROTARY_PARTS[family]] : []));

/** Every part the catalog declares that takes a key's place, by id (a switch's id is its standard). */
export const KEY_PARTS: Readonly<Record<string, KeyPartOption>> = keyPartsOf(PERIPHERAL_LIST);

/** The switch part of the standard `standard`. Throws, naming it, where no whole folder declares it (a folder left out
 * is named in the log at start). */
export function keySwitchPartOf(standard: SwitchType): KeySwitchOption {
  const part = KEY_PARTS[standard];
  if (!part) throw new Error(`switch standard ${standard}: no switch folder in the peripheral catalog declares it`);
  return part;
}

/** Every key socket variant and encoder socket the catalog declares. */
export const CATALOG_SOCKETS: SocketCatalog = socketCatalogOf(PERIPHERAL_LIST);

/** The categories of the list that hold a part, each with its cards (`partCatalog.categories.ts`): what the picker lists. */
export const CATALOG_CATEGORIES: readonly CatalogCategory[] = catalogCategoriesOf(PERIPHERAL_LIST);

/** The wall part kinds of the catalog in seat order. */
export const CATALOG_PART_KINDS: readonly CatalogPartKind[] = CATALOG.kinds;

/** Every MCU the catalog declares, in the catalog's order. */
export const MCU_OPTIONS: McuOption[] = CATALOG.mcus;

if (MCU_OPTIONS.length === 0) throw new Error('the peripheral catalog declares no part of kind mcu');

/** The definition of the microcontroller `mcuType` names. Throws, naming it, for an id the catalog does not declare. */
function getMcuDefinition(mcuType?: string | null): McuOption {
  const match = MCU_OPTIONS.find((m) => m.value === mcuType);
  if (!match) throw new Error(`no MCU named ${String(mcuType)} in the peripheral catalog`);
  return match;
}

/** The 3D GLB asset path of the microcontroller `mcuType` names: its own model, '' where it has none. */
export function getMcuGlbPath(mcuType?: string | null): string {
  return getMcuDefinition(mcuType).glbPath;
}

/** The rotary sockets the catalog declares, by id: the folders whose `part` block is of kind `encoderSocket`, each in
 * its part's folder (`assets/peripherals/encoders/<part>/<socket>/`). */
export const ROTARY_SOCKETS: Readonly<Record<string, RotarySocketModel>> = CATALOG_SOCKETS.rotary;
