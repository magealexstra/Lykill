/**
 * sculptedShell.storedHeight.ts -- THE STORED HEIGHT of a welled half: how deep its floor stands under the plate so its
 * bosses and its parts' rooms keep clear of the keys, solved by a plan gate and a height subtraction, and the record
 * that keeps the solve (`LykillWelledHalfHeight`, the welled block's `height`).
 *
 * THE SUBTRACTION. Every height is read against the plate's lowest vertex (`low`); the floor stands `depth` under it
 * (the Cavity Depth plus the board height, the walls' `floorRaiseMm`). A boss's column and web stand a fixed height
 * over the floor, and a part's box a fixed height over its seat's datum (the baseplate's top), so a deeper floor lowers
 * each by the same amount: each one's need is its top over the floor, plus the clearance, less its ceiling over `low`.
 * The largest need is the half's floor depth. THE GATE, per key keep-out tier (`keyKeepOutPlans`): a boss meets it where
 * the tier's plan comes within `KEEP_OUT_CLEARANCE_MM` of its column's disc or of its web's strip toward the wall; along
 * the web the top is the column's up to the column's edge and its 45 past it, read at the far end of the overlap (the
 * highest point there). A part meets it where its box's plan overlaps the tier, or the plate stands over it
 * (`sculptedShell.partRoom.ts`), with no clearance. A part set in the faceplate asks the room under it: its body's
 * lowest point the clearance over the floor's datum (`faceplateRoomsOf`). A STANDING PART (the battery holder) asks its
 * room: the room's top (its keep-out box's reach over the baseplate's top) under every key keep-out tier over the room's
 * plan and under the plate there, with no clearance (its clearances are in the room; `standingRoomOf`), so the case
 * rises to house it. Those two are read on the keys now on every solve, a stored record's among them, and never stored
 * (`HeightSolve.readNow`).
 *
 * THE RECORD holds the outline the walls were placed from, what else placed them (`basis`), the half's own solved depth
 * (the depth asked, or deeper where its places ask it; never the other half's), each boss's place and each part's seat,
 * and each one's ceiling. It is USABLE when it is of this engine, of this basis and its outline stands within
 * `SCREEN_KEEP_MM` of the plate's: the places it holds are where the walls put them. THE GUARD on a usable record, three
 * comparisons: (1) the depth asked is at or over the stored one; (2) no ceiling over a stored place came lower; (3) the
 * record is usable. Where (1) fails the stored depth stands only while it reads, to 0.1 mm, as its places' own need
 * (while a drag runs, up to the drag's margin over it): one deeper was a deeper setting's or a drag's, and the half is
 * solved again as with nothing stored. THE STORED DEPTH FOLLOWS THE SETTINGS, never a floor that only deepens. Where (2)
 * fails the subtraction runs on the stored places against the keys now: the walls are built once. With no usable
 * record the places are read off walls built at the last build's floor and the subtraction runs on them
 * (`sculptedShell.build.ts`).
 *
 * THE READ (`halfHeightReadOf`): a half's build is handed its own entry and the other half's floor only as the meet uses
 * it (`HALVES_MEET_MM`), and its stamp is made from the same read, so the other half's write moves this half only where
 * it can move this half's floor.
 *
 * Pure: plain data, no kernel call.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import type { KeyKeepOutPlan } from '../../mountToWall/mountToWall.box';
import type { MountToWallInput } from '../../mountToWall/mountToWall.types';
import { PART_FLOOR_CLEARANCE_MM } from '../../shell/shellKeepOut';
import { SCREEN_KEEP_MM, type SculptedEditInputs } from '../sculptedEdits';
import type { SculptedPlateResult } from '../sculptedPlate';
import { DEFAULT_SCULPTED_WALLS_PARAMS, KEEP_OUT_CLEARANCE_MM, type HeadRuleBossPlace } from '../sculptedWalls';
import { SCULPTED_ENGINE_VERSION } from './sculptedShell.engine';
import { partRoomOf, standingRoomOf, type FaceplateRoom, type StandingRoomSeed } from './sculptedShell.partRoom';
import type { LykillWelledHalfHeight, LykillWelledHeight } from '@/types/lykillBoard.welledLayout';

type P2 = { x: number; y: number };
type StoredBoss = LykillWelledHalfHeight['bosses'][number];

const ceil2 = (mm: number): number => Math.ceil(mm * 100 - 1e-6) / 100;
const round3 = (mm: number): number => Math.round(mm * 1000) / 1000;

/** The plate's lowest vertex, z: what every stored height is read against. */
export function plateLowZ(plate: SculptedPlateResult): number {
  const v = plate.mesh.vertProperties;
  let low = Infinity;
  for (let i = 2; i < v.length; i += 3) if (v[i] < low) low = v[i];
  return low;
}

