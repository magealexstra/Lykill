/**
 * baseplateGenerator.legs.ts -- the feet's numbers, both engines': the legs' floors, the mount leg's, the feet a half's
 * baseplate is built with, the half's centre, and the checks that name a leg standing where it cannot.
 *
 * A LEG is a column under a foot, between the baseplate and the desk, unioned to the baseplate's underside, its bottom
 * face cut with the bumpon pocket (`manifold/manifoldBaseplate.ts`). Every leg of a board has the card's one height
 * and one width:
 *   - THE HEIGHT FLOOR is the depth stack at a screw: the pocket, then the head's recess, then `FASTENER_PLASTIC_MM`
 *     over it, less the slab (a magnet: the pocket, the magnet, the capture lip, less the slab). At the floor the
 *     interior column is off (`jointColumnFor`): the leg supplies the depth, and the head sits under the bumpon.
 *   - THE WIDTH FLOOR is the pocket (or the recess's mouth, or the magnet's seat, where wider) and
 *     `LEG_WALL_MM` of wall round it.
 * A number the user left unset is its floor; one set under it is read at the floor.
 *
 * THE MOUNT LEG takes a threaded heat-set insert in its bottom face in place of the pocket (`mountInsertBore`, with the
 * Export tab's bore tolerance where the insert is a case screw's size): its
 * width floors at the insert's bore and `MOUNT_INSERT_WALL_MM` of wall each side; its height is its own (unset: the
 * insert's own stack, its bore and `MOUNT_INSERT_WALL_MM` over it less the slab), and with the legs on it is never
 * longer than theirs. Where the leg and the slab are shorter than the insert's stack, a column on the slab's top over
 * the insert holds the rest (`mountInsertColumnMm`), as the interior column holds a screw the slab cannot.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { magnetSeatRadiusMm, mountInsertBore, resolveBumponCut, resolveScrewHardware, type MagnetJoint } from '@/data/hardwareCatalog';
import type { Foot, FeetState, FootSpot, MountLegInsert } from '@/types/keyboardTypes.feet';
import type { InsertBoreTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import { headRecessProfile } from '../shell/shellHeadRecess/shellHeadRecess.profile';
import { distanceToSegment, insideLoop } from '../shell/outline2d';
import { hardwareStackOf, roundStackMm, type BaseplateColumnHardware, FASTENER_PLASTIC_MM } from '../../../data/baseplateStack';

/** The wall round a leg's pocket, mm: a column's wall (`FASTENER_PLASTIC_MM`). */
const LEG_WALL_MM = FASTENER_PLASTIC_MM;
/** The wall round a mount leg's insert, each side, and the solid over its bore, mm. */
const MOUNT_INSERT_WALL_MM = 2.0;

/** The store's fields the feet are built from, under their own names. */
export type FeetSettings = Pick<FeetState, 'legsEnabled' | 'legHeightMm' | 'legWidthMm' | 'mountLegEnabled' | 'mountLegInsert' | 'mountLegWidthMm' | 'mountLegHeightMm'> & {
  hasRubberFeet: boolean;
  bumponDiameterMm?: number;
  bumponDepthMm?: number;
};

/** The feet's fields of `s` (the store's, or any holder of them), and nothing else. */
export function feetSettingsOf(s: FeetSettings): FeetSettings {
  return {
    hasRubberFeet: s.hasRubberFeet, bumponDiameterMm: s.bumponDiameterMm, bumponDepthMm: s.bumponDepthMm,
    legsEnabled: s.legsEnabled, legHeightMm: s.legHeightMm, legWidthMm: s.legWidthMm, mountLegEnabled: s.mountLegEnabled,
    mountLegInsert: s.mountLegInsert, mountLegWidthMm: s.mountLegWidthMm, mountLegHeightMm: s.mountLegHeightMm,
  };
}

