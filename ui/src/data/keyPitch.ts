/**
 * keyPitch.ts -- the key pitch a switch standard and a keycap profile take, and a layout board's positions scaled
 * to it.
 *
 * The tables (the one place a pitch is written down):
 *  - `SWITCH_PITCH_MM`, the pitch per switch standard. MX: 19.05 by 19.05 mm, the industry key unit of 0.75 in
 *    (0.75 x 25.4 mm; Cherry's MX layouts and every KLE file are drawn on it). ChocV2: 18 by 17 mm, Kailh's Choc
 *    spacing, the pitch Kailh's own Choc caps (17.5 by 16.5 mm) are made for: 18 mm across, 17 mm along the
 *    column (the chocofi PCB's switches in this repo sit at exactly 18 by 17). ChocV1: the same 18 by 17 (Kailh's
 *    spacing for both Choc generations; the chocofi, josukey and porcupine PCBs are Choc v1 boards). KS33: the MX
 *    19.05 by 19.05 (the Gateron KS-33 sits at MX pitch; its XDA cap is on the MX cap span).
 *  - `KEYCAP_FOOTPRINT_MM`, each keycap profile's 1u footprint at its SKIRT: the XY extent of the vertices of its
 *    1u GLB under `assets/peripherals/keycaps/<profile>/caps/` in a slice 0.5 mm thick at the bottom of the cap
 *    (z within 0.5 mm of the mesh's lowest z; mm, Z-up, no node transform; a 0.05 mm slice gives the same figures),
 *    so a sculpted cap's lean and top overhang do not count. Measured once. A sculpted profile has a 1u file per
 *    row; the widest row is taken and named.
 *  - `MIN_CAP_GAP_MM`, the one floor for the clearance between two caps, 0.5 mm per axis on every standard (one
 *    number, not a gap derived from a profile; each standard's own cap leaves at least this,
 *    XDA 0.95 on MX, Choc 0.55 across and along on ChocV2 and ChocV1, and the MX caps sold for 19.05, Cherry, DSA, SA,
 *    all fit it: 18.55 is the widest skirt MX takes, 17.5 by 16.5 the widest ChocV2 and ChocV1 take).
 *
 * The rule: the effective pitch is, per axis, the LARGER of the standard's pitch and the cap's
 * footprint plus the cap gap floor. A wider cap pushes the pitch out; a narrower one never pulls it in.
 *
 * The scale: a layout board's file positions are at the pitch of the switch it names, else the one its key
 * pitch reads as (`nativeSwitchOf`; the standard's own pitch). `pitchScaleOf` is the effective pitch over that, per axis, ONLY when the project's
 * "Remap to switch pitch" toggle is on (a switch change swaps the socket, the switch and the cap and moves nothing;
 * the scaling is the opt-in); `{1, 1}` with it off, for a PCB-tier board and for a board whose file sets the pose (a
 * stored 3D pose). `withPitchScaledBoard` lays it on: a matrix switch about the
 * body's own origin, a thumb cluster in its own frame. Pure: no store; the clusters are read off the assignment of the
 * board it is handed, so the caller hands the shown board (`withShownAssignment`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard, type LykillHand, type LykillSwitch } from '@/types/lykillBoard';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { nativeSwitchOf } from './boardSwitchStandard';
import { KEY_PARTS } from './partCatalog';
import { seatedBoardOf } from '@/types/lykillBoard.welled';
import { type PitchMm, KEYCAP_FOOTPRINT_MM } from './keyPitch.footprints';
import type { LykillThumbShape, LykillThumbShapes } from '@/types/lykillBoard.welledLayout';

/** The pitch per switch standard (sources in the header): each standard's folder's `key.pitchMm` (`KEY_PARTS`). */
export const SWITCH_PITCH_MM = Object.fromEntries(
  Object.values(KEY_PARTS).map((part) => [part.id, part.key.pitchMm]),
) as Readonly<Record<SwitchType, PitchMm>>;
const UNIT: PitchMm = { x: 1, y: 1 };

export const isUnitScale = (scale: PitchMm): boolean => scale.x === 1 && scale.y === 1;

/** The standard's pitch. Throws, named, for a standard no switch folder declares. */
export const switchPitchMm = (switchType: SwitchType): PitchMm => {
  const pitch = SWITCH_PITCH_MM[switchType];
  if (!pitch) throw new Error(`switch standard '${switchType}' has no pitch: no switch folder declares it (keyPitch.ts)`);
  return pitch;
};

