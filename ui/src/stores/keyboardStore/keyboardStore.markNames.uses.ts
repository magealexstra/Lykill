/**
 * The markup tool's rules over a mark, one reading for the store's actions (`keyboardStore.markNames.ts`), the Markup
 * card (`PcbZoneCard.tsx`) and the dev API, so every refusal the card shows is the one the action throws: what each use
 * is called, why a mark cannot take a use, which marks of the import a mark made takes items from (set Unused with it)
 * and why one cannot be, the face a mark made defaults to, and the holes an assignment builds.
 *
 * A MOUNT USE (Mounting Hole, the file's `board-mount`; Cover Mount, `cover-mount`) builds the mark's holes that can
 * be built (a listed hole off the unbuilt list, an unlisted one added at its place); every other use, and none, leaves
 * them not built. The engines read the built holes alone; the save writes each built hole's use from its mark.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { partNameOn, partOnHalf } from '@/data/wallPartKinds';
import type { PcbItem, PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import type { MarkupFace } from '@/types/keyboardTypes.markup';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { BoardAddedHoles, BoardUnbuiltHoles } from '@/types/keyboardTypes.pcbHoles';
import type { LykillBoard, LykillMarkUse } from '@/types/lykillBoard';
import { withHoleAdded, withHoleBuilt } from './keyboardStore.pcbHoles';
import type { LykillSide } from '@/types/lykillBoard.side';

/** What the Assign drop-down calls each use. */
export const MARK_USE_LABELS: Readonly<Record<LykillMarkUse, string>> = {
  'board-mount': 'Mounting Hole',
  standoff: 'Standoff',
  'cover-mount': 'Cover Mount',
  unused: 'Unused',
};

/** Whether `use` builds the mark's holes. */
export const isMountUse = (use: LykillMarkUse | null): boolean => use === 'board-mount' || use === 'cover-mount';

/** The parts of `parts` standing on the mark `zone` names, on its half. */
export const partsOnMark = (parts: readonly PartInstance[], zone: Pick<PcbZone, 'id' | 'side'>): PartInstance[] =>
  parts.filter((part) => part.footprint === zone.id && partOnHalf(part, zone.side));

/** The names of `standing` on `side`'s half, joined, and the verb that goes with them. */
function standingOf(parts: readonly PartInstance[], standing: readonly PartInstance[], side: LykillSide): string {
  const names = standing.map((part) => partNameOn(parts, part.id, side)).join(' and ');
  return `the ${names} ${standing.length === 1 ? 'stands' : 'stand'} on it`;
}

/**
 * Why `zone` cannot be assigned `use`, or null where it can (`null`, taking the use off, always can): a part of the list
 * stands on it (taken off first); a switch of the board is on it (a key, deleted in the viewport); a record of the board
 * file (a peripheral, a controller bay) stands on it and the use is not Unused (which sets the record aside); a mount use
 * on a mark with no hole that can be built.
 */
function markUseRefusal(board: LykillBoard, parts: readonly PartInstance[], zone: PcbZone, use: LykillMarkUse | null): string | null {
  if (use === null) return null;
  const standing = partsOnMark(parts, zone);
  if (standing.length > 0) return `${standingOf(parts, standing, zone.side)}: take the part off first`;
  if (!zone.made) {
    if (board.switches.some((sw) => sw.side === zone.side && sw.njosn === zone.id)) {
      return 'a switch of the board stands on it: delete its key in the viewport to take it out';
    }
    const recorded = board.peripherals.some((r) => r.side === zone.side && r.njosn === zone.id)
      || (board.geometry.mcus ?? []).some((m) => m.side === zone.side && m.njosn === zone.id);
    if (recorded && use !== 'unused') {
      return `the board file's ${zone.name} record stands on it: set it Unused to set the record aside, or stand a part on it`;
    }
  }
  if (isMountUse(use) && !zone.holes.some((hole) => hole.built !== null)) {
    return zone.holes.length === 0 ? 'it holds no hole to mount by'
      : 'its holes are slots or a part\'s pegs and pins: none can be built as a mount';
  }
  return null;
}

/** The marks of a linked half: its side, for a reason to name it. */
interface LinkedHalf {
  side: LykillSide;
  zones: readonly PcbZone[];
}

/**
 * Why `zone` and, on a board that links its halves, its twin `twin` cannot be assigned `use`, or null where both can:
 * `markUseRefusal` of each, the twin's named by its half.
 */
export function linkedUseRefusal(
  board: LykillBoard, parts: readonly PartInstance[], zone: PcbZone, twin: PcbZone | null, use: LykillMarkUse | null,
): string | null {
  const own = markUseRefusal(board, parts, zone, use);
  if (own || !twin) return own;
  const why = markUseRefusal(board, parts, twin, use);
  return why ? `its twin on the ${twin.side} half cannot: ${why}` : null;
}

