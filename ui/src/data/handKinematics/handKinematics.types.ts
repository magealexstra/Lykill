/**
 * Hand kinematics: the data shapes. The four-finger chain's inputs, its per-row curve and the evaluated row, the
 * the thumb chain's inputs, its tip path and its cluster placement, and the whole solve's
 * input and solution. Types only: the maths is in `handKinematics.fingerChain.ts`, `handKinematics.fingerRow.ts`,
 * `handKinematics.thumbChain.ts` and `handKinematics.solve.ts`. This module never imports the store or UI type layer.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

// =============================================================================
// The four fingers: inputs
// =============================================================================

/** The four fingers. Thumb is never a member. */
export type FingerKey = 'pointer' | 'middle' | 'ring' | 'pinky';

/** Kinematic link lengths, joint centre to joint centre, mm. */
export interface FingerSegmentLengthsMm {
  proximal: number; // MCP centre -> PIP centre
  middle: number; // PIP centre -> DIP centre
  distal: number; // DIP centre -> fingertip contact point (bone plus pad)
}

/**
 * Flexion-positive, 0 = straight. Three MEASURED postures, not a rest plus abstract
 * limits: `min` = comfortable open-hand posture (extension-side comfort limit),
 * `rest` = typing posture over the home key, `max` = comfortable curled posture
 * (flexion-side comfort limit). Anatomical ROM is deliberately not represented.
 */
export interface JointPostureDeg {
  min: number;
  rest: number;
  max: number;
}

export interface FingerJointRomDeg {
  mcp: JointPostureDeg;
  pip: JointPostureDeg;
  dip: JointPostureDeg;
}

export interface FingerChainInput {
  finger: FingerKey;
  segments: FingerSegmentLengthsMm;
  rom: FingerJointRomDeg;
}

interface FourFingerKinematicsInput {
  fingers: Record<FingerKey, FingerChainInput>;
}

// =============================================================================
// Resting-tip offsets
// =============================================================================

/**
 * One finger's resting fingertip offset relative to the MIDDLE fingertip, mm.
 * BOARD frame (compass): setbackMm negative = behind the middle tip (-Y);
 * heightMm positive = above the middle tip (+Z). Structurally identical to
 * `RestingTipSet`'s `FingerRestingTipOffset` (`@/types/keyboardTypes`), kept
 * as a separate local type so this module never imports the store/UI type
 * layer. The two interoperate structurally: a `RestingTipSet` value satisfies
 * this shape and vice versa.
 */
interface FingerRestingTipMm {
  setbackMm: number;
  heightMm: number;
  /**
   * Pad-centre-to-pad-centre lateral offset relative to the middle fingertip,
   * mm (left hand: negative toward the pinky). null when unmeasured: there is
   * no cited source for a resting spread, so the well takes the board's own
   * native column pitch for that pair instead of a derived number.
   */
  spreadMm: number | null;
}

/**
 * Per-finger resting-tip offsets, middle-relative, mm. Middle is always the
 * { setbackMm: 0, heightMm: 0 } datum.
 *
 * `thumb`: the thumb's MEASURED resting tip, same shape and frame as a
 * finger's (spread positive toward the board centre on a left hand).
 * Optional: present only when a measured record (or the user's detailed
 * input) carries one. When present, `solveHandKinematics` takes the thumb
 * cluster's in-plane origin from it instead of the FK chain
 * (`ThumbClusterPlacement.originSource`).
 *
 * `thumbSegmentsMm`: the thumb chain's CMC-to-MCP / MCP-to-IP / IP-to-tip
 * lengths from the SAME resolved thumb record the tip came from, scaled so
 * the chain's MCP-to-tip is the profile's `thumbLength`
 * (`resolveEffectiveBiometrics`). Absent when that record has no
 * joint-to-tip row: the chain then splits `thumbLength` by Buryanov ratios.
 * It rides on this set, beside the thumb entry rather than inside it, because
 * this set is what every call site threads from the layering to the solve.
 */
export type RestingTipOffsetsMm = Record<FingerKey, FingerRestingTipMm> & {
  thumb?: FingerRestingTipMm;
  thumbSegmentsMm?: ThumbSegmentLengthsMm;
};