/**
 * A cap's true size along one axis, mm: its 1u figure (the skirt, or the top) plus one pitch for each unit over 1.
 * The one function the keep-out box (`buildKeepOutBox`) and the cap strike check (`capBoxOf`) both read.
 */
export const capSpanMm = (oneUnitMm: number, pitchMm: number, units: number): number => oneUnitMm + (units - 1) * pitchMm;

/** The one floor for the clearance between two caps, per axis, on every standard. */
export const MIN_CAP_GAP_MM = 0.5;

/** Per axis, the larger of the standard's pitch and the cap's footprint plus the cap gap floor. */
export function effectivePitchMm(switchType: SwitchType, keycapProfile: KeycapProfile | undefined): PitchMm {
  const pitch = switchPitchMm(switchType);
  const cap = keycapProfile ? KEYCAP_FOOTPRINT_MM[keycapProfile] : undefined;
  if (!cap) return pitch;
  return { x: Math.max(pitch.x, cap.x + MIN_CAP_GAP_MM), y: Math.max(pitch.y, cap.y + MIN_CAP_GAP_MM) };
}

/** `to` over `from`, per axis. */
export const pitchRatio = (to: PitchMm, from: PitchMm): PitchMm => ({ x: to.x / from.x, y: to.y / from.y });

/**
 * The scale from a layout board's file positions to the current switch and cap, per axis: the effective pitch over
 * the pitch of `nativeSwitchOf(board)`. `{1, 1}` when `remap` (the "Remap to switch pitch" toggle) is off, for a
 * PCB-tier board (`pcbTier`, `isPcbTierBoard`) and for a board whose file sets the pose (`fileSetsPose`: a stored 3D pose), which never scale.
 */
export function pitchScaleOf(
  board: Pick<LykillBoard, 'hardware' | 'posedBy' | 'switches'> | null | undefined,
  switchType: SwitchType, keycapProfile: KeycapProfile | undefined, pcbTier: boolean, remap: boolean,
): PitchMm {
  if (!remap || !board || pcbTier || fileSetsPose(board)) return UNIT;
  const scale = pitchRatio(effectivePitchMm(switchType, keycapProfile), switchPitchMm(nativeSwitchOf(board)));
  return isUnitScale(scale) ? UNIT : scale;
}

/**
 * The pitch a key is seated and aligned at, the one rule: with the "Remap to switch pitch"
 * toggle (`remap`) on, the picked switch's pitch; off, the host board's NATIVE pitch (the switch its file names, else
 * the one its key pitch reads as, `nativeSwitchOf`), where the board's own keys sit. No host board: the picked switch's.
 * A new key's seat (`addClusterKey`) and Align and pack (`alignPositions`, `packLine`) all read it.
 */
export const boardPitchMm = (
  host: Pick<LykillBoard, 'hardware' | 'switches'> | null | undefined, switchType: SwitchType, remap: boolean,
): PitchMm => switchPitchMm(remap || !host ? switchType : nativeSwitchOf(host));

/** A thumb cluster: its keys and the primary its frame sits on. */
interface ThumbCluster {
  primaryId: string;
  memberIds: string[];
}

/** A thumb switch's group id, the one place its absence reads: no `thumbGroupId` (or null) is the one ungrouped group. */
function thumbGroupKey(s: LykillSwitch): string {
  return s.thumbGroupId == null ? '' : s.thumbGroupId;
}

/**
 * The board's thumb clusters. An assigned hand's thumbs are one cluster on its primary (the assignment's, else
 * `hardware.primaryThumb`, else its first thumb). A thumb switch no assigned hand holds is grouped by its body
 * and `thumbGroupId`, on `hardware.primaryThumb` of its body when that is one of the group, else the group's first
 * switch in file order.
 */
