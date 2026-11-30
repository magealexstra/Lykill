/**
 * Two helpers the pairwise solvers share: the shortest distance between two 3D segments (the throat check's bridge
 * measure) and the recommendation text for a keycap pair that collides or clears by too little.
 */

import * as THREE from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import { keyNodeCol, keyNodeRow } from '@/data/keyNodeGrid';
import type { ValidationEngineOptions } from './types';

/** Squared distance from a point to a segment. */
function pointSegmentDistanceSq(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3
): number {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ap = new THREE.Vector3().subVectors(p, a);
  const abLenSq = ab.lengthSq();
  if (abLenSq < 1e-8) return ap.lengthSq();
  const t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
  const proj = a.clone().addScaledVector(ab, t);
  return p.distanceToSquared(proj);
}

/** Squared shortest distance between two 3D segments. */
export function segmentSegmentDistanceSq(
  a1: THREE.Vector3,
  a2: THREE.Vector3,
  b1: THREE.Vector3,
  b2: THREE.Vector3
): number {
  const d1 = new THREE.Vector3().subVectors(a2, a1);
  const d2 = new THREE.Vector3().subVectors(b2, b1);
  const r = new THREE.Vector3().subVectors(a1, b1);

  const a = d1.lengthSq();
  const e = d2.lengthSq();
  const f = d2.dot(r);

  if (a <= 1e-8 && e <= 1e-8) return r.lengthSq();
  if (a <= 1e-8) return pointSegmentDistanceSq(a1, b1, b2);
  if (e <= 1e-8) return pointSegmentDistanceSq(b1, a1, a2);

  const c = d1.dot(r);
  const b = d1.dot(d2);
  const denom = a * e - b * b;

  let s = Math.abs(denom) > 1e-8 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0.0;
  let t = (b * s + f) / e;
  if (t < 0.0) {
    t = 0.0;
    s = Math.max(0, Math.min(1, -c / a));
  } else if (t > 1.0) {
    t = 1.0;
    s = Math.max(0, Math.min(1, (b - c) / a));
  }

  const pA = a1.clone().addScaledVector(d1, s);
  const pB = b1.clone().addScaledVector(d2, t);
  return pA.distanceToSquared(pB);
}

/** The spacing a keycap pair short by `deficitMm` asks for, mm: the deficit and its 0.3 mm margin, up to the next 0.1,
 * at least 0.5. The recommendation's words and the bar's Auto-Fix Spacing read this one figure. */
export function pairSpacingNeedMm(deficitMm: number): number {
  return Math.max(0.5, Math.ceil((deficitMm + 0.3) * 10) / 10);
}

/** The parametric fix for a keycap pair that overlaps, or clears by too little, by `deficitMm`. */
export function generateClearanceRecommendation(
  keyA: KeyNode,
  keyB: KeyNode,
  deficitMm: number,
  options: ValidationEngineOptions
): string {
  const isThumbPair = keyA.isThumb || keyB.isThumb;
  const colA = keyNodeCol(keyA);
  const rowA = keyNodeRow(keyA);
  const colB = keyNodeCol(keyB);
  const rowB = keyNodeRow(keyB);

  const currentColSpacing = options.columnSpacing;
  const currentRowSpacing = options.rowSpacing;

  const neededColAdjustment = pairSpacingNeedMm(deficitMm);
  const neededRowAdjustment = neededColAdjustment;

  if (isThumbPair) {
    return `Increase thumb cluster offset X by +${neededColAdjustment.toFixed(1)}mm or offset Y by +${neededRowAdjustment.toFixed(1)}mm to clear finger well.`;
  }

  if (colA === colB) {
    return `Increase row spacing from ${currentRowSpacing.toFixed(1)}mm to ${(currentRowSpacing + neededRowAdjustment).toFixed(1)}mm (+${neededRowAdjustment.toFixed(1)}mm) or reduce row curvature.`;
  }

  if (rowA === rowB) {
    return `Increase column spacing from ${currentColSpacing.toFixed(1)}mm to ${(currentColSpacing + neededColAdjustment).toFixed(1)}mm (+${neededColAdjustment.toFixed(1)}mm) or adjust column stagger by +1.5mm.`;
  }

  return `Increase column spacing by +${(neededColAdjustment * 0.7).toFixed(1)}mm and row spacing by +${(neededRowAdjustment * 0.7).toFixed(1)}mm.`;
}
