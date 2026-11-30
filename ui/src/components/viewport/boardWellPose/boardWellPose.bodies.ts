/**
 * The keep-out body: ONE body per placed key, the single collision metric of
 * the whole app, and the SAT separation test between two of them.
 *
 * The rule. Every placed
 * key carries one body in its own frame (seat, pitch, roll, yaw), shaped like
 * the part and 24.25mm tall on the default selection:
 * - base prism: THE KEEP-OUT UNDER THE SWITCH, the one rule the case engines
 *   read too (`switchKeepOutUnderPlate`, `data/switchGeometry.ts`): the
 *   switch's measured body in plan from the catalog (MX 14.0 x 14.0), from its
 *   bottom up to the keycap skirt datum (`resolveKeycapSkirtDatumZ`, 6.60).
 *   Nothing of the socket: its plan is the plan test's
 *   (`boardWellPose.footprint.ts`). A wider cap does not widen it;
 * - cap: a frustum from the cap's skirt width at the skirt datum to its top
 *   width at the cap top (18.0 -> 14.5 over 6.60 -> 16.25 on XDA), each at its
 *   true size per axis (`capSpanMm`: the 1u figure plus one pitch per unit over
 *   1, `unitWidth` on X, `unitHeight` on Y), and swept from rest to full press
 *   by one more slab, the skirt's full size, `totalTravelMm` below the skirt
 *   datum; the frustum approximated by
 *   `KEEPOUT_CAP_SLAB_COUNT` stacked slabs, each at its own widest (bottom)
 *   plane -- an OUTER approximation that never under-reports. The worst
 *   lateral excess over the true frustum is (skirt - top) / (2 N) per side:
 *   (18.0 - 14.5) / 8 = 0.44mm on a 1u XDA cap, at the top of each slab;
 * - bottom: the rule's, 3 mm past the switch's base (MX 5.00 + 3 = 8.00
 *   under the datum). On a PCB build (`useStandardPcb`) the pins pass through
 *   the PCB, so the same 3 mm is kept past the pin tips (the base plus the
 *   longer pin, MX 3.30: 11.30);
 * - top: `KEEPOUT_ABOVE_CAP_MM` (0) above the keycap top.
 * Two keys collide when any slab of one intersects any slab of the other;
 * their separation is the minimum SAT separation over the slab pairs. The
 * row chord solve (`boardWellPose.rows.ts`), the column pitch solve
 * (`fingerColumnKinematics.columnClearance.ts`), the thumb -Y solve
 * (`boardWellPose.thumbClearance.ts`), the live check
 * (`validation/pairwiseBodySolver.ts`) build the
 * body with `buildKeepOutBox` and nothing else. Every pair, thumb or finger,
 * same row or stacked, is this one body with the 0.50mm buffer, and the
 * thumb placement widens its own pitch until its bodies clear.
 *
 * Switch-interface exemption. A body that the switch
 * itself interfaces with -- the PCB it solders or sockets onto, the faceplate
 * it clips into -- carries `interfacesWithSwitch: true`, and the one pairwise
 * test (`keepOutSeparationMm`) skips any pair involving such a body. The
 * exemption is a property of the body, not a solver special case: a future
 * per-key PCB, socket carrier or daughterboard just carries the flag.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { switchGeometrySpecOf, resolveKeycapSkirtDatumZ, switchKeepOutUnderPlate } from '@/data/switchGeometry';
import { capSpanMm, switchPitchMm } from '@/data/keyPitch';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import type { LykillSwitch } from '@/types/lykillBoard';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import { getKeycapProfileHeight, getKeycapTopWidth } from '@/data/switchGeometry.figures';

export type Vec3 = [number, number, number];

/** One oriented box in the board frame (mm). */
export interface KeyBodyObb {
  /** Reported by the collision surfaces so a hit names the bodies involved. */
  name: string;
  centre: Vec3;
  axes: [Vec3, Vec3, Vec3];
  halfExtents: Vec3;
  /**
   * The switch-interface exemption: true on a body the switch itself mounts
   * to or through (the PCB, the faceplate). `keepOutSeparationMm` never
   * reports a pair involving one. Absent (false) on every keep-out body.
   */
  interfacesWithSwitch?: boolean;
  /** A body that occupies room and is not built (a standing part's keep-out, `mountToWall.faceplateBase.ts`): a body that
   * strikes it is a caution in the bar, never a collision, and no move stops at it. Absent on every other body. */
  caution?: true;
}