/** THE KEY WELL'S REACH (`sculptedShell.reach.ts`): how far the lowest corner of the keys' keep-out tiers (`keys`, the
 * keys' own: no part set in the faceplate) stands under the plate's lowest vertex `low`, mm, and the key it is under;
 * `null` with no key. The least height is read from it (`sculptedShell.height.ts`). */
export function keyWellReachOf(keys: readonly KeyKeepOutPlan[], low: number): { reachMm: number; keyId: string } | null {
  let lowest: KeyKeepOutPlan | null = null;
  for (const key of keys) if (!lowest || key.bottomZ < lowest.bottomZ) lowest = key;
  return lowest ? { reachMm: low - lowest.bottomZ, keyId: lowest.id } : null;
}

/** The plate's perimeter as the record keeps it: `[x, y, top z - low, bottom z - low]` a point. */
export function outlineOf(plate: SculptedPlateResult, low: number): LykillWelledHalfHeight['outline'] {
  return plate.perimeter.map((p) => [round3(p.top[0]), round3(p.top[1]), round3(p.top[2] - low), round3(p.bot[2] - low)]);
}

/** The basis of a solve as one short word: a 32-bit FNV-1a hash of what placed the walls besides the outline. */
export function basisOf(parts: unknown): string {
  const text = JSON.stringify(parts);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** The two halves of a split board stand within this of each other in floor depth, mm: a half whose own floor is
 * further under the other half's stored one builds at the other's; within it, neither moves. */
export const HALVES_MEET_MM = 2;

/** The floor a half asks before any need, from its edits: the Cavity Depth plus the board height (`askedDepthMm`); the
 * slider's depth over its default (`overMm`), which is added to the floor decided; and the floor the height is decided
 * for, the slider at its default (`baseAskedMm`). Every floor a build decides stands at or over `baseAskedMm`. */
export function askedFloorOf(edits: Pick<SculptedEditInputs, 'cavityDepthMm' | 'boardHeightMm'>): { askedDepthMm: number; overMm: number; baseAskedMm: number } {
  const askedDepthMm = edits.cavityDepthMm + edits.boardHeightMm;
  const overMm = Math.max(0, edits.cavityDepthMm - DEFAULT_SCULPTED_WALLS_PARAMS.floorRaiseMm);
  return { askedDepthMm, overMm, baseAskedMm: askedDepthMm - overMm };
}

/**
 * WHAT A HALF'S BUILD READS OF THE BOARD'S STORED HEIGHT, and nothing more: the build is handed this in place of the
 * record and the half's stamp is made from it, so a write to the record that this would not show moves neither.
 * - `own`: this half's entry, or why there is none (nothing stored, or a record of another engine).
 * - `other`: the other half's stored floor where it stands more than `HALVES_MEET_MM` over this half's stored floor (or
 *   the floor asked, `baseAskedMm`, where that is deeper or nothing is stored), so the meet may build at it; `'within'`
 *   where it does not, so no floor at or over that one meets it; `null` with none stored of this engine. A build that
 *   solves its floor under its stored one is met on the next build, whose read is against the floor it stores.
 */
export interface HalfHeightRead {
  own: { half: LykillWelledHalfHeight } | { why: string };
  other: number | 'within' | null;
}

/** The half's read of `record` (see `HalfHeightRead`), for the edits it is built with. */
export function halfHeightReadOf(
  record: LykillWelledHeight | null, side: 'left' | 'right', edits: Pick<SculptedEditInputs, 'cavityDepthMm' | 'boardHeightMm'>,
): HalfHeightRead {
  const ofEngine = record && record.engine === SCULPTED_ENGINE_VERSION ? record : null;
  const half = ofEngine?.halves[side];
  const own = !record ? { why: 'nothing stored' }
    : !ofEngine ? { why: `stored by engine ${record.engine}, not ${SCULPTED_ENGINE_VERSION}` }
      : half ? { half } : { why: `nothing stored for the ${side} half` };
  const fromMm = Math.max(askedFloorOf(edits).baseAskedMm, half?.floorDepthMm ?? -Infinity);
  const otherMm = ofEngine?.halves[side === 'left' ? 'right' : 'left']?.floorDepthMm ?? null;
  return { own, other: otherMm === null ? null : otherMm - fromMm > HALVES_MEET_MM ? otherMm : 'within' };
}

/** The half's stored entry when it can be read for this build, or why not. */
export function usableHalfOf(
  own: HalfHeightRead['own'], basis: string, outline: LykillWelledHalfHeight['outline'],
): { half: LykillWelledHalfHeight } | { why: string } {
  if (!('half' in own)) return own;
  const { half } = own;
  if (half.basis !== basis) return { why: 'the walls\' sliders, the joint or the parts changed' };
  if (half.outline.length !== outline.length) return { why: 'the outline has other points' };
  for (let i = 0; i < outline.length; i++) {
    if (half.outline[i].some((v, k) => Math.abs(v - outline[i][k]) >= SCREEN_KEEP_MM)) return { why: `the outline moved past ${SCREEN_KEEP_MM} mm at point ${i}` };
  }
  return { half };
}

/** The part of convex `poly` with `lo <= f(p) <= hi` for the linear `f` (one Sutherland-Hodgman pass a side). */
function clipBand(poly: P2[], f: (p: P2) => number, lo: number, hi: number): P2[] {
  const side = (pts: P2[], keep: (v: number) => boolean, at: number): P2[] => {
    const out: P2[] = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const fp = f(p), fq = f(q);
      if (keep(fp)) out.push(p);
      if (keep(fp) !== keep(fq)) { const t = (at - fp) / (fq - fp); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); }
    });
    return out;
  };
  return side(side(poly, (v) => v >= lo, lo), (v) => v <= hi, hi);
}