// =============================================================================
// The four fingers: the per-row curve
// =============================================================================

/**
 * Return shape of `evaluateFingerRow` (`handKinematics.fingerRow.ts`).
 * Switch-seat Z and pitch relative to this finger's OWN home key, in the finger's
 * column frame.
 */
export interface FingerRowPose {
  dz: number; // mm, + up
  /** Seat displacement ALONG the column (mm, + far/extension) in the same home-key frame as `dz`. */
  dy: number;
  /** rotX delta to apply with +=. Positive = far rows tilt toward user. */
  dPitchDeg: number;
  s: number; // the row's place on the comfort path; |s| = 1 means at or past the boundary
  beyondComfort: boolean;
  /**
   * This row's own resolved seat, in the finger's planar metacarpal frame
   * ([distal Y, dorsal Z], the frame `restTip` lives in) and its resolved
   * ABSOLUTE pitch (the anatomy's own, never capped). A row is placed by its
   * SEAT chord from the previous row's seat, so the walk
   * (`boardWellPose.rows.ts`) carries the row it just resolved forward as the
   * next step's anchor: these two fields plus `s` are that anchor
   * (`FingerRowAnchor`).
   */
  seat: [number, number];
  pitchRad: number;
}

/**
 * The row a seat-chord step is measured FROM. `evaluateFingerRow` defaults
 * it to the home row (seat = `restTip - hRef * restNormal`, pitch =
 * `restPitchRad`, s = 0); the column walk passes the previous row's own
 * resolved values so consecutive seats sit exactly the native row pitch apart
 * along the arc.
 */
export interface FingerRowAnchor {
  seat: [number, number];
  pitchRad: number;
  s: number;
}

// =============================================================================
// The four fingers: the solved curve
// =============================================================================

/** One finger's solved, continuous fingertip-reach curve, solved once per finger at the store actions. */
export interface FingerReachCurve {
  finger: FingerKey;
  segments: FingerSegmentLengthsMm;
  rom: FingerJointRomDeg;
  /** Rest tip relative to this finger's own MCP centre, metacarpal frame [y, z], mm. */
  restTip: [number, number];
  restNormal: [number, number];
  restPitchRad: number;
  /** The fingertip's chord from rest to the extension boundary, mm: the far clamp-and-ramp's scale. */
  reachExtensionMm: number;
  /**
   * Far-boundary state for the clamp-and-ramp. `boundarySExt` is the comfort
   * parameter the boundary sits at: -1, the measured open-hand posture, where
   * the monotone synergy reaches each joint's `min`. Consumers read "the far
   * end of the path" from the curve rather than hard-coding it.
   */
  boundarySExt: number;
  boundaryTangentExt: [number, number];
}

// =============================================================================
// The thumb: inputs
// =============================================================================

export interface ThumbSegmentLengthsMm {
  metacarpal: number;
  proximal: number;
  distal: number;
}

/** Resting thumb pose while typing. Degrees. The three CMC values are unsourced placeholders. */
export interface ThumbRestPoseDeg {
  cmcFlexion: number; // 1st metacarpal from the 3rd, in the palm plane
  cmcAbduction: number; // 1st metacarpal out of the palm plane (palmar abduction)
  cmcPronation: number; // rotation about the metacarpal axis (pad facing the fingers)
  mcpFlexion: number;
  ipFlexion: number;
}

/** Half-arcs of COMFORTABLE CMC sweep about the rest pose. */
export interface ThumbComfortArcsDeg {
  flexExtHalfArc: number;
  abdAddHalfArc: number;
}

/**
 * The thumb's sweep share law. Per unit of the sweep parameter (the fraction
 * of comfortable range used), how many degrees each joint turns from its rest
 * angle, in the chain's own angle convention (`ThumbRestPoseDeg`), one set per
 * direction. `palmward` is the sweep toward the fingers, under the palm (CMC
 * flexion, MCP and IP flexion); `awayFromPalm` is the sweep out of the palm
 * (CMC extension and palmar abduction). A joint absent from a set does not
 * move that way. Built by `thumbSweepShares` (`handKinematics.thumbChain.ts`)
 * from the ROM table.
 */