/** A key's keep-out body: a fixed stack of oriented slabs sharing
 * the key's axes -- the base prism first, then the cap slabs bottom to top. */
export interface KeyBody {
  /** Reported by the collision surfaces so a hit names the bodies involved. */
  name: string;
  slabs: ReadonlyArray<KeyBodyObb>;
  /** The switch-interface exemption, as on `KeyBodyObb`. */
  interfacesWithSwitch?: boolean;
}

/** Anything the pairwise test accepts: a key's slab body or one plain box
 * (a PCB, a faceplate). */
export type CollisionBody = KeyBody | KeyBodyObb;

/** The boxes a body is made of: its slabs, or the one box itself. */
function bodySlabs(body: CollisionBody): ReadonlyArray<KeyBodyObb> {
  return 'slabs' in body ? body.slabs : [body];
}

/** Height of the keep-out body above the keycap top (mm): 0, the body is
 * aligned to the top of the keycap. */
const KEEPOUT_ABOVE_CAP_MM = 0;

/** Slabs approximating the cap frustum. Each slab is at its own
 * widest plane, so the lateral excess over the true frustum is at most
 * (skirt width - top width) / (2 N) per side: 0.44mm on a 1u XDA cap. */
const KEEPOUT_CAP_SLAB_COUNT = 4;

/** The part selection a keep-out body is resolved for. */
export interface KeepOutSelection {
  switchType: SwitchType;
  keycapProfile: KeycapProfile;
  /** A PCB build: the switch pins pass through a PCB, so the body's bottom is the pin tips (housing + the longer
   * pin). False is the hand-wired stack, where the switch's housing bottom is its lowest point (its pins go into the
   * socket). */
  useStandardPcb: boolean;
}

/** A resolved keep-out body, in the key's own frame, relative to the shared
 * switch-flange / socket-collar datum (the stack-datum lift is added at
 * build time). */
export interface KeepOutSpec {
  /** The keycap's skirt (its widest plane, at `capSkirtZMm`) per axis, 1u (mm): the measured footprint of the
   * profile (`KEYCAP_FOOTPRINT_MM`: a Choc cap is 17.45 by 16.45, not square). The only terms that grow with
   * `unitWidth` / `unitHeight`. `capWidthMm` is the X figure, kept for the readers that take one number. */
  capWidthMm: number;
  capLengthMm: number;
  /** The cap's top width at `capTopZMm`, 1u (mm). */
  capTopWidthMm: number;
  /** The switch standard's pitch (mm): what each unit over 1 adds to the cap, skirt and top alike. */
  pitchXMm: number;
  pitchYMm: number;
  /** The switch's total travel (mm): the cap is swept from rest to full press, this far below the skirt datum. */
  travelMm: number;
  /** The switch's measured body in plan (`switchKeepOutUnderPlate`, the catalog, mm): the base prism's footprint. */
  hardwareWidthXMm: number;
  hardwareLengthYMm: number;
  /** Body bottom, cap skirt datum, cap top and body top, local Z relative to
   * the datum (mm). */
  bottomZMm: number;
  capSkirtZMm: number;
  capTopZMm: number;
  topZMm: number;
}

