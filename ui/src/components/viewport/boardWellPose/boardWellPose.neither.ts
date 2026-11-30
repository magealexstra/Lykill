/**
 * The landing place of the keys that belong to neither the finger matrix nor the thumb cluster, for a key with no
 * place on its hand's anchor yet (`boardWellPose.neitherPlace.ts`: a key made neither since the last Save; the Save
 * writes this landing place as the key's place, and from then on the key rides the anchor and this rule reads nothing
 * for it). Each such key sits flat (no tilt) in the hand's frame, and stays upright to the world through the
 * ergonomics tent and the half's tent (`boardWellPose.tent.ts` `tentPoses`: a thing interacted with outside the board's
 * frame, an encoder knob). A "neither" key is not posed: it stands at its own flat X/Y, and its height is read from the
 * TABLE beside it, never from another "neither" key, so adding, moving or deleting one never moves another.
 *
 * THE TABLE is the box round the hand's placed FINGER keys in the flat layout (each key's footprint at the switch's
 * pitch, turned by its own turn). The thumb keys are never measured against, so a thumb move cannot move a "neither"
 * key. The caller hands the board's own finger keys at 1u, so a finger key added, resized or given its own part cannot
 * either. Nothing keeps a "neither" key and the thumb cluster apart: neither is placed against the other, and the
 * collisions bar reads the pair as it stands. A key's SIDES are the sides of the box it stands beyond: above, below,
 * left, right.
 *
 * THE HEIGHT is the datum Z at which the key's cap top is level with a finger key's top edge:
 *  - Beside one side: that side's level, the middle of the side's keys. Each finger key facing the side (no other
 *    finger key stands beyond it on that side over its centre: the top key of each column for above) gives the height
 *    of the middle of the top edge that faces the side, the mean of the edge's two end corners, which a tilted or
 *    turned key holds at different heights. The side's level is the median of those heights (the mean of the two middle
 *    ones for an even count): the height most of the side's keys stand at, which one steeply leaning outer key does not
 *    lift. The whole side counts, not only the columns the key stands over, which would change as a neighbour is
 *    added. So every key beside a side stands level, and a key farther out keeps the level. A landing place only: the
 *    user moves the key from it.
 *  - Off a corner (beyond two sides): the higher of the two sides' levels, so it clears both.
 *  - A row of keys round a corner steps there: a key beside one side keeps that side's level.
 *  - Inside the box (no side): the facing top edge of the nearest finger key, toward the key.
 *
 * "Top" is the keycap top of the keep-out spec (`capTopZMm` above the stack datum, plus the lift), the same
 * for every key, so the rule compares tops and returns the flat key's datum Z.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { capSpanMm } from '@/data/keyPitch';
import { type PitchMm } from '@/data/keyPitch.footprints';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';

/** A "neither" key: its flat centre. */
interface NeitherKey {
  keyId: string;
  x: number;
  y: number;
}

/** A curved finger key (a matrix key) the rule measures against: its flat seat and its placed pose. */
export interface CurvedKeyRef {
  keyId: string;
  /** Flat centre and in-plane rotation (radians, the pose's own reading of it). */
  x: number;
  y: number;
  rotZRad: number;
  unitWidth: number;
  unitHeight: number;
  /** The placed pose, before the user's own moves. */
  pose: WellPose;
}

interface NeitherHeightInput {
  neither: ReadonlyArray<NeitherKey>;
  curved: ReadonlyArray<CurvedKeyRef>;
  /** Key top above the datum: the keep-out spec's `capTopZMm` plus the stack lift. */
  topZMm: number;
  /** The keycap top's 1u width (`KeepOutSpec.capTopWidthMm`). */
  capTopWidthMm: number;
  /** The switch standard's pitch (`KeepOutSpec.pitchXMm` / `pitchYMm`): a cap over 1u is its 1u top plus one pitch per
   * unit over 1 (`capSpanMm`). */
  capPitch: PitchMm;
  /** The current switch's effective pitch (`effectivePitchMm`): the footprint of a finger key, per axis. */
  pitch: PitchMm;
}

/** A side of the table, as a unit step in the flat frame. */
interface Side {
  sx: number;
  sy: number;
}

const SIDES: ReadonlyArray<Side> = [{ sx: 0, sy: 1 }, { sx: 0, sy: -1 }, { sx: -1, sy: 0 }, { sx: 1, sy: 0 }];

/** Board-frame Z of a point given in a pose's local frame. */
function worldZ(pose: WellPose, local: [number, number, number]): number {
  const p = new THREE.Vector3(...local).applyEuler(new THREE.Euler(...pose.rotation, 'XYZ'));
  return pose.position[2] + p.z;
}

/**
 * The heights of the two end corners of `key`'s top edge that faces the flat point `(x, y)`: the edge of the key's top
 * face the direction to the point leaves through, in the key's own flat frame; its two end corners, placed by the pose.
 */
