/**
 * useEnclosureGeometries.sideBuilder.mount.ts -- a flat half's parts on its walls (the MCU, the TRRS): the side
 * builder's call of the live mount rule (`mountToWall.rule.ts`, the same rule the sculpted engine calls), over the
 * baseplate's top. THE SEATS ARE IN PLAN: the rule reads the half's walls as the draft makes them, before any wall is
 * built (`flatSeatWalls`). The pre-build read resolves each seat (`flatPartSeats`), the walls step checks each part's
 * cut on those same walls (`flatPartsOnWalls`), and the hardware step, right after the walls and before the bosses,
 * cuts each part's opening in the lofted walls and unions its sleeve in, by the sleeve builder both engines call, and
 * its arms right after (`flatWallsWithSleeves`, `mountToWall.sleeve.ts`, `mountToWall.setIn.ts`); the hardware step
 * fills the arms' loops once its bosses are built, and the export sets the bodies in. The half's own frame is the
 * build frame (a flat right half is built as itself).
 *
 * WHAT A SCREW KEEPS OFF: each seated part's bare body (a mount's own box and the body behind it, not the parent box's
 * clearance) and its
 * band's section, in plan (`flatPartKeepOuts`), and each
 * PCB part's box and the run of each of its ports' cutters out through the wall. The screw rule places every screw where its boss's box meets none of them (`bossTakenBy`, read by
 * `flatScrewAnchors`); the joint's two bosses stack in one column that spans the case's height between them, so the
 * plan decides. A boss that still stands in one (no free wall) is a collision line (`bossesInKeepOuts`). A mount's
 * arms are not kept off: a boss merges with one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { bufferGeometryToManifold, manifoldMeshToBufferGeometry } from '../../../manifold';
import { sleevesFor, wallsWithSleeves } from '../../../mountToWall/mountToWall.sleeve';
import { reportsWithArms, setInPartsOf, wallsWithArms, type WallArms } from '../../../mountToWall/mountToWall.setIn';
import { wallFaceRings } from '../../../flat/flatEdits/flatEdits.wallFaces';
import { checkPartsOnWalls, resolvePartSeats, type MountToWallFrame, type SeatWalls } from '../../../mountToWall/mountToWall.rule';
import { FLAT_CHAMFER_CLEARANCE_MM, type MountToWallInput, type MountToWallReport, type PcbBoxCut } from '../../../mountToWall/mountToWall.types';
import type { KeepOutPrism } from '../../../shell/shellKeepOut';
import { insideLoop } from '../../../shell/outline2d';
import {
  baseplateInBoxLine, convexHull2D, keepOutFootprint, keepOutTopZ, partRoomRaiseMm, placedBodyOf, roomBoxOf, sectionBodyOf, type KeyKeepOutPlan,
} from '../../../mountToWall/mountToWall.box';
import { BOSS_BOX_MM } from '../../../shell/shellScrews';
import { pcbCutKeepOuts } from '../../../mountToWall/mountToWall.pcbCut';
import type { BossLine, HalfRings } from './useEnclosureGeometries.sideBuilder.types';

/** A flat case's frame for the rule: a mount over the ridge's chamfer by `FLAT_CHAMFER_CLEARANCE_MM`, and the
 * faceplate's underside where it is known (a part whose box stands taller than the cavity under it is named on the
 * bar). */
const flatFrame = (baseplateTopZ: number, ceilingZ?: number): MountToWallFrame => ({
  datumZ: baseplateTopZ, mirrored: false, chamferClearanceMm: FLAT_CHAMFER_CLEARANCE_MM, ceilingZ,
});

/** The region inside the walls over a band is read at this share of the band's height from its foot (the slicing rule's
 * highest height, `mountToWall.rule.ts`), and at most this far under the wall's top, mm. */
const REGION_BAND_SHARE = 0.95;
const REGION_UNDER_TOP_MM = 0.5;