/**
 * The keep-out body for one part selection, every term from its registry:
 * - keycap: the profile's measured skirt per axis (`KEYCAP_FOOTPRINT_MM`) at `resolveKeycapSkirtDatumZ(
 *   switch, no lift)`, `getKeycapTopWidth` at that plus
 *   `getKeycapProfileHeight` -- the cap-top datum the clearance module uses
 *   (16.25 measured on MX + XDA);
 * - under the plate: `switchKeepOutUnderPlate`, the keep-out rule the case
 *   engines read (`shell/shellKeepOut`): the switch's measured body from the
 *   catalog, to 3 mm past its base; on a PCB build the pins' length (the longer
 *   of the solder and centre pins) deeper.
 * Nothing of the socket: a socket pick
 * moves no key and lights no cap; the socket's band and depth reach the plate only.
 */
export function resolveKeepOutSpec(selection: KeepOutSelection): KeepOutSpec {
  const { switchType, keycapProfile: profile } = selection;
  const sw = switchGeometrySpecOf(switchType);
  // The cap per axis, from the measured skirt table (a Choc cap is 17.45 by 16.45 on a 17 mm column pitch; one
  // square figure would read 0.5 mm of overlap on every V1 column).
  const { x: capWidthMm, y: capLengthMm } = KEYCAP_FOOTPRINT_MM[profile];
  const underSwitch = switchKeepOutUnderPlate(switchType);
  const hardwareWidthXMm = underSwitch.widthXMm;
  const hardwareLengthYMm = underSwitch.lengthYMm;
  const bottomBelowDatumMm = underSwitch.bottomBelowPlateTopMm
    + (selection.useStandardPcb ? Math.max(sw.solderPinDepthBelowPcbMm, sw.centerPinDepthBelowPcbMm) : 0);
  const capSkirtZMm = resolveKeycapSkirtDatumZ(switchType, false);
  const capTopZMm = capSkirtZMm + getKeycapProfileHeight(profile);
  return {
    capWidthMm,
    capLengthMm,
    capTopWidthMm: getKeycapTopWidth(profile),
    pitchXMm: switchPitchMm(switchType).x,
    pitchYMm: switchPitchMm(switchType).y,
    travelMm: sw.totalTravelMm,
    hardwareWidthXMm,
    hardwareLengthYMm,
    bottomZMm: -bottomBelowDatumMm,
    capSkirtZMm,
    capTopZMm,
    topZMm: capTopZMm + KEEPOUT_ABOVE_CAP_MM,
  };
}

/**
 * The key's local frame for a three.js Euler in order 'XYZ' -- the order
 * `keyModels.switchAndKeycap.tsx` mounts every key group with, and therefore
 * the only composition a clearance test may use. three composes 'XYZ' as
 * `RX * RY * RZ`, i.e. Z applied first and X last.
 *
 * `rotZRad` (the key's yaw) is 0 for every finger key; a thumb key is both
 * yawed AND can be wider than it is long, so every caller carries it.
 */
export function keyAxes(rotXRad: number, rotYRad: number, rotZRad: number): [Vec3, Vec3, Vec3] {
  const ca = Math.cos(rotXRad);
  const sa = Math.sin(rotXRad);
  const cb = Math.cos(rotYRad);
  const sb = Math.sin(rotYRad);
  const cc = Math.cos(rotZRad);
  const sc = Math.sin(rotZRad);
  // Columns of RX(rotX) * RY(rotY) * RZ(rotZ).
  return [
    [cb * cc, sa * sb * cc + ca * sc, -ca * sb * cc + sa * sc],
    [-cb * sc, -sa * sb * sc + ca * cc, ca * sb * sc + sa * cc],
    [sb, -sa * cb, ca * cb],
  ];
}

/** A key's cap size in units: `unitWidth` along the row (X), `unitHeight` along the column (Y). */
export interface KeyCapUnits {
  unitWidth: number;
  unitHeight: number;
}

/**
 * THE cap size of a key, the one the drawn key, its keep-out body and every solve that boxes it read: the key's own
 * pick in the app (`KeyOverride.unitWidth` / `unitHeight`, the part picker's cap size), else the board file's, where
 * an absent figure is 1 (the file omits a 1u size).
 */
