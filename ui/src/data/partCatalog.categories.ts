/**
 * partCatalog.categories -- THE CATEGORIES THE PICKER LISTS PARTS UNDER: the one list (name, order, image) and the
 * listing of the catalog's parts under it. A part folder's `part` block names its categories by id (`categories`,
 * `peripheralCatalog.part.ts`); a part may sit under several. The PCB add-ons category is derived, never named: it holds
 * every part that attaches to nothing but a PCB (`attach: none`) bar a microcontroller, so it follows the record. A key or
 * encoder socket is never listed.
 *
 * A CARD is one part of a category: a folder's part that stands alone, or a SIZE SET, the folder's variants (the lemon's
 * wired and wireless, the KF128's pin counts) as one card whose `sizes` lists them in the order the folder declares.
 * A category's image is the thumbnail of one of its own parts (`imagePart`, a part id); that part's card leads the
 * category, the rest follow by name. The lead is read per mode (`CategoryMode`): a category names the part that leads it
 * (`imagePart`) and, where another part leads it on a PCB, that part too (`pcbImagePart`); in a mode that does not take
 * the named part (a PCB-only part, `attach: none`, is not a hand-wired part) the category's first card that mode takes
 * leads it instead. A category with no part is not listed.
 *
 * THE HUD'S PART CHIPS read the list too: each category names the chip that hides its parts' bodies (`layer`: Parts,
 * HAT or SBC), so a part is hidden by the chip of its category in a keyboard and a craft alike (`partLayerOf`).
 *
 * A pure function of the catalog entries (the Vite side checks the catalog with it), so it imports no `@/` value.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { PeripheralCatalogEntry } from './peripheralCatalog';
import { resolvedPartsOf, type ResolvedPart } from './peripheralCatalog.part';

/** The HUD's chips that hide part bodies: the parts set in a plate or a wall (buttons, encoders, joysticks), the PCB
 * add-ons (microcontrollers, TRRS, USB-C) and the single-board computers. */
export type PartLayer = 'parts' | 'hat' | 'sbc';

/** The two modes a category is read in: a hand-wired board, and a PCB board in PCB mode. */
export type CategoryMode = 'handWired' | 'pcb';

/** One category of the list. */
interface PartCategory {
  id: string;
  /** What the chip and the All card call it. */
  name: string;
  /** The id of the part (or size) whose thumbnail is the category's image, and whose card leads it, in a mode that takes
   * it (on a PCB, unless `pcbImagePart` names another); null only for a category with no part yet. */
  imagePart: string | null;
  /** The id of the part that leads the category on a PCB board in PCB mode; absent, `imagePart` leads it there too. */
  pcbImagePart?: string;
  /** Derived from the records (`categoriesOfPart`): no record names it. */
  derived?: true;
  /** The HUD chip that hides its parts' bodies; none for the key switches, which are keys and the Switches chip's. */
  layer?: PartLayer;
}

/** The derived category of the parts that attach to nothing but a PCB. */
const PCB_ADDONS_CATEGORY = 'pcbAddons';

/** THE LIST, in the order the picker shows the categories. */
const PART_CATEGORIES: readonly PartCategory[] = [
  { id: 'keySwitches', name: 'Key switches', imagePart: 'MX' },
  { id: 'microcontrollers', name: 'Microcontrollers', imagePart: 'pro_micro', layer: 'hat' },
  { id: 'sbc', name: 'SBC', imagePart: 'raspberry_pi_4_model_b', layer: 'sbc' },
  { id: 'usbC', name: 'USB-C', imagePart: 'usb_c_12pin_breakout', pcbImagePart: 'usb_c_16pin_smd', layer: 'hat' },
  { id: 'trrs', name: 'TRRS', imagePart: 'trrs_breakout_sparkfun', pcbImagePart: 'trrs_jack_xkb_pj320a', layer: 'hat' },
  { id: 'rj45', name: 'RJ45', imagePart: 'rj45_keystone_cat6', layer: 'hat' },
  { id: 'breakout', name: 'Breakout', imagePart: 'trrs_breakout_sparkfun', layer: 'hat' },
  { id: 'power', name: 'Power', imagePart: 'c14_power_inlet_plain', layer: 'parts' },
  { id: 'switchesAndButtons', name: 'Switches and buttons', imagePart: 'rocker', layer: 'parts' },
  { id: 'rotary', name: 'Rotary', imagePart: 'ec11_rotary', layer: 'parts' },
  { id: 'fasteners', name: 'Fasteners', imagePart: 'heat_insert_m3', layer: 'parts' },
  { id: 'joysticks', name: 'Joysticks', imagePart: 'hw-504', layer: 'parts' },
  { id: PCB_ADDONS_CATEGORY, name: 'PCB add-ons', imagePart: 'usb_c_16pin_smd', derived: true, layer: 'hat' },
  { id: 'displays', name: 'Displays', imagePart: null, layer: 'parts' },
  { id: 'addOns', name: 'Add-ons', imagePart: 'fan_socket_40x40', layer: 'parts' },
];