/** How far `p` stands from the convex polygon `poly`, 0 inside it. */
function distToConvex(p: P2, poly: readonly P2[]): number {
  let inside = true, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    if (ex * (p.y - a.y) - ey * (p.x - a.x) < 0) inside = false;
    const l2 = ex * ex + ey * ey;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
    best = Math.min(best, Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y));
  }
  return inside ? 0 : best;
}

/** A boss against the keys: the floor depth under `low` that keeps its column, web and 45 the clearance under every
 * tier it meets (`null`: it meets none), its ceiling over `low` (the lowest tier bottom it meets) and those keys. */
export function bossNeedOf(boss: Omit<StoredBoss, 'ceilingMm'>, keys: readonly KeyKeepOutPlan[], low: number): { depthMm: number | null; ceilingMm: number | null; keyIds: string[] } {
  const ux = Math.cos(boss.dirRad), uy = Math.sin(boss.dirRad);
  const u = (p: P2): number => (p.x - boss.x) * ux + (p.y - boss.y) * uy;
  const v = (p: P2): number => -(p.x - boss.x) * uy + (p.y - boss.y) * ux;
  const reach = boss.radiusMm + KEEP_OUT_CLEARANCE_MM;
  let depthMm: number | null = null, ceilingMm: number | null = null;
  const keyIds = new Set<string>();
  for (const key of keys) {
    // The web's strip from the boss's centre to the wall, and the column's disc.
    const strip = clipBand(clipBand(key.polygon, v, -reach, reach), u, 0, boss.toWallMm + KEEP_OUT_CLEARANCE_MM);
    if (strip.length === 0 && distToConvex({ x: boss.x, y: boss.y }, key.polygon) > reach) continue;
    // The far end of the overlap along the web sets the top there: the column's up to its edge, the 45 past it.
    const far = strip.length ? Math.max(...strip.map(u)) : 0;
    const topMm = boss.topOverFloorMm + Math.max(0, far - boss.radiusMm);
    const bottomMm = key.bottomZ - low;
    depthMm = Math.max(depthMm ?? -Infinity, topMm + KEEP_OUT_CLEARANCE_MM - bottomMm);
    ceilingMm = Math.min(ceilingMm ?? Infinity, bottomMm);
    keyIds.add(key.id);
  }
  return { depthMm, ceilingMm, keyIds: [...keyIds] };
}