function thumbClustersOf(board: LykillBoard): ThumbCluster[] {
  const ids = new Set(board.switches.map((s) => s.id));
  const clusters: ThumbCluster[] = [];
  const held = new Set<string>();
  for (const hand of ['left', 'right'] as const satisfies readonly LykillHand[]) {
    const assigned = board.assignment?.hands[hand];
    const memberIds = (assigned?.thumbs ?? []).filter((id) => ids.has(id) && !held.has(id));
    if (memberIds.length === 0) continue;
    const named = [assigned?.primaryThumb, board.hardware.primaryThumb?.[hand]].find((id) => id && memberIds.includes(id));
    clusters.push({ primaryId: named ?? memberIds[0], memberIds });
    memberIds.forEach((id) => held.add(id));
  }
  const groups = new Map<string, LykillSwitch[]>();
  for (const s of board.switches) {
    if (!s.isThumb || held.has(s.id)) continue;
    const key = `${s.side}|${thumbGroupKey(s)}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  for (const members of groups.values()) {
    const declared = board.hardware.primaryThumb?.[members[0].side];
    const primary = members.find((s) => s.id === declared) ?? members[0];
    clusters.push({ primaryId: primary.id, memberIds: members.map((s) => s.id) });
  }
  return clusters;
}

/** `v` (board axes) scaled per axis in a frame turned by `headingRad`: into the frame, scaled there, back out. */
function scaledInFrame(v: { x: number; y: number }, headingRad: number, scale: PitchMm): { x: number; y: number } {
  const c = Math.cos(headingRad);
  const s = Math.sin(headingRad);
  const lx = (c * v.x + s * v.y) * scale.x;
  const ly = (-s * v.x + c * v.y) * scale.y;
  return { x: c * lx - s * ly, y: s * lx + c * ly };
}

/** One hand's welled thumb shape scaled in its own primary's frame (its keys are already in it); z, rotations and tilts kept. */
function scaledThumbShape(shape: LykillThumbShape, scale: PitchMm): LykillThumbShape {
  return {
    ...shape,
    keys: shape.keys.map((k) => ({ ...k, position: [k.position[0] * scale.x, k.position[1] * scale.y, k.position[2]] })),
  };
}

/** `board`'s switches with their flat positions scaled by `scale` (see `withPitchScaledBoard`). */
function scaledSwitchesOf(board: LykillBoard, scale: PitchMm): LykillSwitch[] {
  const byId = new Map(board.switches.map((s) => [s.id, s]));
  const placed = new Map<string, { x: number; y: number }>();
  for (const cluster of thumbClustersOf(board)) {
    const primary = byId.get(cluster.primaryId)!;
    const anchor = { x: primary.x * scale.x, y: primary.y * scale.y };
    const headingRad = (primary.rotationDeg * Math.PI) / 180;
    for (const id of cluster.memberIds) {
      const s = byId.get(id)!;
      const d = scaledInFrame({ x: s.x - primary.x, y: s.y - primary.y }, headingRad, scale);
      placed.set(id, { x: anchor.x + d.x, y: anchor.y + d.y });
    }
  }
  return board.switches.map((s) => {
    const at = placed.get(s.id) ?? { x: s.x * scale.x, y: s.y * scale.y };
    return { ...s, x: at.x, y: at.y };
  });
}

/**
 * `board` with every switch's flat position scaled by `scale`, per axis (the same object at `{1, 1}`). A matrix
 * switch scales about the body's own origin. A thumb cluster scales in its own frame: the primary about the body
 * origin like a matrix key (the cluster's anchor moves with the matrix), every other member at the primary plus
 * its offset from the primary turned into the primary's frame (its `rotationDeg`), scaled there per axis and
 * turned back, so the fan keeps its angles. The welled layout scales with it: its seats by the same
 * rule (the switches at their seats, `seatedBoardOf`), its thumb shape, already in each primary's frame, in that
 * frame. Rotations, unit sizes, z and tilts are kept; the welled `adjustments` are not scaled (they are moves on
 * the solved pose, mm).
 */
export function withPitchScaledBoard(board: LykillBoard, scale: PitchMm): LykillBoard {
  if (isUnitScale(scale)) return board;
  const switches = scaledSwitchesOf(board, scale);
  const welled = board.welled;
  if (!welled) return { ...board, switches };
  const seated = new Map(scaledSwitchesOf(seatedBoardOf(board), scale).map((s) => [s.id, s]));
  const seats = Object.fromEntries(Object.entries(welled.seats).map(([id, seat]) => {
    const at = seated.get(id);
    return [id, at ? { ...seat, x: at.x, y: at.y } : seat];
  }));
  const thumbShape = welled.thumbShape
    ? Object.fromEntries(Object.entries(welled.thumbShape).map(([hand, shape]) => [hand, scaledThumbShape(shape, scale)])) as LykillThumbShapes
    : undefined;
  return { ...board, switches, welled: { ...welled, seats, ...(thumbShape ? { thumbShape } : {}) } };
}