export type ThumbJointSharesDeg = Partial<Record<keyof ThumbRestPoseDeg, number>>;

export interface ThumbSweepSharesDeg {
  palmward: ThumbJointSharesDeg;
  awayFromPalm: ThumbJointSharesDeg;
}

/**
 * One half of the thumb tip's path: the tip's forward kinematics as the
 * sweep parameter runs from 0 (the resting tip) outward in one direction,
 * sampled. BOARD frame, LEFT hand, as an offset from the resting tip (the
 * same Rx(pointer datum pitch) conversion the origin uses). Parallel arrays,
 * one entry per sample, the first sample the rest tip.
 *
 * - `sweep`: the sweep parameter (>= 0): 1 = every moving joint at the edge
 *   of its comfortable range in this direction.
 * - `sMm`: arc length of the board-plane projection from the rest tip, mm,
 *   ascending from 0. A thumb row is one horizontal seat plane, so the path
 *   is walked in plan; `zMm` is the tip's own height change along it,
 *   reported and never applied.
 * - `xMm`/`yMm`/`zMm`: the tip's offset from its rest position.
 * - `tangentX`/`tangentY`: unit board-plane tangent, the direction of travel
 *   AWAY from the rest tip.
 * - `curvaturePerMm`: signed board-plane curvature, 1/mm, positive when the
 *   path turns counter-clockwise (seen from above) as it travels away from
 *   the rest tip. The local radius of curvature is its reciprocal.
 */
export interface ThumbTipHalfPath {
  sweep: number[];
  sMm: number[];
  xMm: number[];
  yMm: number[];
  zMm: number[];
  tangentX: number[];
  tangentY: number[];
  curvaturePerMm: number[];
}

/** Both halves of the tip path, meeting at the resting tip. They need not
 * leave it in opposite directions: the two directions move different joints,
 * so the path can turn a corner at rest. */
export interface ThumbTipPath {
  palmward: ThumbTipHalfPath;
  awayFromPalm: ThumbTipHalfPath;
}

export interface ThumbChainInput {
  segments: ThumbSegmentLengthsMm;
  rest: ThumbRestPoseDeg;
  comfort: ThumbComfortArcsDeg;
  /** CMC centre relative to the pointer finger's MCP centre, hand frame [x, y, z], mm. */
  cmcOffsetFromPointerMcp: [number, number, number];
}

export interface HandKinematicsInput {
  fingers: FourFingerKinematicsInput;
  thumb: ThumbChainInput;
  /**
   * Effective per-finger resting-tip offsets, middle-relative: the caller's
   * layered effective set (`resolveEffectiveBiometrics`,
   * `handBiometrics.layering.ts`), threaded by
   * `populateHandKinematicsInputFromBiometrics`. The solve turns it
   * pointer-relative for the well and takes the thumb's measured origin from it.
   */
  restingTipMiddleRelative: RestingTipOffsetsMm;
  /**
   * Where `restingTipMiddleRelative.thumb` came from -- `'measured'` (this
   * profile's own preset record) or `'scaled'` (borrowed from the nearest
   * record that has a thumb and scaled by the thumb ratio). Set by
   * `populateHandKinematicsInputFromBiometrics` from
   * `EffectiveBiometrics.thumbSource` (`handBiometrics.layering.ts`).
   */
  thumbSource: 'measured' | 'scaled';
}

/**
 * The primary thumb key's home on a well, mm, against the pointer home key as the pose places it (its tip offset
 * included), the tent out, in the left hand's frame: `setbackMm` behind it (positive toward the typist), `spreadMm`
 * across it toward the thumb (`resolveThumbHome`: the hand's thumb rest by two ratios).
 */
export interface ThumbHomeMm {
  setbackMm: number;
  spreadMm: number;
}

// =============================================================================
// The thumb: outputs
// =============================================================================

interface ThumbReachModel {
  /**
   * The origin of the thumb cluster relative to the pointer home key, in the
   * pointer datum, and the path the thumb tip traces. Says nothing about what
   * is attached there: a cluster's own key layout is its file's.
   */
  placement: ThumbClusterPlacement;
}

// =============================================================================
// The solution
// =============================================================================