/** A part on its seat against the keys and the plate: the floor depth under `low` its room asks (`null`: nothing
 * over it, or no box), and its ceiling over `low`. `datumOverFloorMm`: the seat's datum over the floor. */
function partNeedOf(input: {
  mount: MountToWallInput; seat: LykillPartPlanSeat; datumOverFloorMm: number; mirrored: boolean;
  keys: readonly KeyKeepOutPlan[]; plate: SculptedPlateResult; low: number;
}): { depthMm: number | null; ceilingMm: number | null; topOverFloorMm: number | null; keyIds: string[] } {
  // Read on a floor at z 0: the box's top is then its height over the floor.
  const room = partRoomOf({ mount: input.mount, seat: input.seat, datumZ: input.datumOverFloorMm, mirrored: input.mirrored, keys: input.keys, plateMesh: input.plate.mesh });
  if (!room) return { depthMm: null, ceilingMm: null, topOverFloorMm: null, keyIds: [] };
  if (room.ceilingZ === null) return { depthMm: null, ceilingMm: null, topOverFloorMm: room.topZ, keyIds: [] };
  const ceilingMm = room.ceilingZ - input.low;
  return { depthMm: room.topZ - ceilingMm, ceilingMm, topOverFloorMm: room.topZ, keyIds: room.keyIds };
}

/** What a solve read: the places and seats, each with its need and ceiling, and the depth they ask (0 with none); and
 * what the parts set in the faceplate and the standing parts ask alone (`readNow`: read on the keys now, never stored),
 * with their lines. */
export interface HeightSolve {
  depthMm: number;
  bosses: StoredBoss[];
  parts: LykillWelledHalfHeight['parts'];
  lines: string[];
  readNow: { depthMm: number; lines: string[] };
}

/** THE ROOM OF EACH STANDING PART (`standingRoomOf`): the floor depth under `low` that keeps its room's top under the
 * keys and the plate over it, and its line; a room nothing stands over asks nothing. */
function standingNeedsOf(
  rooms: readonly StandingRoomSeed[], datumOverFloorMm: number, keys: readonly KeyKeepOutPlan[], plate: SculptedPlateResult, low: number,
): { depthMm: number; lines: string[] } {
  let depthMm = 0;
  const lines = rooms.flatMap((room) => {
    // Read on a floor at z 0: the room's top is then its height over the floor.
    const read = standingRoomOf({ room, datumZ: datumOverFloorMm, keys, plateMesh: plate.mesh });
    if (read.ceilingZ === null) return [];
    const ceilingMm = read.ceilingZ - low;
    const need = read.topZ - ceilingMm;
    depthMm = Math.max(depthMm, need);
    return [`height: the room of ${room.name} on the baseplate: its top ${read.topZ.toFixed(2)} mm over the floor under ${read.keyIds.length ? read.keyIds.join(', ') : 'no key'} and the plate (${ceilingMm.toFixed(2)} over the plate's lowest vertex): asks a floor ${need.toFixed(2)} mm under it`];
  });
  return { depthMm: ceil2(depthMm), lines };
}

/** THE ROOM UNDER A PART SET IN THE FACEPLATE (`faceplateRoomsOf`): the floor depth under `low` that keeps its
 * keep-out's lowest point `PART_FLOOR_CLEARANCE_MM` over the floor's datum, and its line. */
function faceplateNeedsOf(rooms: readonly FaceplateRoom[], datumOverFloorMm: number, low: number): { depthMm: number; lines: string[] } {
  let depthMm = 0;
  const lines = rooms.map((room) => {
    const overLowMm = room.bottomZ - low;
    const need = datumOverFloorMm + PART_FLOOR_CLEARANCE_MM - overLowMm;
    depthMm = Math.max(depthMm, need);
    return `height: the room under ${room.id} (${room.socket}) in the faceplate: its own body's lowest point ${Math.abs(overLowMm).toFixed(2)} mm ${overLowMm < 0 ? 'under' : 'over'} the plate's lowest vertex: asks a floor ${need.toFixed(2)} mm under it`;
  });
  return { depthMm: ceil2(depthMm), lines };
}