function facingEdgeCornersZ(key: CurvedKeyRef, x: number, y: number, topZMm: number, capTopWidthMm: number, capPitch: PitchMm): [number, number] {
  const c = Math.cos(-key.rotZRad);
  const s = Math.sin(-key.rotZRad);
  const dx = x - key.x;
  const dy = y - key.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hx = capSpanMm(capTopWidthMm, capPitch.x, key.unitWidth) / 2;
  const hy = capSpanMm(capTopWidthMm, capPitch.y, key.unitHeight) / 2;
  const corners: Array<[number, number, number]> = Math.abs(lx) / hx >= Math.abs(ly) / hy
    ? [[Math.sign(lx || 1) * hx, -hy, topZMm], [Math.sign(lx || 1) * hx, hy, topZMm]]
    : [[-hx, Math.sign(ly || 1) * hy, topZMm], [hx, Math.sign(ly || 1) * hy, topZMm]];
  const [a, b] = corners.map((corner) => worldZ(key.pose, corner));
  return [a, b];
}

/** The highest point of `key`'s top edge that faces the flat point `(x, y)` (`facingEdgeCornersZ`). */
function facingEdgeTopZ(key: CurvedKeyRef, x: number, y: number, topZMm: number, capTopWidthMm: number, capPitch: PitchMm): number {
  return Math.max(...facingEdgeCornersZ(key, x, y, topZMm, capTopWidthMm, capPitch));
}

/** The height of the middle of `key`'s top edge that faces the flat point `(x, y)`: the mean of its two end corners. */
function facingEdgeMidZ(key: CurvedKeyRef, x: number, y: number, topZMm: number, capTopWidthMm: number, capPitch: PitchMm): number {
  const [a, b] = facingEdgeCornersZ(key, x, y, topZMm, capTopWidthMm, capPitch);
  return (a + b) / 2;
}

/** The median of `values` (the mean of the two middle ones for an even count); none: negative infinity. */
function medianOf(values: number[]): number {
  if (values.length === 0) return Number.NEGATIVE_INFINITY;
  const sorted = [...values].sort((p, q) => p - q);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Half the footprint of `key` along the flat X and Y: its size at `pitch`, turned by its own turn. */
function halfExtentOf(key: CurvedKeyRef, pitch: PitchMm): { hx: number; hy: number } {
  const hw = (key.unitWidth * pitch.x) / 2;
  const hh = (key.unitHeight * pitch.y) / 2;
  return {
    hx: Math.abs(Math.cos(key.rotZRad)) * hw + Math.abs(Math.sin(key.rotZRad)) * hh,
    hy: Math.abs(Math.sin(key.rotZRad)) * hw + Math.abs(Math.cos(key.rotZRad)) * hh,
  };
}

/**
 * Each "neither" key's datum Z, from the table beside it (see the file's head). Empty when there is no curved key to
 * measure against (the keys then keep their flat seat).
 */
export function solveNeitherHeights(input: NeitherHeightInput): Map<string, number> {
  const out = new Map<string, number>();
  const { curved, topZMm, capTopWidthMm, capPitch, pitch } = input;
  if (curved.length === 0 || input.neither.length === 0) return out;

  const extents = curved.map((c) => halfExtentOf(c, pitch));
  const box = {
    minX: Math.min(...curved.map((c, i) => c.x - extents[i].hx)), maxX: Math.max(...curved.map((c, i) => c.x + extents[i].hx)),
    minY: Math.min(...curved.map((c, i) => c.y - extents[i].hy)), maxY: Math.max(...curved.map((c, i) => c.y + extents[i].hy)),
  };

  const levelOfSide = (side: Side): number => {
    const heights: number[] = [];
    curved.forEach((c, i) => {
      const faces = !curved.some((other, j) => {
        if (j === i) return false;
        const along = (other.x - c.x) * side.sx + (other.y - c.y) * side.sy;
        const across = Math.abs((c.x - other.x) * side.sy - (c.y - other.y) * side.sx);
        const reach = side.sx !== 0 ? extents[j].hy : extents[j].hx;
        return along > 0 && across < reach;
      });
      if (faces) heights.push(facingEdgeMidZ(c, c.x + side.sx, c.y + side.sy, topZMm, capTopWidthMm, capPitch) - topZMm);
    });
    return medianOf(heights);
  };
  const sideLevels = new Map<Side, number>();
  const levelOf = (side: Side): number => {
    if (!sideLevels.has(side)) sideLevels.set(side, levelOfSide(side));
    return sideLevels.get(side)!;
  };
  const beyond = (side: Side, k: NeitherKey): boolean =>
    side.sx > 0 ? k.x > box.maxX : side.sx < 0 ? k.x < box.minX : side.sy > 0 ? k.y > box.maxY : k.y < box.minY;

  for (const k of input.neither) {
    const sides = SIDES.filter((side) => beyond(side, k));
    if (sides.length > 0) {
      out.set(k.keyId, Math.max(...sides.map(levelOf)));
      continue;
    }
    let nearest = curved[0];
    let nearestMm = Number.POSITIVE_INFINITY;
    for (const c of curved) {
      const d = Math.hypot(c.x - k.x, c.y - k.y);
      if (d < nearestMm) { nearestMm = d; nearest = c; }
    }
    out.set(k.keyId, facingEdgeTopZ(nearest, k.x, k.y, topZMm, capTopWidthMm, capPitch) - topZMm);
  }
  return out;
}
