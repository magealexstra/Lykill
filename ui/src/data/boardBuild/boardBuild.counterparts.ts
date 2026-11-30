/**
 * boardBuild.counterparts -- what a PCB board's parts become on its hand-wired copy.
 *
 * Every part of the PCB comes over. An MCU is the same chip on both sides and stays itself. A part
 * soldered on the PCB (`attach: none`: a USB-C, a TRRS, an RJ45) comes over as its category's HAND-WIRED LEAD, the part
 * the picker shows first for that category in a hand-wired board (`catalogCategoriesOf`, the categories file's own lead,
 * never a table of this file's): a new record with no seat and no position, placed by the hand-wired rule as a part
 * added from the picker is. A part whose categories have no hand-wired lead is not carried and is named. A part that
 * already attaches to something but a PCB keeps its record. The PCB's footprint records of the PCB-only parts
 * (`peripherals` with a `pcbPart`) are the seats those parts stood on: the copy has no PCB, so they go with them.
 * Every save of a layout board drops the PCB-only parts and their footprint records the same way (`withoutPcbOnlyParts`).
 */

import { catalogCategoriesOf, categoriesOfPart } from '../partCatalog.categories';
import type { PeripheralCatalogEntry } from '../peripheralCatalog';
import { resolvedPartsOf } from '../peripheralCatalog.part';
import { isObject, without, type Json } from './boardBuild.types';

/** One part of the catalog, as the copy reads it. */
interface CatalogedPart {
  kind: string;
  label: string;
  /** `none`: soldered on a PCB and on nothing else; absent, the part attaches to something (as the picker reads it). */
  attach?: string;
  /** The categories it is listed under, in the list's order (`categoriesOfPart`). */
  categories: readonly string[];
  /** Its folder under `assets/peripherals/`, as a peripheral record's `pcbPart` names it. */
  folder: string;
}

/** The hand-wired lead of a category: the part a copy writes in place of a PCB part of that category. */
interface HandWiredLead {
  kind: string;
  type: string;
}

/** What the copy reads of the catalog: every part by its id, and each category's hand-wired lead. */
export interface CounterpartTable {
  parts: ReadonlyMap<string, CatalogedPart>;
  /** By category id; a category with no hand-wired part has none. */
  leads: ReadonlyMap<string, HandWiredLead>;
}

/** The table of the catalog's `entries`: the parts, and each category's lead in a hand-wired board (its first card, where a
 * part of it attaches to something but a PCB). */
export function counterpartsOf(entries: readonly PeripheralCatalogEntry[]): CounterpartTable {
  const parts = new Map<string, CatalogedPart>();
  for (const entry of entries) {
    for (const part of entry.part ? resolvedPartsOf(entry.part).filter((p) => !p.socket) : []) {
      parts.set(part.id, {
        kind: part.kind, label: part.label, attach: part.attach, categories: categoriesOfPart(part), folder: entry.relPath,
      });
    }
  }
  const leads = new Map<string, HandWiredLead>();
  for (const category of catalogCategoriesOf(entries)) {
    for (const id of category.views.handWired.cards[0]?.partIds ?? []) {
      const part = parts.get(id);
      if (part && part.attach !== 'none') {
        leads.set(category.id, { kind: part.kind, type: id });
        break;
      }
    }
  }
  return { parts, leads };
}

/** An id for a new instance of `kind`: the kind and the first number no id of `taken` carries (`rj45_1`, `rj45_2`). */
function newId(taken: ReadonlySet<string>, kind: string): string {
  let n = 1;
  while (taken.has(`${kind}_${n}`)) n += 1;
  return `${kind}_${n}`;
}

/** The copy's parts and the lines that name what was not carried. */
interface CarriedParts {
  parts: Json[];
  notCarried: string[];
}

/**
 * The copy's `parts` from a PCB board's: an MCU, and a part that attaches to something but a PCB, as they are (the
 * footprint a record stood on out); any other PCB part as a new record of its category's hand-wired lead (a fresh id,
 * `halves` as the PCB part had, `top` and `up`, `cut`: no seat); a part with no such lead, or one the catalog does not
 * hold, left out and named in `notCarried`.
 */