/** THE SUBTRACTION over bosses and parts placed on walls whose floor stands at `floorZ` (the places as the rule gives
 * them, `headRuleBossPlaces`; the seats as the parts report them), or stored (`floorZ` null: the record's own tops). */
export function solveHeight(input: {
  bosses: readonly (HeadRuleBossPlace | StoredBoss)[];
  floorZ: number | null;
  parts: readonly { mount: MountToWallInput; seat: LykillPartPlanSeat }[];
  datumOverFloorMm: number;
  mirrored: boolean;
  keys: readonly KeyKeepOutPlan[];
  faceplate: readonly FaceplateRoom[];
  standing: readonly StandingRoomSeed[];
  plate: SculptedPlateResult;
  low: number;
}): HeightSolve {
  let depthMm = 0;
  const lines: string[] = [];
  const bosses = input.bosses.map((b): StoredBoss => {
    const topOverFloorMm = 'topZ' in b ? b.topZ - input.floorZ! : b.topOverFloorMm;
    const place = { x: b.x, y: b.y, radiusMm: b.radiusMm, dirRad: b.dirRad, toWallMm: b.toWallMm, topOverFloorMm: round3(topOverFloorMm) };
    const need = bossNeedOf(place, input.keys, input.low);
    if (need.depthMm !== null) {
      depthMm = Math.max(depthMm, need.depthMm);
      lines.push(`height: the boss at (${b.x.toFixed(2)}, ${b.y.toFixed(2)}) under ${need.keyIds.join(', ')}: asks a floor ${need.depthMm.toFixed(2)} mm under the plate's lowest vertex`);
    }
    return { ...place, ceilingMm: need.ceilingMm === null ? null : round3(need.ceilingMm) };
  });
  const parts = input.parts.map(({ mount, seat }) => {
    const need = partNeedOf({ mount, seat, datumOverFloorMm: input.datumOverFloorMm, mirrored: input.mirrored, keys: input.keys, plate: input.plate, low: input.low });
    if (need.depthMm !== null) {
      depthMm = Math.max(depthMm, need.depthMm);
      lines.push(`height: the room of ${mount.partName}: its box's top ${need.topOverFloorMm!.toFixed(2)} mm over the floor under ${need.keyIds.length ? need.keyIds.join(', ') : 'no key'} and the plate (${need.ceilingMm!.toFixed(2)} over the plate's lowest vertex): asks a floor ${need.depthMm.toFixed(2)} mm under it`);
    }
    return { id: mount.id, seat, ceilingMm: need.ceilingMm === null ? null : round3(need.ceilingMm) };
  });
  const faceplate = faceplateNeedsOf(input.faceplate, input.datumOverFloorMm, input.low);
  const standing = standingNeedsOf(input.standing, input.datumOverFloorMm, input.keys, input.plate, input.low);
  const readNow = { depthMm: Math.max(faceplate.depthMm, standing.depthMm), lines: [...faceplate.lines, ...standing.lines] };
  return { depthMm: ceil2(Math.max(depthMm, readNow.depthMm)), bosses, parts, lines: [...lines, ...readNow.lines], readNow };
}

/** GUARD (2): every stored place's ceiling now, against the stored one; the first that came lower, or `null`. */
export function ceilingCameLower(stored: LykillWelledHalfHeight, now: HeightSolve): string | null {
  const lower = (was: number | null, is: number | null): boolean => is !== null && (was === null || is < was - 1e-3);
  const boss = stored.bosses.findIndex((b, i) => lower(b.ceilingMm, now.bosses[i].ceilingMm));
  if (boss >= 0) return `a key came lower over the boss at (${stored.bosses[boss].x.toFixed(2)}, ${stored.bosses[boss].y.toFixed(2)})`;
  const part = stored.parts.findIndex((p, i) => lower(p.ceilingMm, now.parts[i]?.ceilingMm ?? null));
  return part >= 0 ? `a key came lower over ${stored.parts[part].id}` : null;
}