/**
 * THE WALLS IN PLAN (`SeatWalls`): a flat half's wall as its builder lofts it, before any wall is built: the rings the
 * loft stands on, the paired top and bottom outer rings with the half's wall-bottom edits on the bottom
 * (`HalfRings.rings`) and the inner rings one wall thickness in from each (`wallFaceRings`, the loft's own), so a seat
 * stands on the wall as edited. A face at a height z is the top ring lerped toward the bottom ring over the draft's drop
 * (`HalfScrewFrame.draftDropMm`: the wall top to the ridge chamfer's top), vertical under it. Not read: the wall holes
 * (the Cutter's, named by their own bar lines), the wall steps round a boss (they follow the seats) and the sleeves (cut
 * after). The seat floor is the ridge chamfer's top edge plus
 * `FLAT_CHAMFER_CLEARANCE_MM`; the region inside the walls over a band is the inner face at the band's top (the face
 * leans out going down, so it is the band's narrowest), its walls' corners read on it (`OutlineWallRegion`); the mesh
 * is the wall between its two faces from the floor to the top, which the snap's rays read at a build and during a drag.
 */
function flatSeatWalls(r: Pick<HalfRings, 'frame' | 'rings' | 'floorDatumZ'>): SeatWalls {
  const { frame, rings: wallRings, floorDatumZ } = r;
  const { topZ, draftDropMm } = frame;
  const faces = wallFaceRings(wallRings.top, wallRings.bottom, frame.wallThicknessMm);
  // A face's ring at height z: the top ring where the wall tops out, the bottom ring from the drop's foot down.
  const at = (top: THREE.Vector2[], bottom: THREE.Vector2[], z: number): THREE.Vector2[] => {
    const u = draftDropMm > 1e-9 ? Math.min(1, Math.max(0, (topZ - z) / draftDropMm)) : 0;
    return top.map((p, i) => (bottom[i] ? new THREE.Vector2(p.x + (bottom[i].x - p.x) * u, p.y + (bottom[i].y - p.y) * u) : p));
  };
  const seatFloorZ = frame.ridge.chamferTopZ - frame.baseplateTopZ + FLAT_CHAMFER_CLEARANCE_MM;
  const leanFootZ = topZ - draftDropMm;
  const innerAt = (z: number): THREE.Vector2[] => at(faces.innerTop, faces.innerBottom, z);
  const outerAt = (z: number): THREE.Vector2[] => at(faces.outerTop, faces.outerBottom, z);
  const rings = [innerAt(topZ), outerAt(topZ), innerAt(leanFootZ), outerAt(leanFootZ), innerAt(floorDatumZ), outerAt(floorDatumZ)];
  const ringZ = [topZ, topZ, leanFootZ, leanFootZ, floorDatumZ, floorDatumZ];
  const n = Math.min(...rings.map((ring) => ring.length));
  const verts = new Float32Array(rings.length * n * 3);
  rings.forEach((ring, k) => {
    for (let i = 0; i < n; i++) verts.set([ring[i].x, ring[i].y, ringZ[k]], (k * n + i) * 3);
  });
  // Rings in the loft's order and winding (`buildFlatSidewallGeometry`): the top's face up, the bottom's down, the
  // outer face out, the inner face into the cavity; each face in two bands, the lean and the vertical foot.
  const ti = 0, to = n, il = 2 * n, ol = 3 * n, ib = 4 * n, ob = 5 * n;
  const tris: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push(ti + i, to + i, to + j, ti + i, to + j, ti + j);
    tris.push(ob + i, ib + i, ib + j, ob + i, ib + j, ob + j);
    tris.push(to + i, ol + i, ol + j, to + i, ol + j, to + j);
    tris.push(ol + i, ob + i, ob + j, ol + i, ob + j, ol + j);
    tris.push(ti + i, ti + j, il + j, ti + i, il + j, il + i);
    tris.push(il + i, il + j, ib + j, il + i, ib + j, ib + i);
  }
  return {
    seatFloorZ,
    floorLine: `mount: the ridge chamfer's top edge at z ${frame.ridge.chamferTopZ.toFixed(2)} (${(frame.ridge.chamferTopZ - frame.baseplateTopZ).toFixed(2)} over the baseplate): the seat's floor ${seatFloorZ.toFixed(2)} mm (${FLAT_CHAMFER_CLEARANCE_MM} over it); the walls in plan, the draft's face`,
    regionOver: (z0, z1) => {
      const ring = n >= 3 ? innerAt(Math.min(z0 + REGION_BAND_SHARE * (z1 - z0), topZ - REGION_UNDER_TOP_MM)) : [];
      return ring.length >= 3 ? { cornersFrom: 'outline', outline: ring.map((p): [number, number] => [p.x, p.y]) } : null;
    },
    mesh: { vertProperties: verts, triVerts: Uint32Array.from(tris) },
  };
}

