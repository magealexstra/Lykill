/**
 * hardwareGauge.types.ts -- the hardware calibration gauge's items, cells and result.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { InsertBoreTolerances, MagnetHardwareSpec, MagnetJoint, MagnetSeatTolerances } from '@/data/hardwareCatalog';
import type { MountLegInsert } from '@/types/keyboardTypes.feet';
import type { SwitchType } from '@/types/keyboardTypes';
import type { ShellVerdict } from '../shell/shellChecks';
import type { CavityProfile } from '../shell/shellCavity';
import type { SocketSolidBody } from '../shell/socketSolid';

interface GaugeItemBase {
  /** Stable key: `screw:M2`, `screw:tripod`, `magnet:6x2`, `socket:MX:mx`. */
  id: string;
  /** The short code, for the file name and the picker ("M2", "6x2", "MX-M"); a digit added where two would match. */
  code: string;
  /** The size alone, as it is cut beside the gauge ("M2", "6x2", "MX-M"). */
  labelText: string;
  /** The picker's line. */
  label: string;
  /** The catalog marks the numbers estimated rather than sourced. */
  estimated: boolean;
}

/** A heat-set insert cell: a case screw's size, one of the mount leg's larger inserts, or the 1/4-20. */
interface GaugeScrewItem extends GaugeItemBase {
  kind: 'screw';
  insert: MountLegInsert;
}

/** A magnet cell tests the baseplate's pocket: through the cell, with the capture lip at the back. */
interface GaugeMagnetItem extends GaugeItemBase {
  kind: 'magnet';
  spec: MagnetHardwareSpec;
  /** The plastic between the seat and the cell's tolerance face, mm: the production ring. */
  ringMm: number;
}

export interface GaugeSocketItem extends GaugeItemBase {
  kind: 'socket';
  switchType: SwitchType;
  /** The GLB the app mounts for this socket (`resolveSocketModelPath`, left half, LED auto). */
  modelPath: string;
  /** The socket's declared depth (`socketModelHeightMmOf`, the depth the case's socket band is built to), mm: the
   * patch of plate is this thick and the checks read the socket this deep. */
  modelHeightMm: number;
  /** How far the switch's base stands over the socket's top face, mm (`resolveSocketSeatAboveMm`: -1 on the MX inset):
   * the checks read the switch there (`socketPoseAt`). */
  switchSeatMm: number;
}

export type GaugeItem = GaugeScrewItem | GaugeMagnetItem | GaugeSocketItem;

/** The Export tab's hardware tolerances, the store's fields as the case builders read them: an insert cell's bore and
 * a magnet cell's seat are cut at them, so the gauge prints what the case will cut. */
export interface GaugeTolerances {
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
  magnetSeatToleranceMm: MagnetSeatTolerances | undefined;
}

/** One branch of the picker: a group ("All screws") with its items, or with sub-groups (the sockets
 * by switch standard). */
export interface GaugeTreeNode {
  id: string;
  label: string;
  items: GaugeItem[];
  children: GaugeTreeNode[];
}

/** A label laid out in mm: y up, baseline at 0, its ink starting at x 0. */
export interface GaugeLabelOutline {
  polygons: Array<Array<[number, number]>>;
  widthMm: number;
  /** The outline's own box, mm. */
  minY: number;
  maxY: number;
  /** The separate pieces the cut is made of (a letter is one; a letter with a counter is bridged so the counter stays
   * joined to the plate): each is one tunnel through the strip, so each adds one to the gauge's genus. */
  inkPieces: number;
}

/** A socket body loaded for the build, with the item it belongs to. */
export interface GaugeSocketBody {
  item: GaugeSocketItem;
  body: SocketSolidBody;
}

/** A magnet cell's baseplate pocket: the joint it is cut for, and its ring to the tolerance face. */
export interface GaugeMagnetFeature {
  joint: MagnetJoint;
  ringMm: number;
}

/** The full-thickness wall round a cell's hole, in plan (design frame): a ring round a round hole, a rectangle round a
 * rectangular one. A ring is clipped flat at the tolerance face (`clipX0` keeps x at or past it, `clipX1` at or before
 * it) where the tolerance is narrower than the wall; `null` where it is not clipped. */
export interface GaugeWall {
  shape: 'round' | 'rect';
  x: number;
  y: number;
  /** Half extents; a ring's are both its radius. */
  halfX: number;
  halfY: number;
  clipX0: number | null;
  clipX1: number | null;
}

type GaugeCellFeature =
  | { kind: 'cavity'; profile: CavityProfile; x: number; y: number; face: 'left' | 'right'; magnet: GaugeMagnetFeature | null }
  | { kind: 'socket'; socket: GaugeSocketBody; x: number; y: number };

/** One cell placed in the block (design frame: the face on z = 0, the block below it). */
export interface GaugeCell {
  item: GaugeItem;
  /** The cell's rectangle in plan, mm. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The wall round the hole is this deep below the face, mm. */
  thicknessMm: number;
  /** Everything else in the cell's rectangle (the label's strip and what joins the cells) is this deep, mm. */
  stripMm: number;
  wall: GaugeWall;
  feature: GaugeCellFeature;
  label: GaugeLabelOutline;
  /** Where the label's origin (baseline start) sits, mm. */
  labelX: number;
  labelY: number;
}

export interface GaugeLayout {
  cells: GaugeCell[];
  lengthMm: number;
  depthMm: number;
  maxThicknessMm: number;
}

export interface GaugeBuild {
  /** Oriented for printing: the face on the bed at z = 0. Non-indexed. */
  geometry: THREE.BufferGeometry;
  verdict: ShellVerdict;
  layout: GaugeLayout;
  /** Measured clearances that miss the rule; the gauge is written with them and each is named in the collisions bar. */
  measureFailures: string[];
  fileName: string;
}
