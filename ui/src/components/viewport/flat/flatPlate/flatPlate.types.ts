/**
 * flatPlate.types.ts -- the flat plate solid's contract.
 *
 * The plate is one solid: a slab extruded downward from the collar datum, with every socket hole already
 * present in the 2D section it was extruded from, unioned once with the socket bodies that fill the
 * socket footprints; the case screws are cut in 3D (`flatPlate.headRecess.ts`). What the viewport
 * displays is what the STL is written from -- the mesh in `FlatPlateBuild.geometry` is the exact
 * object the gate binds (`shell/shellExport`).
 *
 * Coordinates: right-handed, Z-up, mm, per-body origin, one flat plane
 * (`ui/src/types/lykillBoard.ts`). `plateTopZMm` is the board socket's top face (`socketMountZ`); the slab runs
 * from there down by `slabDepthMm`, so the top face is level across the whole plate and every depth is taken off its
 * underside.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PlanHoleCut } from '../../holes/holes.cut';
import type * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import type { FlatOutline, FlatOutlinePoint } from '../flatOutline';
import type { SocketCriticalPoints3D, SocketPlanRect, SocketSolidBody } from '../../shell/socketSolid';
import type { HeadRecessProfile } from '../../shell/shellHeadRecess';
import type { PlateEdgeStyle, SwitchType } from '@/types/keyboardTypes';
import type { FlatPlateInsertColumns, FlatPlatePcbMount } from './flatPlate.insertColumns';
import type { PcbBoxCut } from '../../mountToWall/mountToWall.types';

/** How far a socket body of `bodyDepthMm` hangs under the plate's slab (whose depth is the plate height,
 * `plateHeightMm`, with a PCB as without), mm: whatever a body deeper than the plate keeps below it (0 for the MX `mx`
 * body). A body shallower than its plate is built out to it (`flatPlate.build.ts`), so it never hangs less than 0.
 * A socket body deeper than the plate (Plum, 9.12) keeps its extra depth below the plate as that socket's own
 * underside. */
export function socketReachUnderSlabMm(bodyDepthMm: number, plateHeightMm: number): number {
  return Math.max(bodyDepthMm, plateHeightMm) - plateHeightMm;
}

/**
 * How far a socket footprint hole is drawn inside the socket body that fills it, so the two solids
 * overlap by that much instead of sharing their side faces exactly (`flatPlate.section.ts`). 0.02 mm, the
 * hardware gauge's own number.
 *
 * Measured, not guessed (lily58-pro left, 29 sockets and 4 fastener holes): with
 * the hole exactly on the body's own 18.00 x 18.00 footprint the union reads genus 37 against the expected 33
 * (four of the coincident-face seams leave a handle behind, PCB and hand-wired alike); at 0.02 mm and at the
 * 0.05 mm it reads 33, one component, the same volume. Each web hull's seam edges are
 * pushed across into the neighbour rather than laid on it, by the same idea.
 *
 * It costs nothing physically: the material is the body's, the union discards the overlap, and the
 * plate's visible opening is still the socket's own outer wall.
 */
export const FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM = 0.02;

/**
 * One case screw's place in the plate. `diameterMm` is the catalog's clearance diameter for the
 * faceplate's screw (`resolveScrewHardware(faceplateScrewSize).plateDiameter`); the hole and its head
 * recess are cut in 3D (`flatPlate.headRecess.ts`).
 */
export interface FlatPlateFastenerHole {
  x: number;
  y: number;
  diameterMm: number;
}

/** Where a side's fastener positions came from. A user-placed set bypasses the solve and is never
 * mirrored; a solved set is solved in the canonical (left) frame and mirrored. */
export type FlatPlateFastenerSource = 'solved' | 'user';

/** The fastener holes for one half, with their provenance (`flatPlate.fasteners.ts`). */
export interface FlatPlateFasteners {
  holes: FlatPlateFastenerHole[];
  source: FlatPlateFastenerSource;
  /** Every hole's head recess from the plate's top face (`shell/shellHeadRecess`). */
  recess: HeadRecessProfile;
  /** The screws hidden (`flatPlate.insertColumns.ts`): no hole and no recess in the top face, an
   * insert in the underside at each of `holes` instead. None with top screws. */
  hidden?: FlatPlateInsertColumns | null;
}