/** A leg stands under every baseplate screw of the joint: the feet at the screws on, with the legs. The joint's
 * column readers switch the interior column off on this (`jointColumnFor`). */
export const screwsOnLegs = (s: Pick<FeetSettings, 'hasRubberFeet' | 'legsEnabled'>): boolean => s.hasRubberFeet && s.legsEnabled;

/** The bumpon pocket as every cut of one makes it (the baseplate's, the tenting ring's pads, the wrist rest's): the
 * project's width and depth, the catalog's one figure where unset (`resolveBumponCut`), mm. */
export function bumponPocketOf(s: Pick<FeetSettings, 'bumponDiameterMm' | 'bumponDepthMm'>): { radiusMm: number; depthMm: number } {
  const cut = resolveBumponCut();
  return { radiusMm: (s.bumponDiameterMm ?? cut.widthMm) / 2, depthMm: s.bumponDepthMm ?? cut.depthMm };
}

/** The baseplate joint's hardware, what its holes are set in: the joint's magnet, or the screw by its head recess. */
export function jointHardwareOf(screwSize: StandoffScrewSize, headStyle: ScrewHeadStyle, magnet: MagnetJoint | null): BaseplateColumnHardware {
  return magnet
    ? { kind: 'magnet', diameterMm: magnet.spec.diameterMm, thicknessMm: magnet.spec.thicknessMm, seatClearanceMm: magnet.seatClearanceMm }
    : { kind: 'screw', recess: headRecessProfile(resolveScrewHardware(screwSize), headStyle) };
}

/** The feet's numbers on a board: the pocket, the legs' height and width with their floors, the mount leg's. */
export interface FeetNumbers {
  pocket: { radiusMm: number; depthMm: number };
  legHeightFloorMm: number;
  legWidthFloorMm: number;
  /** The legs' height and width as built: the card's, never under the floors. */
  legHeightMm: number;
  legWidthMm: number;
  mount: {
    insert: MountLegInsert;
    bore: { diameterMm: number; depthMm: number };
    widthFloorMm: number;
    widthMm: number;
    /** Its height's ceiling: the legs' with the legs on; `null` with them off. */
    heightMaxMm: number | null;
    heightMm: number;
  };
}

/** The feet's numbers from the store's fields, the joint's hardware, the slab `slabMm` and the Export tab's insert bore
 * tolerances (the mount leg's bore; see the header). */
export function feetNumbersOf(s: FeetSettings, hardware: BaseplateColumnHardware, slabMm: number, boreTolerances: InsertBoreTolerances | undefined): FeetNumbers {
  const pocket = bumponPocketOf(s);
  const stack = hardwareStackOf(hardware);
  const legHeightFloorMm = roundStackMm(pocket.depthMm + stack.seatMm + stack.overMm - slabMm);
  const legWidthFloorMm = 2 * (Math.max(pocket.radiusMm, stack.reliefRadiusMm) + LEG_WALL_MM);
  const legHeightMm = Math.max(s.legHeightMm ?? legHeightFloorMm, legHeightFloorMm);
  const legWidthMm = Math.max(s.legWidthMm ?? legWidthFloorMm, legWidthFloorMm);
  const bore = mountInsertBore(s.mountLegInsert, boreTolerances);
  const widthFloorMm = bore.diameterMm + 2 * MOUNT_INSERT_WALL_MM;
  const heightMaxMm = s.legsEnabled ? legHeightMm : null;
  const ownMm = s.mountLegHeightMm ?? roundStackMm(bore.depthMm + MOUNT_INSERT_WALL_MM - slabMm);
  return {
    pocket, legHeightFloorMm, legWidthFloorMm, legHeightMm, legWidthMm,
    mount: {
      insert: s.mountLegInsert, bore, widthFloorMm,
      widthMm: Math.max(s.mountLegWidthMm ?? widthFloorMm, widthFloorMm),
      heightMaxMm,
      heightMm: heightMaxMm === null ? ownMm : Math.min(ownMm, heightMaxMm),
    },
  };
}