/** One part seated on a flat half's walls in plan: its input and its seat. */
export interface FlatSeatedPart {
  mount: MountToWallInput;
  seat: LykillPartPlanSeat;
}

/**
 * THE SEATS, for the pre-build read: every part's seat resolved on the half's walls in plan on the rings `r`
 * (`flatSeatWalls`, `resolvePartSeats`), each input carried with its seat (`MountToWallInput.resolved`, which the walls
 * step's check takes as it is), and those walls, which the walls step checks the parts on. `ceilingZ`: the faceplate's
 * underside. No walls with no part.
 */
export function flatPartSeats(
  r: Pick<HalfRings, 'frame' | 'rings' | 'floorDatumZ'>, mounts: readonly MountToWallInput[] | null | undefined, ceilingZ?: number,
): { mounts: MountToWallInput[]; walls: SeatWalls | null } {
  if (!mounts?.length) return { mounts: [...(mounts ?? [])], walls: null };
  const walls = flatSeatWalls(r);
  return { mounts: resolvePartSeats(walls, mounts, flatFrame(r.frame.baseplateTopZ, ceilingZ)), walls };
}

/** The parts of `mounts` whose seat is resolved and holds. */
export const seatedOf = (mounts: readonly MountToWallInput[]): FlatSeatedPart[] =>
  mounts.flatMap((mount): FlatSeatedPart[] => (mount.resolved?.seat ? [{ mount, seat: mount.resolved.seat }] : []));

/**
 * THE PARTS ON THE WALLS the seats were resolved on (`walls`, `flatPartSeats`'s): one report per part (its seat,
 * whether its cut can be made, the bar's lines), each seat as the pre-build read resolved it. `ceilingZ`: the
 * faceplate's underside. None, with no part.
 */
export function flatPartsOnWalls(
  walls: SeatWalls | null, mounts: readonly MountToWallInput[] | null | undefined, baseplateTopZ: number, ceilingZ?: number,
): MountToWallReport[] {
  if (!mounts?.length || !walls) return [];
  return checkPartsOnWalls(walls, mounts, flatFrame(baseplateTopZ, ceilingZ));
}

/** The keys' keep-out tiers under the plate (`topZ`, the wall's top) as plans: what a part's room and its sleeve keep
 * under or off. */
const keyPlansUnder = (keepOut: ReadonlyArray<KeepOutPrism>, topZ: number): KeyKeepOutPlan[] => keepOut
  .flatMap((prism, i) => (prism.bottomZ < topZ - 1e-6 ? [{ id: `piece ${i + 1}`, polygon: convexHull2D(prism.loop), bottomZ: prism.bottomZ }] : []));

/** A flat half's walls with their sleeves and arms (`flatWallsWithSleeves`). */
export interface FlatSleevedWalls {
  geometry: THREE.BufferGeometry;
  reports: MountToWallReport[];
  /** The arms the walls carry, as data. */
  arms: WallArms;
  /** Where an arm is built: the walls with the arms and the same walls without them, which the fill reads once the
   * bosses are built (`wallsWithArmLoopsFilled`); the caller deletes both. `null` with no arm. */
  solids: { armed: Manifold; bare: Manifold } | null;
}