export interface HandKinematicsSolution {
  fingers: Record<FingerKey, FingerReachCurve>;
  thumb: ThumbReachModel;
  /**
   * Per-finger resting-tip Y offset, mm, relative to the POINTER's own resting
   * tip (`middleRelative(F) - middleRelative(pointer)`). Negative = behind the
   * pointer. `restingTipYMm.pointer` is always 0. The well reads it as the
   * per-column Y stagger term (`py += restingTipYMm[finger]`) on the
   * loaded-board path.
   */
  restingTipYMm: Record<FingerKey, number>;
  /**
   * Per-finger resting-tip Z offset, mm, relative to the POINTER's own resting
   * tip, same conversion as `restingTipYMm`. Positive = above the pointer.
   * `restingTipZMm.pointer` is always 0. The well rotates it by the pointer
   * datum pitch for `dz_anchor`.
   */
  restingTipZMm: Record<FingerKey, number>;
  /**
   * Per-finger resting-tip X (spread) offset, mm, relative to the POINTER's own
   * resting tip, same conversion as `restingTipYMm`/`restingTipZMm`.
   * `restingTipXMm.pointer` is always 0. null for a finger whose
   * middle-relative spread (or the pointer's own) is unmeasured: the well
   * takes the board's own native column pitch for that pair instead.
   */
  restingTipXMm: Record<FingerKey, number | null>;
}

// =============================================================================
// The thumb cluster's placement
// =============================================================================

/**
 * Frame notes:
 *
 * - `originX/Y`: the vector, in plan, from the pointer's rest fingertip (which
 *   sits on the pointer HOME key top) to the thumb's rest fingertip, in BOARD
 *   frame (mm): `solveThumbReach` rotates it out of the CMC chain's own hand
 *   frame by the pointer datum pitch (one Rx rotation, done once in the
 *   solve). The well places the PRIMARY key from `home`, not from the origin:
 *   X and Y reach it only as the thumb rest a home fact the profile does not
 *   hold is derived from; the primary's height is the hand's home against the
 *   matrix, so no height of the origin is kept.
 * - The cluster's orientation is not here: a loaded board's thumb layout is
 *   already drawn and oriented in board frame (its own authored x/y/rotZ per
 *   key), and the row reads the tip path's own tangent (`tipPath`).
 */
export interface ThumbClusterPlacement {
  originX: number;
  originY: number;
  /**
   * Where `originX/originY` came from: `'measured'` -- this profile's OWN
   * preset record carries a thumb, and the origin is that tip
   * pointer-relative (thumb minus pointer, spread and setback), the way the
   * four fingers' tips are; `'scaled'` -- the thumb was borrowed from the
   * nearest record that HAS a thumb and rescaled by the thumb ratio
   * (`resolveThumbTipScaleRatio`, `handBiometrics.layering.ts`), for every
   * profile without its own thumb record (`custom` only; every preset carries
   * its own); `'fk'` -- no thumb record exists anywhere, the origin is the
   * CMC chain's forward kinematics, which the collisions bar names
   * (`ThumbClusterClearanceNote.thumbRestUnknown`). `solveHandKinematics` always sets it;
   * `solveThumbReach` alone (the raw chain) leaves it unset, which means
   * `'fk'`.
   */
  originSource?: 'measured' | 'scaled' | 'fk';
  /**
   * The primary thumb key's home on a well (`ThumbHomeMm`): its thumb rest (`originX`, `originY`) by the two ratios
   * (`resolveThumbHome`). `solveHandKinematics` sets it; the
   * raw chain (`solveThumbReach`) has no profile and carries none.
   */
  home: ThumbHomeMm;
  /**
   * The path the thumb tip traces as the chain sweeps from rest, both ways,
   * under the share law (`thumbSweepShares`), carried on the placement so the
   * loaded-board thumb row (`boardWellPose.thumbArc.ts`) walks it from the
   * same object that reaches `assembleThumbCluster`; the path's own tangent
   * at the resting tip gives the row's frame. BOARD frame, LEFT hand, offsets
   * from the resting tip. FK in every case: only its SHAPE is used, anchored
   * on the measured or scaled tip.
   */
  tipPath: ThumbTipPath;
}