/** The marks of the import among `zones` that hold any of the items `ids`: those a mark made of them takes from. */
export function marksTakenFrom(zones: readonly PcbZone[], ids: readonly string[]): PcbZone[] {
  const taken = new Set(ids);
  return zones.filter((zone) => !zone.made && zone.members.some((id) => taken.has(id)));
}

/** Why the items `ids` cannot be taken into a mark made (each import's mark they are taken from is set Unused), or null
 * where they can: the first of those marks that cannot be set Unused, with its reason. */
export function takeRefusal(board: LykillBoard, parts: readonly PartInstance[], zones: readonly PcbZone[], ids: readonly string[]): string | null {
  for (const zone of marksTakenFrom(zones, ids)) {
    if (zone.use === 'unused') continue;
    const why = markUseRefusal(board, parts, zone, 'unused');
    if (why) return `${zone.name} would be set Unused, but ${why}`;
  }
  return null;
}

/**
 * Why the items `ids` cannot be taken into a mark made on `zones`' half, or, on a board that links its halves, into
 * its twin on `linked`'s: `takeRefusal` of each, the twin's named by its half.
 */
export function linkedTakeRefusal(
  board: LykillBoard, parts: readonly PartInstance[], zones: readonly PcbZone[], linked: LinkedHalf | null, ids: readonly string[],
): string | null {
  const own = takeRefusal(board, parts, zones, ids);
  if (own || !linked) return own;
  const why = takeRefusal(board, parts, linked.zones, ids);
  return why ? `on the ${linked.side} half, ${why}` : null;
}

/** The face a mark made of the items `ids` defaults to: the face its items are on where every one is a pad of that one
 * face; otherwise (a through pad or a hole is on both) the working face `workFace`. */
export function defaultMarkFaceOf(items: readonly PcbItem[], ids: readonly string[], workFace: MarkupFace): MarkupFace {
  const byId = new Map(items.map((item) => [item.id, item]));
  const faces = new Set(ids.map((id) => {
    const item = byId.get(id);
    return item && item.kind === 'pad' && item.faces.length === 1 ? item.faces[0] : null;
  }));
  const [only] = [...faces];
  return faces.size === 1 && only ? only : workFace;
}

/** The project's hole maps an assignment writes. */
export interface HoleMaps {
  unbuiltHolesByBoard: Record<string, BoardUnbuiltHoles>;
  addedHolesByBoard: Record<string, BoardAddedHoles>;
}

/** `maps` with every hole of `zone` that can be built set built (`built`) or not: a hole the file lists off or on the
 * unbuilt list, one it does not list on or off the added list at its place. */
export function withMarkHolesBuilt(maps: HoleMaps, boardId: string, zone: Pick<PcbZone, 'side' | 'holes'>, built: boolean): HoleMaps {
  let unbuilt = maps.unbuiltHolesByBoard;
  let added = maps.addedHolesByBoard;
  for (const hole of zone.holes) {
    if (hole.built === null) continue;
    if (hole.listed) unbuilt = withHoleBuilt(unbuilt, boardId, zone.side, hole.id, built);
    else added = withHoleAdded(added, boardId, zone.side, { njosn: hole.id, x: hole.x, y: hole.y }, built);
  }
  return { unbuiltHolesByBoard: unbuilt, addedHolesByBoard: added };
}

/** The other half of a board of two bodies, as the mirror writes it; null on a board of one body or for `center`. */
export function otherHalfOf(board: LykillBoard, side: LykillSide): 'left' | 'right' | null {
  const bodies = board.topology.bodies;
  if (!bodies.includes('left') || !bodies.includes('right') || side === 'center') return null;
  return side === 'left' ? 'right' : 'left';
}

/**
 * The half whose marks follow `side`'s: the other half of a PCB board of two bodies, whose njosn draws one half and
 * whose loader makes the other its mirror, so both halves carry the same PCB (the same items by id). Null on a board of
 * one body and on a board with no njosn.
 */
export function linkedHalfOf(board: LykillBoard, side: LykillSide): 'left' | 'right' | null {
  return board.assets.njosnPath ? otherHalfOf(board, side) : null;
}

/** Whether two member lists hold the same items. */
export const sameMembers = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

/**
 * The mark of `others` (the marks of the linked half) that `zone` is mirrored by: an import's mark of the same id, a
 * mark made of the same items. Null where the other half holds none.
 */
export function twinZoneOf(zone: Pick<PcbZone, 'id' | 'kind' | 'made' | 'members'>, others: readonly PcbZone[]): PcbZone | null {
  const twin = zone.made
    ? others.find((other) => other.made && sameMembers(other.made.members, zone.made?.members ?? []))
    : others.find((other) => !other.made && other.kind === zone.kind && other.id === zone.id);
  return twin ?? null;
}