/**
 * THE SLEEVES AND THE ARMS, at the hardware step: `walls` (the lofted walls, which this takes over) with every part the
 * walls step said can be cut (`reports`, index for index with `mounts`) given its opening and its sleeve (`sleevesFor`,
 * `wallsWithSleeves`, the builder the welled engine calls), the tube kept off the keys' keep-outs under the plate
 * (`keepOut`, the wall's top `topZ`), then each part's arms (`wallsWithArms`, the walls apart from the plate). The
 * reports carry each sleeve, or why it could not be built (that part is not set in), and each part's arms, their lines
 * in the part's log. A part set into its wall (`WallFace.embedMm`) takes no sleeve and no opening; its arms are built
 * all the same. Without the WASM module or a part to cut or arm, the walls as given.
 */
export function flatWallsWithSleeves(
  mf: ManifoldToplevel | null | undefined, walls: THREE.BufferGeometry, mounts: readonly MountToWallInput[], reports: readonly MountToWallReport[],
  keepOut: ReadonlyArray<KeepOutPrism>, topZ: number,
): FlatSleevedWalls {
  const none: WallArms = { sets: [], blocks: [], byPart: [] };
  if (!mf || !reports.some((r) => r.canCut)) return { geometry: walls, reports: [...reports], arms: none, solids: null };
  const solid = bufferGeometryToManifold(walls, mf);
  try {
    const read = sleevesFor(solid, mounts, reports, false, keyPlansUnder(keepOut, topZ));
    const setIn = setInPartsOf(mounts, read.reports);
    // A part set into its wall has no sleeve but its arms still join the walls.
    if (read.built.length === 0 && !setIn.some((p) => p.embedded && p.arms.length > 0)) {
      return { geometry: walls, reports: read.reports.map((r, i) => (read.partLog[i].length ? { ...r, log: [...r.log, ...read.partLog[i]] } : r)), arms: none, solids: null };
    }
    // No sleeve built: the walls as they are, as a handle of their own (the caller may keep it as the bare walls).
    const joined = read.built.length > 0 ? wallsWithSleeves(mf, solid, read.built) : solid.translate([0, 0, 0]);
    const arms = (() => {
      try {
        return wallsWithArms(mf, joined, setIn, { mirrored: false, plateInCase: false });
      } catch (err) {
        joined.delete();
        throw err;
      }
    })();
    // Each part's lines in its own log, the sleeve's then the arms', for the walls' log and the bar.
    const armLog = (id: string): string[] => arms.arms.byPart.find((p) => p.id === id)?.log ?? [];
    const out = reportsWithArms(read.reports, arms.arms).map((r, i) => {
      const lines = [...read.partLog[i], ...armLog(r.id)];
      return lines.length ? { ...r, log: [...r.log, ...lines] } : r;
    });
    const indexed = manifoldMeshToBufferGeometry((arms.solid ?? joined).getMesh());
    const geometry = indexed.index ? indexed.toNonIndexed() : indexed;
    if (geometry !== indexed) indexed.dispose();
    geometry.computeVertexNormals();
    walls.dispose();
    if (!arms.solid) joined.delete();
    return { geometry, reports: out, arms: arms.arms, solids: arms.solid ? { armed: arms.solid, bare: joined } : null };
  } finally {
    solid.delete();
  }
}

type P = { x: number; y: number };

/** The distance from `c` to the closed loop `poly`. Its zero-length guard (`|| 1`) also catches a squared length
 * that is not a number, so where a coordinate is not finite it can answer unlike `outline2d`'s `distanceToLoop`:
 * it stays its own. */
function distToPolygon(poly: readonly P[], c: P): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + t * dx - c.x, a.y + t * dy - c.y));
  }
  return best;
}

/** What a screw keeps its boss's box off, in plan, the half's frame: a part's box or its band's section, named, with the
 * part instance it is about (`partId`; absent on a keep-out that is no part's, a wall hole's). */
