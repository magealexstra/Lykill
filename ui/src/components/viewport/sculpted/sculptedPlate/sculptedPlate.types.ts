/**
 * sculptedPlate.types.ts -- the sculpted plate's data: parameters and their defaults, the two
 * seeded maps (thumb per-key `loft|web`, per-notch `fill|keep`), the working triangle soup, the
 * plan, and what the pipeline returns.
 *
 * Every default below is the value the plate was first proven with, except
 * these (the web's seat and grip, the cap snap, the bay fill, and the arm
 * policy `equal`), each with its reason at its field.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';
import type { ThumbKeyMode, NotchMode, SquareFine } from '@/types/keyboardTypes.sculptedEdits';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

// =============================================================================
// Parameters
// =============================================================================

/** How a filled notch's facet spans the step:
 * `full-face` from the far end of one bounding face to the far end of the other; `equal` with both arms as long as the step's chord, capped by the shorter face (a corner
 * chamfer); `to-next-corner` from corner to corner, each arm carried on across the loop's straight
 * vertices (the gentlest slope). */
type NotchArmPolicy = 'full-face' | 'equal' | 'to-next-corner';

/** What made a notch: two reflex corners under a pitch (`notch`), or a pocket of the loop's convex hull no deeper
 * than `bayFillDepthMm` (`bay`, off by default). */
export type NotchKind = 'notch' | 'bay';

/** The zipper's advance rule: arc-length fraction (the original package) or the shortest cross edge
 * (the canonical build). */
export type ZipperRule = 'arc-length' | 'shortest';

export interface SculptedPlateParams {
  /** Thumb rule: the larger of the two face-to-face gaps, each along its own face normal. */
  thumbGapMm: number;
  /** Thumb rule: angle between the two outward normals, 0 = exactly opposed. */
  thumbAngleDeg: number;
  /** Thumb rule: the larger of the two in-face lateral offsets of the face centres. */
  thumbLateralMm: number;
  /** Plan-and-lift: a boundary web edge longer than this is peeled. */
  maxSpanMm: number;
  /** Plan-and-lift: a web triangle on the boundary whose hull is thinner than this in its thinnest
   * direction is peeled; it would be a fin (a webbed L_M5C3 leaves a 0.4 mm fin along L_M5C2's side, 0.011 mm at the
   * thin-wall check). A 0.6 mm nozzle's two lines. */
  webMinWidthMm: number;
  /** 2D plan only: keeps distinct collars from sharing a point. */
  planShrinkMm: number;
  /** How far inside the body a hull's grip points sit (`Participant.grip`). */
  webGripMm: number;
  /** The column joins' advance rule. */
  matrixZipper: ZipperRule;
  /** The thumb block zipper's advance rule. */
  thumbZipper: ZipperRule;
  /** The end-closure cap at EVERY overhanging join end (the reference's square cap in the shorter chain's end plane, a
   * reflex corner the walls fold into); false gives the CHORD closure: the end quad from the shorter chain's end to the
   * longer chain's far corner, socket edge to socket edge (off: the lean carries the web). Off, a column join still
   * caps an end that overhangs by more than `COLUMN_CAP_OVERHANG_MM` (`sculptedPlate.zipper.ts`). */
  capEndClosure: boolean;
  /** A cap crossing within this of a socket corner takes the corner: a split closer than that
   * leaves a strip whose top- and bottom-ring triangles are slivers (the thumb block's start cap splits L_M5C3's edge
   * 0.4 mm from its corner, two slivers before the union). The notch pick reads it too: an `equal` arm cut within it of
   * the face's far end keeps the face whole. */
  capSnapMm: number;
  /** Notch rule: span and each bounding face must be under one socket pitch. */
  notchPitchMm: number;
  /** Notch rule: the two bounding faces meet within this range, degrees. */
  notchAngleDeg: [number, number];
  /** Notch rule: the shorter bounding face must be at least this. */
  notchMinArmMm: number;
  /** The arm policy the rule seeds a filled notch with. */
  notchArmPolicy: NotchArmPolicy;
  /** Bay fill: a pocket of the loop's convex hull no deeper than this is filled; 0 is off (the
   * default: a dactyl leaves the thumb free). */
  bayFillDepthMm: number;
}