/** The HUD chip that hides the body of a part of `kind` listed under `categories` (`categoriesOfPart`): its first
 * category's; a part listed under none, a microcontroller's by its kind, else the Parts chip's. */
export function partLayerOf(part: { kind: string; categories?: readonly string[] }): PartLayer {
  for (const id of part.categories ?? []) {
    const layer = PART_CATEGORIES.find((c) => c.id === id)?.layer;
    if (layer !== undefined) return layer;
  }
  return part.kind === 'mcu' ? 'hat' : 'parts';
}

/** The ids of the categories a record may name: every one of the list but the derived. */
export const NAMEABLE_CATEGORIES: readonly string[] = PART_CATEGORIES.filter((c) => !c.derived).map((c) => c.id);

/** The ids of the categories `part` is listed under, in the list's order: the ones its record names, and the PCB add-ons
 * where it attaches to nothing but a PCB (a microcontroller never does). Empty for a socket. */
export function categoriesOfPart(part: Pick<ResolvedPart, 'attach' | 'categories' | 'socket' | 'kind'>): readonly string[] {
  if (part.socket) return [];
  const named = new Set(part.categories ?? []);
  if (part.attach === 'none' && part.kind !== 'mcu') named.add(PCB_ADDONS_CATEGORY);
  return PART_CATEGORIES.filter((c) => named.has(c.id)).map((c) => c.id);
}

/** One size of a size set. */
interface CategorySize {
  /** The size's part id. */
  id: string;
  /** What the card's dropdown calls it. */
  label: string;
}

/** One card of a category. */
export interface CategoryCard {
  /** The part's id; a size set's, its folder. */
  id: string;
  name: string;
  /** The part's kind (`mcu`, `usbC`, `keySwitch`, ...): how it is placed. */
  kind: string;
  /** The card's thumbnail, a web path; '' where the part has none. */
  thumbPath: string;
  /** The sizes of a size set, in the folder's declared order; empty on a part that stands alone. */
  sizes: readonly CategorySize[];
  /** The part ids the card holds: the part's own, or each size's. */
  partIds: readonly string[];
}

/** A category as one mode reads it: its image and its cards, the lead's first. */
interface CategoryView {
  /** The category's image, a web path: its lead part's thumbnail. */
  imagePath: string;
  cards: readonly CategoryCard[];
}

/** One category of the list with the cards under it, as each mode reads it. */
export interface CatalogCategory {
  id: string;
  name: string;
  views: Readonly<Record<CategoryMode, CategoryView>>;
}

const WEB_PERIPHERALS = '/assets/peripherals';

const thumbOf = (entry: PeripheralCatalogEntry, part: ResolvedPart): string =>
  (part.thumb !== undefined ? `${WEB_PERIPHERALS}/${entry.relPath}/${part.thumb}` : '');

