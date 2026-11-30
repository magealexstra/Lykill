/**
 * The ITEMS of a PCB half (`PcbItem`): every pad and hole of the board's njosn, the atoms a mark groups. The njosn lists
 * a footprint's pads and its drilled holes apart (`njosnItemsOf`); a pad that stands on a drill of its footprint is one
 * item with it, on both faces (a through-hole pad), and so is every pad of a reversible footprint that stands there with
 * it. A pad on no drill is on its footprint's face; a drill with no pad is on both faces. Two stand together within
 * `SAME_SPOT_MM` of each other.
 *
 * An item's id is its first pad's (`TRRS1.p3`), else its drill's (`RST_SW1.h2`), and it stands for every id it groups
 * (`PcbItem.ids`), so a member named by either reaches it. The njosn holds the half the KiCad file draws; every other
 * body is its mirror (x negated).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillNjosn } from '@/types/lykillNjosn';
import { njosnItemsOf, type NjosnItem } from '@/data/njosnMarks';
import type { PcbFace, PcbItem } from './pcbZones.types';
import type { LykillSide } from '@/types/lykillBoard.side';

/** A pad and a drill, or two pads, within this of each other stand together, mm. */
const SAME_SPOT_MM = 0.05;
/** A through pad's ring stands this far outside its drill, mm. */
const THROUGH_RING_MM = 0.3;

const BOTH_FACES: readonly PcbFace[] = ['front', 'back'];

/** The njosn's pads and holes grouped by the spot they stand on, per footprint, in the njosn's order. */
function spotsOf(njosn: LykillNjosn): NjosnItem[][] {
  const byFootprint = new Map<string, NjosnItem[]>();
  for (const item of njosnItemsOf(njosn).values()) {
    byFootprint.set(item.footprint, [...(byFootprint.get(item.footprint) ?? []), item]);
  }
  const spots: NjosnItem[][] = [];
  for (const items of byFootprint.values()) {
    const own: NjosnItem[][] = [];
    for (const item of items) {
      const near = own.filter((spot) => spot.some((o) => Math.hypot(o.x - item.x, o.y - item.y) <= SAME_SPOT_MM));
      if (near.length === 0) {
        own.push([item]);
        continue;
      }
      // A spot that reaches two spots joins them, the first keeping its place.
      const [first, ...rest] = near;
      first.push(item, ...rest.flat());
      for (const joined of rest) own.splice(own.indexOf(joined), 1);
    }
    spots.push(...own);
  }
  return spots;
}

/** The label of an item: its first pad's footprint, name and net, else its drill's id. */
function labelOf(pads: readonly NjosnItem[], drill: NjosnItem | undefined): string {
  const pad = pads[0];
  if (!pad) return `Hole ${drill?.id ?? ''}`;
  return `${pad.footprint} pad ${pad.name || '(unnamed)'}${pad.net ? ` (${pad.net})` : ''}${drill ? ' (through)' : ''}`;
}

const ITEMS = new WeakMap<LykillNjosn, PcbItem[]>();

/** Every item of `njosn`, in the drawn half's frame. */
function drawnItemsOf(njosn: LykillNjosn): PcbItem[] {
  const held = ITEMS.get(njosn);
  if (held) return held;
  const faceOf = new Map(njosn.footprints.map((fp) => [fp.id, fp.face]));
  const items = spotsOf(njosn).map((spot): PcbItem => {
    const pads = spot.filter((item) => item.kind === 'pad');
    const drills = spot.filter((item) => item.kind === 'hole');
    const drill = drills[0];
    const lead = pads[0] ?? drill;
    const kind = pads.length === 0 ? 'hole' : drill ? 'through' : 'pad';
    const radiusMm = kind === 'hole' ? drill.radiusMm
      : kind === 'through' ? Math.max(lead.radiusMm, drill.radiusMm + THROUGH_RING_MM) : lead.radiusMm;
    return {
      id: lead.id,
      kind,
      footprint: lead.footprint,
      faces: kind === 'pad' ? [faceOf.get(lead.footprint) ?? 'front'] : BOTH_FACES,
      x: lead.x,
      y: lead.y,
      radiusMm,
      ids: [...pads, ...drills].map((item) => item.id),
      label: labelOf(pads, drill),
    };
  });
  ITEMS.set(njosn, items);
  return items;
}

/** Every item of `njosn` on `body`'s half (the half the njosn does not draw: its mirror). */
export function pcbItemsOf(njosn: LykillNjosn, body: LykillSide): PcbItem[] {
  const drawn = drawnItemsOf(njosn);
  return body === njosn.side ? drawn : drawn.map((item) => ({ ...item, x: -item.x || 0 }));
}

/** The item each id an item stands for names, by that id. */
export function itemsByIdOf(items: readonly PcbItem[]): ReadonlyMap<string, PcbItem> {
  return new Map(items.flatMap((item) => item.ids.map((id): [string, PcbItem] => [id, item])));
}