export function keyCapUnitsOf(
  key: Pick<LykillSwitch, 'unitWidth' | 'unitHeight'>, own: Pick<KeyOverride, 'unitWidth' | 'unitHeight'> | undefined,
): KeyCapUnits {
  return { unitWidth: own?.unitWidth ?? key.unitWidth ?? 1, unitHeight: own?.unitHeight ?? key.unitHeight ?? 1 };
}

interface KeepOutBoxOpts {
  /** Stack-datum lift: the switch
   * flange rides `liftMm` above the node origin on a standard-PCB board, and
   * the whole body with it. 0 is the hand-wired stack. */
  liftMm: number;
  /** The key's yaw about board Z (`KeyNode.rotation[2]`). */
  rotZRad: number;
  /** Keycap width in units (`KeyNode.unitWidth`); widens the CAP's X terms
   * only. */
  unitWidth: number;
  /** Keycap height in units (`KeyNode.unitHeight`, the Prebuilt 1.5-tall
   * thumb pair); widens the CAP's Y terms only. */
  unitHeight: number;
  /** The resolved selection (`resolveKeepOutSpec`). */
  spec: Readonly<KeepOutSpec>;
}

/**
 * THE body-construction function: the keep-out body of a
 * key seated at `seat` with pitch `rotXRad` and roll `rotYRad` -- the base
 * prism plus `KEEPOUT_CAP_SLAB_COUNT` cap slabs. Every collision surface in
 * the app calls this and nothing else.
 */
export function buildKeepOutBox(
  seat: Vec3,
  rotXRad: number,
  rotYRad: number,
  opts: KeepOutBoxOpts,
): KeyBody {
  const { spec, unitWidth, unitHeight } = opts;
  const axes = keyAxes(rotXRad, rotYRad, opts.rotZRad);
  const slab = (z0: number, z1: number, widthXMm: number, lengthYMm: number): KeyBodyObb => {
    const midZ = opts.liftMm + (z0 + z1) / 2;
    return {
      name: 'keepOut',
      centre: [
        seat[0] + axes[2][0] * midZ,
        seat[1] + axes[2][1] * midZ,
        seat[2] + axes[2][2] * midZ,
      ],
      axes,
      halfExtents: [widthXMm / 2, lengthYMm / 2, (z1 - z0) / 2],
    };
  };
  const slabs: KeyBodyObb[] = [
    slab(spec.bottomZMm, spec.capSkirtZMm, spec.hardwareWidthXMm, spec.hardwareLengthYMm),
  ];
  const n = KEEPOUT_CAP_SLAB_COUNT;
  const capHeightMm = spec.capTopZMm - spec.capSkirtZMm;
  // The cap at its true size per axis (`capSpanMm`): skirt and top each grow by one pitch per unit over 1.
  const skirtXMm = capSpanMm(spec.capWidthMm, spec.pitchXMm, unitWidth);
  const skirtYMm = capSpanMm(spec.capLengthMm, spec.pitchYMm, unitHeight);
  // The cap swept to full press: the skirt's full size reaches down from the skirt datum by the switch's travel.
  slabs.push(slab(spec.capSkirtZMm - spec.travelMm, spec.capSkirtZMm, skirtXMm, skirtYMm));
  // The taper to the top is the X figure's; the Y skirt tapers by the same amount.
  const taperMm = spec.capWidthMm - spec.capTopWidthMm;
  for (let k = 0; k < n; k++) {
    const z0 = spec.capSkirtZMm + (capHeightMm * k) / n;
    // The last slab also carries any above-cap margin.
    const z1 = k === n - 1 ? spec.topZMm : spec.capSkirtZMm + (capHeightMm * (k + 1)) / n;
    slabs.push(slab(z0, z1, skirtXMm - (taperMm * k) / n, skirtYMm - (taperMm * k) / n));
  }
  return { name: 'keepOut', slabs };
}

/** The same body rigidly translated by `delta` (board frame): every slab
 * moves by its centre alone. */