/** The card of the folder `entry`, whose listed parts are `parts` (the variants of a size set, else the one part). */
function cardOf(entry: PeripheralCatalogEntry, parts: readonly ResolvedPart[]): CategoryCard {
  const first = parts[0];
  if (first.variant === undefined) {
    return { id: first.id, name: first.label, kind: first.kind, thumbPath: thumbOf(entry, first), sizes: [], partIds: [first.id] };
  }
  return {
    id: entry.relPath,
    name: entry.part?.label ?? entry.name,
    kind: first.kind,
    thumbPath: thumbOf(entry, first),
    sizes: parts.map((p) => ({ id: p.id, label: p.variantLabel ?? p.label })),
    partIds: parts.map((p) => p.id),
  };
}

const byName = (a: CategoryCard, b: CategoryCard): number => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });

/** A folder's card with the thumbnail of each part it holds, by part id, and whether a hand-wired board takes it. */
interface HeldCard {
  card: CategoryCard;
  thumbs: ReadonlyMap<string, string>;
  /** Some part of the card attaches to something other than a PCB: a part with `attach: none` is a PCB's alone. A PCB
   * board takes every card. */
  handWired: boolean;
}

/** Whether `mode` takes the card `held`. */
const modeTakes = (mode: CategoryMode, held: HeldCard): boolean => mode === 'pcb' || held.handWired;

/**
 * The categories of the list that hold a part, in the list's order, each with its cards as each mode reads them: that
 * mode's lead card first, the rest by name. The lead is the card of the category's named lead part where the mode takes
 * it, else the first card the mode takes in the order the category lists them (a category no card of which the mode takes,
 * a PCB-only category on a hand-wired board, keeps its named lead). A folder's variants share its categories and are one
 * card. Throws, naming it, for a category a record names that the list does not hold, for a category that holds a part and
 * has no lead part among its own, or whose lead has no thumbnail in a mode.
 */
export function catalogCategoriesOf(entries: readonly PeripheralCatalogEntry[]): CatalogCategory[] {
  const held = new Map<string, HeldCard[]>();
  for (const entry of entries) {
    if (!entry.part) continue;
    const parts = resolvedPartsOf(entry.part).filter((p) => !p.socket);
    if (parts.length === 0) continue;
    for (const named of parts[0].categories ?? []) {
      if (!NAMEABLE_CATEGORIES.includes(named)) {
        throw new Error(`${entry.relPath}/dimensions.json: part ${parts[0].id} names category ${named}, which the list does not hold (${NAMEABLE_CATEGORIES.join(', ')})`);
      }
    }
    const here: HeldCard = {
      card: cardOf(entry, parts),
      thumbs: new Map(parts.map((p): [string, string] => [p.id, thumbOf(entry, p)])),
      handWired: parts.some((p) => p.attach !== 'none'),
    };
    for (const id of categoriesOfPart(parts[0])) held.set(id, [...(held.get(id) ?? []), here]);
  }
  const out: CatalogCategory[] = [];
  for (const category of PART_CATEGORIES) {
    const cards = held.get(category.id);
    if (!cards) continue;
    const view = (mode: CategoryMode): CategoryView => {
      const image = mode === 'pcb' ? category.pcbImagePart ?? category.imagePart : category.imagePart;
      const named = image === null ? undefined : cards.find((c) => c.thumbs.has(image));
      if (!named || image === null) throw new Error(`category ${category.id}: its ${mode} image part ${String(image)} is not one of its parts`);
      const byOrder = [named, ...cards.filter((c) => c !== named).sort((a, b) => byName(a.card, b.card))];
      const lead = modeTakes(mode, named) ? named : byOrder.find((c) => modeTakes(mode, c)) ?? named;
      // The lead's own picture, else the category's named image part's: a lead drawn with no model has none.
      const imagePath = (lead === named ? named.thumbs.get(image) : lead.card.thumbPath) || (named.thumbs.get(image) ?? '');
      if (imagePath === '') throw new Error(`category ${category.id}: its ${mode} lead ${lead.card.id} has no thumbnail`);
      return { imagePath, cards: [lead.card, ...byOrder.filter((c) => c !== lead).map((c) => c.card).sort(byName)] };
    };
    out.push({ id: category.id, name: category.name, views: { handWired: view('handWired'), pcb: view('pcb') } });
  }
  return out;
}
