/**
 * socketSolid.types.ts -- shared types for the socket-as-solid family: a socket's collar dimensions and
 * critical points (the key's collar corners and loops in world space), and the loaded socket body (its
 * welded Manifold template) the loader returns.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import type { KeycapProfile, KeyNode, SwitchType } from '@/types/keyboardTypes';
import type { PartMountingOnBoard } from '@/data/peripheralCatalog.part';

// =============================================================================
// A socket's collar dimensions and critical points
// =============================================================================

export const CANONICAL_PLATE_TOP_Z = 0.0;

export interface SocketCollarDimensions {
  collarWidth: number; // e.g. 18.5 mm for MX, 17.5 mm for Choc
  collarLength: number;
}

export interface SocketCriticalPoints3D {
  keyId: string;
  isThumb: boolean;
  worldPosition: THREE.Vector3;
  worldRotation: THREE.Euler;
  /** The socket's frame: its top face at local z 0 (on the flat engine, before the plate's datum is added). */
  worldMatrix: THREE.Matrix4;
  /** How far the switch's base stands over the socket's top face, mm (`keySwitchSeatMm`: -1 on the MX inset): the
   * socket's frame is the key's lowered by it (`computeSocketCriticalPoints`), and the switch's frame is the socket's
   * raised by it (`switchFrameOf`). Absent: 0, a record not made from a key's switch (a part's socket, a bar, a gauge). */
  switchSeatMm?: number;

  // Collar outer boundary points (4 corners at top and bottom plate level)
  topCollar: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  botCollar: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

  // Authentic collar boundary loops (full perimeter for non-rectangular collars)
  topCollarLoop?: THREE.Vector3[];
  botCollarLoop?: THREE.Vector3[];

  /** The switch standard the socket's geometry is read for: the key's own (`resolveKeySocket`), a rotary key's and a
   * part's the board's. */
  switchType: SwitchType;

  /** The cap the key wears (`resolveKeyPart`; a rotary key the board's), where the record's maker was given the board's
   * profile (`computeSocketCriticalPoints`): the sculpted plate's lean and web clip read it. Absent on the flat engine's
   * records and on a part's socket. */
  keycapProfile?: KeycapProfile;

  /** The socket asset this key takes in place of the board's switch socket (an encoder
   * key's own socket, or a switch key's of another standard or variant), set by `withKeySocketAsset` (`socketSolid.keyAsset.ts`) with the collar redrawn
   * at that body's footprint. Absent: the board's socket, as `computeSocketCriticalPoints` returns it. */
  socketAssetPath?: string;

  /** The key's size in units (`KeyNode.unitWidth` / `unitHeight`); absent reads as 1. */
  unitWidth?: number;
  unitHeight?: number;

  /** The key's `handTent` (the Ergonomics tent's turn); the sculpted plate is built in the hand's frame. */
  handTent?: KeyNode['handTent'];

  /** The key's place in its hand's matrix (`KeyNode.matrixCell`): the sculpted plate's columns and rows. A
   * socket with none that is not a thumb is a "neither" socket. */
  matrixCell?: KeyNode['matrixCell'];
  /** A socket a part brings into the plate (a part set in the faceplate, `mountToWall.faceplate.ts`): its own band and
   * GLB, read in place of the ones its key's part resolves. Absent: the key's. */
  ownBand?: SocketOwnBand;
  /** How the plate meets the socket, the part's flag as this board takes it (`socketSolid.mounting.ts`): a rotary key's
   * fit's, a part's set in the faceplate. Absent: a key socket, top face down to its band. */
  mounting?: PartMountingOnBoard;
  /** What the key holds (`KeyNode.kind` / `part` / `socket`, `resolveKeyPart`): the sculpted plate reads each
   * socket's own box from it. */
  kind?: KeyNode['kind'];
  part?: KeyNode['part'];
  socket?: KeyNode['socket'];
}

/** A part's own socket in the plate (`SocketCriticalPoints3D.ownBand`): the GLB it mounts, its band in the socket's
 * own frame (centred on the frame, its top at z 0, its height down) and the GLB's own frame in the socket's frame,
 * column-major (`THREE.Matrix4.elements`), which places the GLB as it is, never modified. */
export interface SocketOwnBand {
  /** What the plate's log calls the socket. */
  socket: string;
  path: string;
  widthXMm: number;
  lengthYMm: number;
  heightMm: number;
  fileMatrix: number[];
  /** The radius the part declares for its opening's four corners (0: square), the one the flat plate cuts its hole by. */
  cornerMm: number;
}

// =============================================================================
// The socket-as-solid loader's types
// =============================================================================

/**
 * A socket's declared depth (the catalog's `modelHeightMm`) and its GLB's own depth can differ. The loader never
 * resamples or stretches the GLB to close that gap: it reports both numbers here. The body itself is never deepened,
 * and the plate's thickness is neither number: it is the socket's scanned band (`socketSolid.band.ts`).
 */
interface SocketSolidDepth {
  /** The GLB's own bounding-box depth (top face Z = 0 to bottom face Z = -glbDepthMm), read off
   * the asset, never assumed. */
  glbDepthMm: number;
  /** The catalog's model height for the socket (`socketModelHeightMmOf`), the number the calipers agree with: a key's
   * own socket footprint takes its depth below the plate's top from it (`keySocketShapeOf`). */
  registryDepthMm: number;
}

/** A plan rectangle in a socket body's own frame (the key's axis at the origin), mm. */
export interface SocketPlanRect {
  minXMm: number;
  maxXMm: number;
  minYMm: number;
  maxYMm: number;
  /** The radius of the rectangle's four corners where the plate's hole is rounded (a part set in the faceplate, from
   * its declared cut, `mountToWall.faceplate.ts`); absent: square. */
  cornerMm?: number;
}

/** The loaded socket body: a template solid in the GLB's own local frame, not yet placed at any
 * key. `socketSolid.place.ts` transforms `manifold` by a socket's `worldMatrix` to seat it. */
export interface SocketSolidBody {
  /** `new mf.Manifold(meshInput)` on the welded GLB mesh -- built once and shared as a
   * template; each placement is `manifold.transform(...)`, which itself returns a new instance
   * (the template is never consumed by a placement). Caller owns `.delete()` on both. */
  manifold: Manifold;
  genus: number;
  /** Local-frame half-extent in X and Y read off the GLB's own bounding box (9 mm each side on the
   * MX `mx` body -- an 18 x 18 mm footprint, matching the registry's
   * `socketCollarOuterWidthMm`/`socketCollarOuterLengthMm`), not assumed. */
  halfExtentXMm: number;
  halfExtentYMm: number;
  /** Where the body meets the plate, when that is not the `halfExtent` square: a key's own socket whose body
   * is off-centre (the WH148's 20 x 31) or hangs wider below the slab (the KY-040 breakout socket's bracket)
   * (`withKeySocketPlateFootprint`, `socketSolid.keyAsset.ts`). The plate's hole and the collar read it. */
  plateFootprint?: SocketPlanRect;
  /** A key's own socket's band height (its scanned band, or a part's declared one), mm: what the plate meets it by under
   * its mounting rule (`flatPlate.bandDepth.ts`). Absent on the board's socket, whose band is the plate's own height. */
  bandDepthMm?: number;
  depth: SocketSolidDepth;
  /** Connected components in the raw GLB (`decompose().length`). A GLB of more than one solid is
   * still loaded whole, never merged; the flat plate's topology check reads a whole GLB against
   * its expected genus. */
  components: number;
}