export interface FlatKeepOut {
  name: string;
  partId?: string;
  plan: P[];
}

/** The body a screw keeps off, in the seated frame: a part on a mount, its BARE BODY (`MountToWallInput.body`: the
 * mount's box and the part's declared body behind it), never the parent box's clearance, so a boss stands against the
 * mount's faces and merges with its arms there, and never inside a body deeper than its mount (a power switch's); a
 * part with no mount, its own box (`keepOut`). `null` where neither can be made. */
const screwBodyOf = (mount: MountToWallInput) => (mount.face ? mount.body ?? mount.box : mount.keepOut);

/** Each seated part's body (`screwBodyOf`) and its band's section in plan (the half's frame), and each PCB part's box
 * and its ports' cutter runs (`pcbCutKeepOuts`): what the screws keep their bosses' boxes off. A part whose body cannot
 * be made has its section alone here (its misfit line names why). */
export function flatPartKeepOuts(
  seated: ReadonlyArray<{ mount: MountToWallInput; seat: LykillPartPlanSeat }>, datumZ: number, pcbCuts: readonly PcbBoxCut[] = [],
): FlatKeepOut[] {
  return [
    ...seated.flatMap(({ mount, seat }) => [
      ...[screwBodyOf(mount)].flatMap((body) => (body ? [{ name: `${mount.partName}'s box`, partId: mount.id, plan: keepOutFootprint({ box: mount.box, keepOut: body }, { datumZ, seat }, false) }] : [])),
      ...[sectionBodyOf(mount, seat, datumZ, false)].flatMap((section) => (section ? [{ name: `${mount.partName}'s band`, partId: mount.id, plan: section.polygon }] : [])),
    ]),
    ...pcbCutKeepOuts(pcbCuts),
  ];
}

/** The keep-out a boss of radius `radiusMm` at `c` would put its box in (its side `BOSS_BOX_MM.side` past its radius),
 * or `null`: the boss's centre inside the keep-out's plan, or nearer to it than `radiusMm + BOSS_BOX_MM.side` (the
 * boss disc's edge within `BOSS_BOX_MM.side` of the plan). */
function keepOutHitBy(keepOuts: readonly FlatKeepOut[], c: P, radiusMm: number): FlatKeepOut | null {
  return keepOuts.find((k) => k.plan.length >= 3 && (insideLoop(k.plan, c) || distToPolygon(k.plan, c) < radiusMm + BOSS_BOX_MM.side)) ?? null;
}

/** THE TAKEN TEST the screw rule reads (`flatScrewAnchors`): whether a boss of radius `radiusMm` at a point puts its
 * box in any of `keepOuts`. */
export const bossTakenBy = (keepOuts: readonly FlatKeepOut[], radiusMm: number) => (c: P): boolean => keepOutHitBy(keepOuts, c, radiusMm) !== null;

/**
 * A BOSS IN A BOX is a collision line: each boss (radius `radiusMm`) whose box stands in a keep-out (`flatPartKeepOuts`),
 * one line naming the boss and the keep-out. The rule placed every screw it could in free wall; one here had none.
 */
export function bossesInKeepOuts(holes: ReadonlyArray<P>, keepOuts: readonly FlatKeepOut[], radiusMm: number, which: string): BossLine[] {
  return holes.flatMap((h): BossLine[] => {
    const hit = keepOutHitBy(keepOuts, h, radiusMm);
    if (!hit) return [];
    const where = insideLoop(hit.plan, h) ? 'stands in' : `stands within ${BOSS_BOX_MM.side} mm of`;
    return [partLine(`the ${which} boss at (${h.x.toFixed(2)}, ${h.y.toFixed(2)}) ${where} the ${hit.name}: no free wall for it`, hit.partId)];
  });
}

/** `message` as a boss line, carrying the part instance `partId` it is about where it has one. */
const partLine = (message: string, partId: string | undefined): BossLine => ({ message, ...(partId ? { partId } : {}) });