/** The column a mount leg's insert needs on the slab's top, mm: its bore and `MOUNT_INSERT_WALL_MM` over it, less the
 * leg and the slab; 0 where they hold it. Its radius is the width floor's. */
export function mountInsertColumnMm(bore: { depthMm: number }, legHeightMm: number, slabMm: number): number {
  return roundStackMm(bore.depthMm + MOUNT_INSERT_WALL_MM - legHeightMm - slabMm);
}

/** The radius of the column over a mount leg's insert, mm. */
export const mountInsertColumnRadiusMm = (bore: { diameterMm: number }): number => bore.diameterMm / 2 + MOUNT_INSERT_WALL_MM;

/** A plan ring's area centroid (the half's centre, by its outline), CCW or CW. Throws on a ring of no area. */
export function areaCentroidOf(ring: readonly { x: number; y: number }[]): { x: number; y: number } {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const c = p.x * q.y - q.x * p.y;
    a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c;
  }
  if (Math.abs(a) < 1e-9) throw new Error(`the baseplate's outline (${ring.length} points) has no area, so no centre`);
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/**
 * The feet a half's baseplate is built with, one list: a foot at every screw of `screws` with the feet on, every placed
 * foot, and the mount leg (at `mountAt`, else the half's `centre`) with it on. Every foot but the mount leg stands on a
 * leg of the legs' height with the legs on, else is a bare pocket.
 */
export function baseplateFeetOf(input: {
  settings: FeetSettings;
  numbers: FeetNumbers;
  screws: ReadonlyArray<{ x: number; y: number }>;
  placed: readonly FootSpot[];
  mountAt: { x: number; y: number } | null;
  centre: { x: number; y: number };
}): Foot[] {
  const { settings: s, numbers: n } = input;
  const legHeightMm = s.legsEnabled ? n.legHeightMm : 0;
  const feet: Foot[] = [];
  if (s.hasRubberFeet) for (const p of input.screws) feet.push({ at: 'screw', x: p.x, y: p.y, legHeightMm });
  for (const p of input.placed) feet.push({ at: 'placed', id: p.id, x: p.x, y: p.y, legHeightMm });
  if (s.mountLegEnabled) {
    const at = input.mountAt ?? input.centre;
    feet.push({ at: 'mount', x: at.x, y: at.y, legHeightMm: n.mount.heightMm, insert: n.mount.insert, bore: n.mount.bore, widthMm: n.mount.widthMm });
  }
  return feet;
}

/** The drawn radius of a foot's leg, mm: the mount leg's own width, every other leg the legs' built width `legWidthMm`.
 * Throws on a leg other than the mount leg with no legs' width given. */
export function legRadiusMmOf(foot: Foot, legWidthMm: number | undefined): number {
  if (foot.at === 'mount') return foot.widthMm / 2;
  if (legWidthMm === undefined) throw new Error(`the bumpon at (${foot.x.toFixed(2)}, ${foot.y.toFixed(2)}) has a leg and no legs' width is given`);
  return legWidthMm / 2;
}

/** A leg's column under the baseplate: its centre in the half's plan, its drawn radius and its height, mm. */
export interface LegColumn {
  x: number;
  y: number;
  radiusMm: number;
  heightMm: number;
}

/** The legs of `feet` as columns (`legRadiusMmOf`, the legs' built width `legWidthMm`); a foot without a leg has none. */
export function legColumnsOf(feet: readonly Foot[], legWidthMm: number): LegColumn[] {
  return feet.filter((f) => f.legHeightMm > 0).map((f) => ({ x: f.x, y: f.y, radiusMm: legRadiusMmOf(f, legWidthMm), heightMm: f.legHeightMm }));
}