/** What the plate's 2D section is built from: the outline's outer loop and the socket bodies' footprints
 * (`socketBodyFootprint`), as one `CrossSection` (`flatPlate.section.ts`). The screws are cut in 3D
 * (`flatPlate.headRecess.ts`). */
export interface FlatPlateSectionInput {
  outer: readonly FlatOutlinePoint[];
  socketFootprints: readonly (readonly FlatOutlinePoint[])[];
  /** Loops cut clean through the plate with no body to fill them (a drawn outline's holes); absent: none. */
  cutOuts?: readonly (readonly FlatOutlinePoint[])[];
}

/** The section. The caller owns `crossSection.delete()`. */
export interface FlatPlateSection {
  crossSection: import('manifold-3d').CrossSection;
}

/** Everything `buildFlatPlate` needs. `body` is the socket solid template
 * (`shell/socketSolid`'s `parseSocketGlb`); its `depth.registryDepthMm` is
 * the socket's body depth, the collar winning over the GLB's own reading (the calipers). The slab depth is derived from `plateHeightMm`, never from the body's depth. */
export interface FlatPlateBuildParams {
  mf: ManifoldToplevel;
  body: SocketSolidBody;
  /** The board socket's scanned BAND rectangle in its own frame (`socketBandRectOf`: the registry's `band` row of the
   * GLB `body` was parsed from): the plate's hole for every socket that mounts `body`. The body is
   * unioned whole, never cut to it. */
  bandFootprint: SocketPlanRect;
  /** The board socket's PLATE HEIGHT, mm (`socketPlateHeightMmOf`: its own band height): the thickness of
   * the plate round every socket body, with a PCB as without. */
  plateHeightMm: number;
  /** The bodies of the keys that take their own socket (an encoder key's EC11 socket), by
   * the asset path the socket record names (`SocketCriticalPoints3D.socketAssetPath`). Every other
   * socket is `body`. The slab depth stays the board socket's. */
  keyBodies?: ReadonlyMap<string, SocketSolidBody>;
  sockets: readonly SocketCriticalPoints3D[];
  outline: FlatOutline;
  /** Loops cut clean through the plate (a drawn outline's holes), each one more tunnel in the plate's genus; absent:
   * none. */
  cutOuts?: readonly (readonly FlatOutlinePoint[])[];
  /** The walls' thickness, mm: the outline less it is the region inside the walls, which a socket's boss or pocket keeps
   * to (`flatPlate.bandDepth.ts`). */
  wallThicknessMm: number;
  fasteners: FlatPlateFasteners;
  /** The plate's top, `socketMountZ`: the board socket's top face (`resolvePlateTopDatumZ`). The slab's top face sits
   * here; each body is placed at its own top face (`socketTopFrameOf`), so a key on the board's socket meets the slab top
   * in one plane. */
  plateTopZMm: number;
  /** The stored rim thickness (`rimThicknessMm`), mm or `null` (none: the zone). Ignored with a PCB; resolved
   * with `resolveFlatPlateRimMm` (`flatPlate.rim.ts`). */
  storedRimThicknessMm?: number | null;
  /** A PCB sits under the plate (`useStandardPcb`): the plate's edge is the zone, the stored rim ignored. */
  hasPcb: boolean;
  /** The PCB mounted to the faceplate, a column and insert at each PCB mounting hole
   * (`flatPlate.insertColumns.ts`). Absent or `null`: none. */
  pcbMount?: FlatPlatePcbMount | null;
  /** A PCB board's parts on the PCB's top face: each box cut from the plate, a pocket or through all on its top face,
   * and each port's cutter (`mountToWall.pcbCut.ts`). Absent or empty: none. */
  pcbCuts?: readonly PcbBoxCut[];
  /** The Cutter's plate holes (`holes/holes.cut.ts`), each loop cut clean through the plate's body before any socket
   * body or column joins it, one more tunnel in the genus where it stands wholly inside the plate clear of every other
   * opening; a blind bore (`PlanHoleCut.cavity`, a heat insert's) is cut from the plate's top to its depth instead, a
   * tunnel where it is deeper than the plate; absent or empty: none. */
  holeCuts?: readonly PlanHoleCut[];
  /** The Plate tab's Perimeter Edge Styling (`plateEdgeStyle`): the outer top edge's profile
   * (`flatPlate.edge.ts`). Absent or `'square'`: the plain edge. */
  edgeStyle?: PlateEdgeStyle | null;
  switchType: SwitchType;
  /** Board identity, for the stamp only. */
  boardId: string;
  side: 'left' | 'right';
  /** `'slab'`: the section extruded with its cutouts, screws and columns, no socket bodies (the live
   * plate below Hardware, drag frames included). `'full'`: the socket bodies unioned in (the printed plate: with
   * Hardware once the keys are released, and at export). */
  mode: FlatPlateMode;
}

