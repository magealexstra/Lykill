/**
 * sculptedShell.template.ts -- what a sculpted half's sockets are built against (a socket is never modified). The plate
 * is built from PLACEHOLDERS, each socket's own scanned band (`sculptedPlate.band.ts`), which every stage reads; the
 * template carries what they are resolved against (`board`: the half's switch, socket variant, side and LED
 * orientation). Nothing is cut from a GLB.
 *
 * The reading carries every socket file the half's keys mount, parsed whole (`bodies`, one per file): the full case
 * unions them, as loaded, into the slab's holes at Hardware and at export (`sculptedShell.composite.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold } from 'manifold-3d';
import type { SocketSolidBody } from '../../shell/socketSolid';
import type { SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import type { SwitchType } from '@/types/keyboardTypes';

/** The half and the whole GLB of every socket file its keys mount, by `socketFileKey` (the full case's union). */
export interface SculptedSocketReading {
  side: 'left' | 'right';
  bodies: ReadonlyMap<string, SocketSolidBody>;
}

/** The half's socket template, in the build frame. Dispose with `disposeSculptedSocketTemplate`. */
export interface SculptedSocketTemplate extends SculptedSocketReading {
  /** What each socket's placeholder is resolved against (`sculptedPlate.band.ts` `socketPlaceholderOf`). */
  board: SocketPlaceholderBoard;
  /** Every Manifold the template made, deleted by `disposeSculptedSocketTemplate`. */
  owned: Manifold[];
}

/** What a template reads besides the bodies: the selected variant and its LED side. */
export interface SculptedSocketTemplateOptions {
  socketVariant: string;
  ledOrientation: 'auto_hand' | 'north' | 'south';
}

/**
 * The half's socket template, as the plate check makes it: `bodies` every socket file the half's keys mount, whose
 * ownership the template takes; `switchType` is the half's switch standard.
 */
export function sculptedSocketTemplate(
  side: 'left' | 'right',
  switchType: SwitchType,
  options: SculptedSocketTemplateOptions,
  bodies: ReadonlyMap<string, SocketSolidBody>,
): SculptedSocketTemplate {
  const template = sculptedSocketTemplateForVariant(sculptedSocketReading(side, bodies), switchType, options);
  template.owned.push(...[...bodies.values()].map((b) => b.manifold));
  return template;
}

/**
 * The template on a reading, with the board of `options.socketVariant`: two variants that read
 * one GLB share the reading (and its bodies, which the reading's holder disposes, `disposeSculptedSocketReading`).
 */
export function sculptedSocketTemplateForVariant(
  reading: SculptedSocketReading,
  switchType: SwitchType,
  options: SculptedSocketTemplateOptions,
): SculptedSocketTemplate {
  const board: SocketPlaceholderBoard = { switchType, socketVariant: options.socketVariant, side: reading.side, ledOrientation: options.ledOrientation };
  return { side: reading.side, bodies: reading.bodies, board, owned: [] };
}

/** The half's socket files read (`SculptedSocketReading`; `sculptedSocketTemplateForVariant` makes the template on
 * it). */
export function sculptedSocketReading(side: 'left' | 'right', bodies: ReadonlyMap<string, SocketSolidBody>): SculptedSocketReading {
  return { side, bodies };
}

/** Deletes a reading's bodies (the worker's, when its asset set changes). */
export function disposeSculptedSocketReading(r: SculptedSocketReading | null | undefined): void {
  r?.bodies.forEach((b) => b.manifold.delete());
}

export function disposeSculptedSocketTemplate(t: SculptedSocketTemplate | null | undefined): void {
  if (!t) return;
  t.owned.forEach((m) => m.delete());
  t.owned.length = 0;
}