/**
 * WHAT CANNOT MOVE is a collision line, never a cut: each PCB mount column (`columns`, radius `columnRadiusMm`) that
 * stands in a keep-out, with the way out where the faceplate carries the columns (the PCB mounted from the baseplate),
 * and the baseplate where a seated part's box reaches under its top (`baseplateTopZ`).
 */
export function fixedInKeepOuts(input: {
  columns: ReadonlyArray<P>;
  columnRadiusMm: number;
  /** The PCB hangs from the faceplate, which carries the columns. */
  mountedFromFaceplate: boolean;
  keepOuts: readonly FlatKeepOut[];
  seated: ReadonlyArray<{ mount: MountToWallInput; seat: LykillPartPlanSeat }>;
  baseplateTopZ: number;
}): BossLine[] {
  const wayOut = input.mountedFromFaceplate ? ': mount the PCB from the baseplate (the PCB Mount control)' : '';
  const columns = input.columns.flatMap((c): BossLine[] => {
    const hit = input.keepOuts.find((k) => k.plan.length >= 3 && (insideLoop(k.plan, c) || distToPolygon(k.plan, c) < input.columnRadiusMm));
    return hit ? [partLine(`the PCB mount column at (${c.x.toFixed(2)}, ${c.y.toFixed(2)}) stands in the ${hit.name}${wayOut}`, hit.partId)] : [];
  });
  const baseplate = input.seated.flatMap(({ mount, seat }): BossLine[] => {
    if (!mount.keepOut) return [];
    const line = baseplateInBoxLine(`${mount.partName}'s box`, placedBodyOf(mount.keepOut, mount.box, seat, input.baseplateTopZ, false), input.baseplateTopZ);
    return line ? [partLine(line, mount.id)] : [];
  });
  return [...columns, ...baseplate];
}

/**
 * A PART'S ROOM on a flat case: local to each part. With the seats resolved on the walls, each part's box top
 * (`mountToWall.box.ts`: the parent's box, the part on its mount) stays under each piece of the keys' keep-out
 * (`halfKeepOutPrisms`, a key's tiers) over its plan footprint (its span's on a part on both halves, `roomBoxOf`), and
 * under the plate's underside there; the greatest
 * shortfall is the wall raise the half asks (the pre-build read builds the side on a floor that much lower), mm, 0
 * when every part fits; with a log line per part. Keys away from the parts keep the free-space rule alone
 * (`wallHeightMinFor`).
 */
export function flatPartRoomRaise(input: {
  parts: ReadonlyArray<{ mount: MountToWallInput; seat: LykillPartPlanSeat }>;
  baseplateTopZ: number;
  plateUndersideZ: number;
  keepOut: ReadonlyArray<KeepOutPrism>;
}): { raiseMm: number; lines: string[] } {
  const keys = keyPlansUnder(input.keepOut, input.plateUndersideZ);
  let raiseMm = 0;
  const lines: string[] = [];
  for (const { mount, seat } of input.parts) {
    // A part with no box names why in its own line (the rule's).
    const keepOut = mount.keepOut;
    if (!keepOut) continue;
    const report = { datumZ: input.baseplateTopZ, seat };
    const room = { box: mount.box, keepOut: roomBoxOf(mount, keepOut) };
    const footprint = keepOutFootprint(room, report, false);
    const topZ = keepOutTopZ(room, report);
    const asked = partRoomRaiseMm(topZ, footprint, keys, input.plateUndersideZ);
    raiseMm = Math.max(raiseMm, asked.raiseMm);
    lines.push(`the ${mount.partName}'s room: its box's top z ${topZ.toFixed(2)} under ${asked.keyIds.length} key keep-out piece(s) and the plate over it (lowest z ${(asked.ceilingZ ?? input.plateUndersideZ).toFixed(2)})${asked.raiseMm > 0 ? `: the wall rises ${asked.raiseMm.toFixed(2)} mm` : ''}${mount.spanned ? ', over its span' : ''}`);
  }
  return { raiseMm, lines };
}