/** How much of the plate a build does (`FlatPlateBuildParams.mode`). */
export type FlatPlateMode = 'slab' | 'full';

/** The stamp's inputs: everything the built mesh depends on, so a stale mesh can never export (this is the state
 * version; there is no other version counter). */
export interface FlatPlateStampInput {
  boardId: string;
  side: 'left' | 'right';
  /** The outline's own hash of board, side, socket poses, rim, PCB margin and wall thickness. */
  derivationKey: string;
  fasteners: FlatPlateFasteners;
  /** The faceplate-mounted PCB's columns; absent or `null`: none. */
  pcbMount?: FlatPlatePcbMount | null;
  /** The cuts by a PCB board's parts; absent or empty: none. */
  pcbCuts?: readonly PcbBoxCut[];
  /** The Cutter's plate holes; absent or empty: none. */
  holeCuts?: readonly PlanHoleCut[];
  slabDepthMm: number;
  /** The resolved rim thickness, mm (the zone when there is none): the plate's edge, flat, over the wall. */
  rimThicknessMm: number;
  plateTopZMm: number;
  /** The edge style (`plateEdgeStyle`); absent or `'square'`: the plain edge. */
  edgeStyle?: PlateEdgeStyle | null;
  switchType: SwitchType;
  socketCount: number;
  /** The keys that take their own socket and which (`keySocketAssetsSignature`); empty or
   * absent when every key is on the board's socket. */
  keySocketAssets?: string;
}

/** One built plate. Nothing of it is checked at build: the export's tripwire reads the bound mesh against
 * `expectedGenus` (`shell/shellExport`), for kernel faults only (the genus counts each cut's own tunnels). */
export interface FlatPlateBuild {
  mode: FlatPlateMode;
  /** The displayed mesh; on a `'full'` build also the exported one -- the same object, never a clone. */
  geometry: THREE.BufferGeometry;
  /** The stamp of the inputs this mesh was built from. */
  stamp: string;
  slabDepthMm: number;
  rimThicknessMm: number;
  plateTopZMm: number;
  fastenerHoleCount: number;
  /** The genus the printed plate stands at: every socket's own, every through hole and every cut that opened one. */
  expectedGenus: number;
  /** Each socket that names a mounting rule or meets the plate off its height: its rule, its faces, the plate's cover
   * and the boss or pocket built for it (`flatPlate.bandDepth.ts`). */
  bandDepths: string[];
  /** The plate settings the build did not take as stored, one line each: the stored rim thickness ignored or held, the
   * edge style built smaller than asked or left square (`rimHeldNote`, `resolveFlatPlateEdgeProfile`); empty with none.
   * The collisions bar lists them. */
  heldSettings: string[];
  /** The sockets whose top face is not the plate's top, read to 0.1 mm: a key on a socket of another seat than the
   * board's (`switchSeatMm`), proud of the level plate or sunk in it. The collisions bar names each. Empty with none. */
  socketsOffTop: FlatPlateSocketOffTop[];
  buildMs: number;
}

/** A socket whose top face is off the plate's top: its key and how far over the plate's top it stands, mm (under 0:
 * sunk). */
export interface FlatPlateSocketOffTop {
  keyId: string;
  offMm: number;
}

/** A `'full'` build: the printed plate, the one the export gate binds. */
export type FullFlatPlateBuild = FlatPlateBuild & { mode: 'full' };

/** Whether a build is a `'full'` one. */
export function isFullFlatPlate(build: FlatPlateBuild): build is FullFlatPlateBuild {
  return build.mode === 'full';
}