/** A foot's name in a line of the collisions bar. */
function footName(foot: Foot, screwIndex: number): string {
  if (foot.at === 'screw') return `the bumpon at baseplate screw ${screwIndex + 1}`;
  if (foot.at === 'placed') return `the placed bumpon ${foot.id}`;
  return 'the mount leg';
}

/**
 * What stands where it cannot, one line each: a placed foot or the mount leg whose disc (its leg's, or a bare
 * pocket's) is not wholly on the baseplate's outline `outline` (the slab's edge); two feet whose discs meet; a foot over
 * a hole of the baseplate (`holes`: each hole's recess or magnet seat as a disc, a screw's own foot excepted). A foot at
 * a screw follows the screw, which stands by the wall, so its disc reaches past the slab's edge under the wall by
 * design and is not named for it. The feet stay where they stand: they are built there and the lines name them.
 */
export function feetIssuesOf(input: {
  feet: readonly Foot[];
  numbers: FeetNumbers;
  outline: readonly { x: number; y: number }[];
  holes: ReadonlyArray<{ x: number; y: number; radiusMm: number }>;
}): string[] {
  const { feet, numbers: n } = input;
  const radiusOf = (f: Foot): number => (f.at === 'mount' || f.legHeightMm > 0 ? legRadiusMmOf(f, n.legWidthMm) : n.pocket.radiusMm);
  let screwIndex = 0;
  const named = feet.map((f) => ({ foot: f, r: radiusOf(f), name: footName(f, f.at === 'screw' ? screwIndex++ : -1) }));
  const ring = input.outline;
  const issues: string[] = [];
  for (const { foot, r, name } of named) {
    if (foot.at === 'screw') continue;
    const edge = Math.min(...ring.map((a, i) => distanceToSegment(foot, a, ring[(i + 1) % ring.length])));
    if (!insideLoop(ring, foot) || edge < r - 1e-6) {
      issues.push(`${name} at (${foot.x.toFixed(1)}, ${foot.y.toFixed(1)}) stands off the baseplate: its ${(2 * r).toFixed(1)} mm disc reaches past the outline`);
    }
  }
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i], b = named[j];
      const d = Math.hypot(a.foot.x - b.foot.x, a.foot.y - b.foot.y);
      if (d < a.r + b.r - 1e-6) issues.push(`${a.name} and ${b.name} stand ${d.toFixed(1)} mm apart, over each other: their discs need ${(a.r + b.r).toFixed(1)} mm`);
    }
  }
  for (const { foot, r, name } of named) {
    for (const [k, h] of input.holes.entries()) {
      const d = Math.hypot(foot.x - h.x, foot.y - h.y);
      if (foot.at === 'screw' && d < 1e-6) continue;
      if (d < r + h.radiusMm - 1e-6) issues.push(`${name} stands over the baseplate's hole ${k + 1} at (${h.x.toFixed(1)}, ${h.y.toFixed(1)}): ${d.toFixed(1)} mm apart, its disc and the hole's need ${(r + h.radiusMm).toFixed(1)} mm`);
    }
  }
  return issues;
}

/** The baseplate's holes as discs for the feet's checks: a screw's by its recess's mouth, a magnet's by its seat. */
export function holeDiscsOf(
  holes: ReadonlyArray<{ x: number; y: number; style: string }>, screwSize: StandoffScrewSize, headStyle: ScrewHeadStyle, magnet: MagnetJoint | null,
): Array<{ x: number; y: number; radiusMm: number }> {
  const screwRadiusMm = headRecessProfile(resolveScrewHardware(screwSize), headStyle).mouthRadiusMm;
  return holes.map((h) => {
    if (h.style === 'magnet' && !magnet) throw new Error(`the baseplate's hole at (${h.x.toFixed(2)}, ${h.y.toFixed(2)}) is a magnet's with no magnet joint`);
    return { x: h.x, y: h.y, radiusMm: h.style === 'magnet' && magnet ? magnetSeatRadiusMm(magnet) : screwRadiusMm };
  });
}