export function translateKeyBody(body: KeyBody, delta: Vec3): KeyBody {
  return {
    ...body,
    slabs: body.slabs.map((s) => ({
      ...s,
      centre: [s.centre[0] + delta[0], s.centre[1] + delta[1], s.centre[2] + delta[2]] as Vec3,
    })),
  };
}

/** The board-frame centre of a body's top face (its top slab's local +Z
 * face). For a keep-out body this is the cap top above the key's centre --
 * the datum the thumb-height constraint reads. */
export function boxTopCentre(body: CollisionBody): Vec3 {
  const slabs = bodySlabs(body);
  const top = slabs[slabs.length - 1];
  const h = top.halfExtents[2];
  return [
    top.centre[0] + top.axes[2][0] * h,
    top.centre[1] + top.axes[2][1] * h,
    top.centre[2] + top.axes[2][2] * h,
  ];
}

/** Axis-aligned bounds of one or more bodies, for a cheap broad-phase gate. */
export function bodiesAabb(bodies: ReadonlyArray<CollisionBody>): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const body of bodies) {
    for (const box of bodySlabs(body)) {
      for (let axis = 0; axis < 3; axis++) {
        const radius = box.halfExtents[0] * Math.abs(box.axes[0][axis])
          + box.halfExtents[1] * Math.abs(box.axes[1][axis])
          + box.halfExtents[2] * Math.abs(box.axes[2][axis]);
        min[axis] = Math.min(min[axis], box.centre[axis] - radius);
        max[axis] = Math.max(max[axis], box.centre[axis] + radius);
      }
    }
  }
  return { min, max };
}

/** Do two bounds come within `slackMm` of each other? */
export function aabbsWithin(
  a: { min: Vec3; max: Vec3 }, b: { min: Vec3; max: Vec3 }, slackMm: number,
): boolean {
  for (let axis = 0; axis < 3; axis++) {
    if (a.min[axis] - slackMm > b.max[axis]) return false;
    if (b.min[axis] - slackMm > a.max[axis]) return false;
  }
  return true;
}

/** The candidate axes of one pair of box frames, three numbers each (`satAxesOf`), and how many there are. */
const SAT_AXES = new Float64Array(45);
let satAxisCount = 0;
/** Each candidate axis's projection on each box frame's three axes, unsigned: `|u_i . axis|`, three per axis for
 * frame A and three for frame B. A box's half-width on an axis is these weighted by its half-extents. */
const SAT_PROJ_A = new Float64Array(45);
const SAT_PROJ_B = new Float64Array(45);

/**
 * The 15 candidate axes of the Separating Axis Theorem for two box frames `A` and `B` (6 face normals, then the 9
 * edge-edge crosses, those whose cross is not degenerate, normalised), into `SAT_AXES`, with each axis's projections
 * on both frames into `SAT_PROJ_A` and `SAT_PROJ_B`. They depend on the frames alone, never on a box's place or size,
 * so the boxes of two bodies that each share one frame (a key's slabs) take them once.
 */
function satAxesOf(A: readonly [Vec3, Vec3, Vec3], B: readonly [Vec3, Vec3, Vec3]): void {
  let n = 0;
  for (const u of A) { SAT_AXES[n++] = u[0]; SAT_AXES[n++] = u[1]; SAT_AXES[n++] = u[2]; }
  for (const u of B) { SAT_AXES[n++] = u[0]; SAT_AXES[n++] = u[1]; SAT_AXES[n++] = u[2]; }
  for (const u of A) {
    for (const v of B) {
      const c0 = u[1] * v[2] - u[2] * v[1];
      const c1 = u[2] * v[0] - u[0] * v[2];
      const c2 = u[0] * v[1] - u[1] * v[0];
      const len = Math.hypot(c0, c1, c2);
      if (len > 1e-6) { SAT_AXES[n++] = c0 / len; SAT_AXES[n++] = c1 / len; SAT_AXES[n++] = c2 / len; }
    }
  }
  satAxisCount = n / 3;
  for (let i = 0; i < n; i += 3) {
    const x = SAT_AXES[i], y = SAT_AXES[i + 1], z = SAT_AXES[i + 2];
    for (let k = 0; k < 3; k++) {
      SAT_PROJ_A[i + k] = Math.abs(A[k][0] * x + A[k][1] * y + A[k][2] * z);
      SAT_PROJ_B[i + k] = Math.abs(B[k][0] * x + B[k][1] * y + B[k][2] * z);
    }
  }
}