export const DEFAULT_SCULPTED_PLATE_PARAMS: Readonly<SculptedPlateParams> = Object.freeze({
  // Under a socket's width, so a key's neighbour but one in a row pitched at 1u (the
  // pinky4-handwired's fan: 22.4 mm) is not its row partner; the dactyls' passing pairs are 7.9 mm or less.
  thumbGapMm: 18.0,
  thumbAngleDeg: 40.0,
  thumbLateralMm: 10.0,
  maxSpanMm: 30.0,
  webMinWidthMm: SOCKET_WEB_MIN_MM,
  planShrinkMm: 0.02,
  webGripMm: 0.6,
  matrixZipper: 'shortest',
  thumbZipper: 'shortest',
  capEndClosure: false,
  capSnapMm: 1.0,
  notchPitchMm: 19.05,
  notchAngleDeg: [60, 120] as [number, number],
  notchMinArmMm: 1.0,
  notchArmPolicy: 'full-face',
  bayFillDepthMm: 0,
});

// =============================================================================
// The maps (decided by their rules every build; the user's toggles over them)
// =============================================================================

/** Thumb key id to mode. The rule decides it every build. */
export type ThumbKeyMap = Record<string, ThumbKeyMode>;

const MODE_OF_POLICY: Record<NotchArmPolicy, NotchMode> = { 'full-face': 'fill', equal: 'fill-equal', 'to-next-corner': 'fill-to-next-corner' };

/** The fill mode of an arm policy. */
export const notchModeOf = (policy: NotchArmPolicy): NotchMode => MODE_OF_POLICY[policy];

/** The arm policy of a fill mode; null for `keep`. */
export function notchPolicyOf(mode: NotchMode): NotchArmPolicy | null {
  if (mode === 'keep') return null;
  return mode === 'fill' ? 'full-face' : mode === 'fill-equal' ? 'equal' : 'to-next-corner';
}

/** Notch name (`<keyAtR1>/<keyAtR2>`) to mode. The rule decides it every build; a user's toggle writes over an entry. */
export type NotchMap = Record<string, NotchMode>;

/** One column of the matrix: its hand and finger column (the assignment's, `KeyMatrixCell`) and its socket indices
 * (into the matrix socket list) in row order. */
export interface MatrixColumn {
  hand: 'left' | 'right';
  column: AnatomicalColumnType;
  sockets: number[];
}

export interface ThumbCandidate {
  faceA: string;
  faceB: string;
  gapA: number;
  gapB: number;
  gap: number;
  angleDeg: number;
  latA: number;
  latB: number;
  dist: number;
  pass: boolean;
  why: string;
}

export interface ThumbPair {
  a: number;
  b: number;
  x: ThumbCandidate | null;
  y: ThumbCandidate | null;
  role: 'row' | 'zip' | 'none';
}

/** The thumb rule's result over the thumb sockets (indices into that list). */
export interface ThumbPlan {
  /** The map used: the rule's verdict per key, with a loft key in no passing pair built as web. */
  map: ThumbKeyMap;
  loftKeys: number[];
  webKeys: number[];
  chainAxis: 'x' | 'y';
  joinAxis: 'x' | 'y';
  /** Rows of loft keys, each walked from its + end and oriented for its zipper. */
  chains: number[][];
  /** Zipper links between rows (indices into `chains`). */
  joins: [number, number][];
  /** Per zipper link, the stretch of each of its two rows the zipper joins (socket indices in row order): from the
   * first to the last key that faces a key of the other row (a passing pair on the join axis). The rest of a longer
   * row keeps its side as the block's outer side. */
  joinRuns: [number[], number[]][];
  log: string[];
}

export interface Notch {
  name: string;
  kind: NotchKind;
  /** Loop positions (unwrapped; index modulo the loop length): A's far end, R1, R2, B's far end. */
  a: number;
  first: number;
  last: number;
  b: number;
  lenA: number;
  lenB: number;
  spanMm: number;
  /** Loop positions (unwrapped) of the next corners beyond `a` and `b` across straight vertices, for
   * `to-next-corner`. */
  reachA: number;
  reachB: number;
  /** The rule's verdict: `keep`, or the fill's mode as the pick sets it (`perimeterNotches`). */
  rule: NotchMode;
  /** The mode used (the rule, or the caller's persisted entry). */
  verdict: NotchMode;
  why: string;
}

export interface NotchWalk {
  notches: Notch[];
  /** The rule's verdict per notch name. */
  verdictMap: NotchMap;
  log: string[];
}

// =============================================================================
// The working soup (placed socket bodies plus loft/join triangles)
// =============================================================================

export type CTri = [number, number, number];

/** A triangle soup under construction. `tag` carries the face tag (`side+x`, `top`, `loftTop`,
 * `joinEnd`, ...); a removed triangle keeps its tag behind `removed|` so the cap can restore it.
 * `triBody` is the socket index, -1 for a loft triangle, -2 for a join triangle. `vLocal` is each vertex's place on
 * its body's template; a leaned corner (`sculptedPlate.lean.ts`) is placed `lean` further out in its body's frame.
 * `base` is each body's first vertex: body `b`'s template vertex `li` is `base[b] + li` (`placeBodies`). */