export function carriedParts(parts: readonly unknown[], table: CounterpartTable): CarriedParts {
  const stays = (part: Json): boolean => {
    const held = table.parts.get(String(part.type));
    return part.kind === 'mcu' || (held !== undefined && held.attach !== 'none');
  };
  const taken = new Set(parts.flatMap((p) => (isObject(p) && stays(p) ? [String(p.id)] : [])));
  const notCarried: string[] = [];
  const out = parts.flatMap((p): Json[] => {
    if (!isObject(p)) return [p as Json];
    if (stays(p)) return [without(p, ['footprint'])];
    const cataloged = table.parts.get(String(p.type));
    const lead = cataloged?.categories.map((id) => table.leads.get(id)).find((l) => l !== undefined);
    if (!lead) {
      notCarried.push(cataloged
        ? `${cataloged.label} has no hand-wired part; not carried`
        : `part ${String(p.id)}: ${String(p.type)} is not in the peripheral catalog; not carried`);
      return [];
    }
    const id = newId(taken, lead.kind);
    taken.add(id);
    return [{ id, kind: lead.kind, type: lead.type, halves: p.halves, mount: 'top', components: 'up', cut: true }];
  });
  return { parts: out, notCarried };
}

/** `peripherals` without the records that seat a PCB-only part (`pcbPart` naming a folder whose parts attach to nothing
 * but a PCB): the copy has no PCB for them. Every other record as it was. */
export function withoutPcbSeats(peripherals: readonly unknown[], table: CounterpartTable): unknown[] {
  const pcbOnly = new Set([...table.parts.values()].filter((p) => p.attach === 'none').map((p) => p.folder));
  return peripherals.filter((p) => !(isObject(p) && typeof p.pcbPart === 'string' && pcbOnly.has(p.pcbPart)));
}

/** A layout board and the lines that name what its save dropped (empty: nothing was PCB-only). */
interface BoardWithoutPcbOnly {
  board: Json;
  notCarried: string[];
}

/**
 * A layout board (one with no PCB of its own) without its PCB-only parts: every part whose catalog type attaches to
 * nothing but a PCB (`attach: none`, an MCU excepted; a part the catalog does not hold stays), and the `peripherals`
 * records that seat one (`withoutPcbSeats`). Each dropped part and record is named in `notCarried`. A board with
 * nothing to drop is returned as it is.
 */
export function withoutPcbOnlyParts(board: Json, table: CounterpartTable): BoardWithoutPcbOnly {
  const parts = Array.isArray(board.parts) ? board.parts : [];
  const peripherals = Array.isArray(board.peripherals) ? board.peripherals : [];
  const pcbOnly = (p: unknown): p is Json => isObject(p) && p.kind !== 'mcu' && table.parts.get(String(p.type))?.attach === 'none';
  const keptPeripherals = withoutPcbSeats(peripherals, table);
  const droppedParts = parts.filter(pcbOnly);
  const droppedSeats = peripherals.filter((p): p is Json => isObject(p) && !keptPeripherals.includes(p));
  if (droppedParts.length === 0 && droppedSeats.length === 0) return { board, notCarried: [] };
  const keptParts = parts.filter((p) => !pcbOnly(p));
  const notCarried = [
    ...droppedParts.map((p) => `${table.parts.get(String(p.type))?.label ?? String(p.type)} (${String(p.id)}) attaches to a PCB only; not carried`),
    ...droppedSeats.map((p) => `${String(p.id)}: the PCB footprint of ${[...table.parts.values()].find((c) => c.folder === p.pcbPart)?.label ?? String(p.pcbPart)}; not carried`),
  ];
  // Every other field, and these two, stay at their place in the file.
  const next = Object.entries(board).flatMap(([key, value]): [string, unknown][] => {
    if (key === 'peripherals') return [[key, keptPeripherals]];
    if (key === 'parts') return keptParts.length > 0 ? [[key, keptParts]] : [];
    return [[key, value]];
  });
  return { board: Object.fromEntries(next), notCarried };
}
