/**
 * halfLink.ts -- THE LINK BETWEEN A SPLIT BOARD'S HALVES, as the parts a project holds give it. A split hand-wired
 * board's halves are linked by one of three things: a TRRS jack, an RJ45 jack, or a controller that links them itself,
 * a wireless one or a wired one with a link port of its own (its record's `halfLink`, the Lemon Wired's second USB-C).
 *
 * Read by the export's stop on a board with no link (`production.exportBlock.ts`) and by the collisions bar's caution
 * on a jack the controller makes needless (`KeyboardCanvas.validation.hook.ts`), so the two cannot disagree.
 *
 * Pure: no store. Strictly zero emojis. 100% strict TypeScript.
 */

import { MCU_OPTIONS } from './partCatalog';
import { WALL_PART_KIND_SPECS, controllerOf } from './wallPartKinds';
import type { PartInstance, WallPartKind } from '@/types/keyboardTypes.partSeat';

/** The jacks that link a split board's halves. */
export const LINK_JACKS: readonly WallPartKind[] = ['trrs', 'rj45'];

/** Whether `part` is a jack that links the halves. */
export const isLinkJack = (part: Pick<PartInstance, 'kind'>): boolean => LINK_JACKS.includes(part.kind);

/** How the controller `parts` hold links a split board's halves itself, and its name; `null` for one that links
 * nothing, for none held, and for one the catalog does not list. */
export function controllerHalfLink(parts: readonly PartInstance[]): { controller: string; by: 'wireless' | 'usb' } | null {
  const type = controllerOf(parts)?.type;
  const option = type === undefined ? undefined : MCU_OPTIONS.find((o) => o.value === type);
  if (option === undefined) return null;
  if (option.connectivity === 'wireless') return { controller: option.label, by: 'wireless' };
  return option.halfLink !== undefined ? { controller: option.label, by: option.halfLink } : null;
}

/** A jack the controller makes needless, in words: `The TRRS is not needed: the Lemon Wired Controller links the
 * halves through its own link port`. */
export function needlessJackLine(jack: Pick<PartInstance, 'kind'>, link: { controller: string; by: 'wireless' | 'usb' }): string {
  const how = link.by === 'wireless' ? 'without a cable' : 'through its own link port';
  return `${WALL_PART_KIND_SPECS[jack.kind].name} is not needed: the ${link.controller} links the halves ${how}`;
}