export interface Soup {
  base: number[];
  V: number[];
  T: CTri[];
  tag: string[];
  triBody: number[];
  vBody: number[];
  vLocal: Vec3[];
  lean?: Map<number, Vec3>;
}

/** A socket's box: its half widths on local x and y (a band need not be square: Choc V1's is 17.50 by 16.50) and its
 * depth under its top face. */
export interface SocketBox {
  halfX: number;
  halfY: number;
  depth: number;
}

/** The socket template in the form the soup is built from: the local mesh (the template
 * Manifold's own `getMesh()` order, as the reference reads it) and its box. */
export interface SocketTemplate extends SocketBox {
  localV: Vec3[];
  localT: CTri[];
  /** What the template is: the socket whose scanned band it is, and the box (the log names it). */
  name: string;
}

/** A socket as the plate builds it (the engine's unit is the socket): the socket and its own
 * placeholder, its scanned band's box (`sculptedPlate.band.ts`). Every stage reads a socket's box off its own. */
export interface PlateSocket extends SocketCriticalPoints3D {
  tpl: SocketTemplate;
  /** Square the Top's bar (`sculptedPlate.square.ts`): a blank body, its band its switch standard's. A
   * blank is a socket with NO CAP: the lean reads no cap keep-out over it; every other rule takes it as a socket. */
  blank?: true;
}

/** The Fine Tune sliders' ranges: easing percent, pitch degrees, pocket slope degrees (each from -limit to +limit). */
export const SQUARE_FINE_LIMITS = { easePct: 50, pitchDeg: 15, slopeDeg: 30 } as const;

/** Square the Top's options (`sculptedPlate.square.ts`, the Plate tab's card): the bar's depth (the
 * wall thickness), the easing 0 to 1 (the distance every section travels toward the one bar, the same millimetres per
 * percent for all), the bar's pitch (degrees, 0 level in the hand's frame), the steepest the skin may rise from a top to
 * the bar (degrees; null: no cap), and the Fine Tune offsets per bar. */
export interface SquareTopOptions {
  depthMm: number;
  ease: number;
  pitchDeg: number;
  pocketSlopeDeg: number | null;
  fine: SquareFine;
}

// =============================================================================
// Plan-and-lift
// =============================================================================

export type P2 = [number, number];

export interface Plan {
  /** The plan, 2D. On a tented half, the hand's frame (the plate is built there; its 3D points below are turned back,
   * `sculptedPlate.tent.ts`). */
  pts: P2[];
  top: Vec3[];
  bot: Vec3[];
  /** Inside the body under each point (`Participant.grip`). */
  grip: Vec3[];
  ownerOf: number[];
  webTris: CTri[];
  holeTris: CTri[];
  /** The boundary walk, CCW in plan, as indices into `pts`/`top`/`bot`. */
  loop: number[];
  peeled: number;
  maxWebEdgeMm: number;
  notchFills: number;
}

export interface Participant {
  keyId: string;
  isThumb: boolean;
  pts2d: P2[];
  top: Vec3[];
  bot: Vec3[];
  /** A point inside the body under each point: `webGripMm` in from each box face the point is on,
   * at half the depth. Every hull takes its corners' grips, so it overlaps its bodies by volume and
   * meets none of them face to face. */
  grip: Vec3[];
  /** Where each point is: its body (an index into the participant's own sockets) and its place in that body's frame. */
  where: { body: number; local: Vec3 }[];
  /** The socket of each body `where` indexes: its frame and box, and its key id for the lines the bar shows. */
  bodies: PlateSocket[];
  centre: P2;
}

// =============================================================================
// The pipeline's output
// =============================================================================

/** What a face of the finished plate is. Socket faces keep their body tag; the rest name the
 * construction step that made them. */
export type PlateFaceKind =
  | 'socketTop'
  | 'socketBottom'
  | 'socketSide'
  | 'socketInner'
  | 'loftTop'
  | 'loftBottom'
  | 'loftSide'
  | 'joinTop'
  | 'joinBottom'
  | 'joinEnd'
  | 'web'
  | 'notchFill';

/** One vertex of the plate's perimeter: the plan's boundary walk, each point a vertex of the plate
 * mesh (the hulls are seated on the bodies), with the fills' cut points on it. */
export interface PerimeterPoint {
  top: Vec3;
  bot: Vec3;
  /** The key id of the socket the point stands on: the nearest of its piece's bodies. */
  owner: string;
}

export interface SculptedPlateMesh {
  /** Flat xyz, numProp 3, the finished Manifold's `getMesh()`. */
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}