/**
 * Signed separation of two oriented boxes (mm), by the Separating Axis
 * Theorem over the candidate axes of their frames (`satAxesOf`, taken before the call):
 *
 * - `> 0`: the boxes are apart. The value is the largest gap any single
 *   candidate axis witnesses, which is a LOWER bound on the true Euclidean
 *   distance (an exact vertex-vertex configuration can be further apart than
 *   any of the 15 axes shows). A lower bound is the safe direction for a
 *   clearance solve: it can only ask for more room, never less.
 * - `<= 0`: the boxes overlap, and `-value` is the penetration depth (the
 *   smallest translation along a candidate axis that separates them).
 *
 * The value is a largest over the axes, so once it reaches `beat` (the least found so far over the other box pairs)
 * the walk stops: the rest can only raise it, and a value at `beat` or more never lowers the least.
 *
 * Geometry only; collision surfaces go through `keepOutSeparationMm`, which
 * applies the switch-interface exemption first.
 */
function obbSeparationMm(a: KeyBodyObb, b: KeyBodyObb, beat: number): number {
  const dx = b.centre[0] - a.centre[0], dy = b.centre[1] - a.centre[1], dz = b.centre[2] - a.centre[2];
  const ha = a.halfExtents, hb = b.halfExtents;
  let best = -Infinity;
  for (let i = 0; i < satAxisCount * 3; i += 3) {
    const ra = ha[0] * SAT_PROJ_A[i] + ha[1] * SAT_PROJ_A[i + 1] + ha[2] * SAT_PROJ_A[i + 2];
    const rb = hb[0] * SAT_PROJ_B[i] + hb[1] * SAT_PROJ_B[i + 1] + hb[2] * SAT_PROJ_B[i + 2];
    const separation = Math.abs(dx * SAT_AXES[i] + dy * SAT_AXES[i + 1] + dz * SAT_AXES[i + 2]) - ra - rb;
    if (separation > best) {
      best = separation;
      if (best >= beat) return best;
    }
  }
  return best;
}

/** The one frame every box of `boxes` shares, or null when they do not share one (compared by identity: a key's slabs
 * are built on one frame, `buildKeepOutBox`). */
function sharedFrameOf(boxes: ReadonlyArray<KeyBodyObb>): KeyBodyObb['axes'] | null {
  const frame = boxes[0].axes;
  for (let i = 1; i < boxes.length; i++) if (boxes[i].axes !== frame) return null;
  return frame;
}

/**
 * THE pairwise collision test: the minimum SAT separation
 * over every slab pair of the two bodies, or `Infinity` when either carries
 * `interfacesWithSwitch` -- the switch-interface exemption, read off the body
 * and nowhere else. Every collision surface measures a pair through this
 * function. The candidate axes are taken once for the two bodies when each body's slabs share one frame, else for each
 * slab pair.
 */
export function keepOutSeparationMm(a: CollisionBody, b: CollisionBody): number {
  if (a.interfacesWithSwitch === true || b.interfacesWithSwitch === true) return Infinity;
  const slabsA = bodySlabs(a), slabsB = bodySlabs(b);
  const frameA = sharedFrameOf(slabsA), frameB = sharedFrameOf(slabsB);
  const shared = frameA !== null && frameB !== null;
  if (shared) satAxesOf(frameA, frameB);
  let best = Infinity;
  for (const sa of slabsA) {
    for (const sb of slabsB) {
      if (!shared) satAxesOf(sa.axes, sb.axes);
      const separation = obbSeparationMm(sa, sb, best);
      if (separation < best) best = separation;
    }
  }
  return best;
}
