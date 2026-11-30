/**
 * Switch Socket Collar Throat Thickness Verification Engine.
 *
 * Evaluates Euclidean throat distance between adjacent switch socket collars
 * against the minimum structural webbing threshold, `SOCKET_WEB_MIN_MM`, the same for every switch, each key's collar
 * its own switch's. This is the bar's measure of the web on the plate itself, in 3D at the posed collars; the pair
 * check's plan line (`pairwiseBodySolver.ts`) is its read on the socket placeholders in the hand's plan. Both decide a
 * web short by the one reading, `webReadsShort` (to 0.1 mm), and an acceptance of either holds its own quantity.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { KeyNode } from '@/types/keyboardTypes';
import { HalfTransform } from '../assemblyViewerTransforms';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import {
  ThinWebbingWarning,
  ValidationEngineOptions
} from './types';
import { segmentSegmentDistanceSq } from './segmentDistanceAndRecommendation';
import { getSocketCollarWidth } from '@/data/switchGeometry.figures';
import { keepOutSelectionOfKey } from '../boardWellPose/boardWellPose.keySelection';
import type { KeepOutSelection } from '../boardWellPose/boardWellPose.bodies';
import { webReadsShort } from './clearanceReading';

/** The pitch a web short by `deficitMm` asks for, mm: the deficit (at least 0.1) and its 0.2 mm margin, up to the next
 * 0.1. The recommendation's words and the bar's Auto-Fix Spacing read this one figure. */
export function webSpacingNeedMm(deficitMm: number): number {
  return Math.ceil((Math.max(0.1, deficitMm) + 0.2) * 10) / 10;
}

/**
 * Generates actionable parametric recommendation for thin webbing bridges.
 */
function generateThinWebRecommendation(
  keyA: KeyNode,
  keyB: KeyNode,
  throatMm: number,
  minRequiredMm: number,
): { message: string; recommendation: string } {
  const neededAdjustment = webSpacingNeedMm(minRequiredMm - throatMm);
  const labelA = keyA.label || keyA.keyId;
  const labelB = keyB.label || keyB.keyId;

  const message = `Webbing throat between socket '${labelA}' and '${labelB}' is ${throatMm.toFixed(2)}mm (minimum ${minRequiredMm.toFixed(2)}mm required).`;
  const recommendation = `Increase inter-socket pitch by +${neededAdjustment.toFixed(1)}mm or reduce curvature disparity to prevent knife-edge 3D print failure.`;

  return { message, recommendation };
}

/**
 * Evaluates 3D Euclidean throat distance between neighboring switch socket collars.
 * On flat boards and PCB boards (`options.isFlatBoard`) there is no 3D-printed plate webbing
 * to verify, so the check is skipped entirely to avoid spurious thin-web warnings.
 */
export function evaluateSocketCollarsThroat(
  nodes: KeyNode[],
  halfTransform: HalfTransform,
  options: ValidationEngineOptions
): ThinWebbingWarning[] {
  // Flat PCBs solder directly to board -- no plate webbing exists to check
  if (options.isFlatBoard) return [];
  if (nodes.length < 2) return [];

  const warnings: ThinWebbingWarning[] = [];
  // The minimum structural web, one number for every switch: the same one the key solver spaces columns to.
  const minRequiredMm = SOCKET_WEB_MIN_MM;

  // Each key's collar is its own switch's (a key naming a switch of its own, `keepOutSelectionOfKey`), the board's where
  // it names none.
  const boardSelection: KeepOutSelection = { switchType: options.switchType, keycapProfile: options.keycapProfile, useStandardPcb: false };

  // Evaluate 4 top collar corners in world space for each key
  const halfEuler = new THREE.Euler(...halfTransform.rotation, 'XYZ');
  const halfMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...halfTransform.position),
    new THREE.Quaternion().setFromEuler(halfEuler),
    new THREE.Vector3(...halfTransform.scale)
  );

  const socketCollars = nodes.map((node) => {
    const nodeEuler = new THREE.Euler(...node.rotation, 'XYZ');
    const nodeMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...node.position),
      new THREE.Quaternion().setFromEuler(nodeEuler),
      new THREE.Vector3(1, 1, 1)
    );
    const worldMatrix = new THREE.Matrix4().multiplyMatrices(halfMatrix, nodeMatrix);

    const halfCollarW = getSocketCollarWidth(keepOutSelectionOfKey(node, boardSelection).switchType) / 2;
    const cornersLocal = [
      new THREE.Vector3(-halfCollarW, -halfCollarW, 0),
      new THREE.Vector3(halfCollarW, -halfCollarW, 0),
      new THREE.Vector3(halfCollarW, halfCollarW, 0),
      new THREE.Vector3(-halfCollarW, halfCollarW, 0),
    ];
    const cornersWorld = cornersLocal.map((c) => c.clone().applyMatrix4(worldMatrix));
    return { node, cornersWorld };
  });

  // Test neighboring socket pairs
  for (let i = 0; i < socketCollars.length; i++) {
    for (let j = i + 1; j < socketCollars.length; j++) {
      const sockA = socketCollars[i];
      const sockB = socketCollars[j];

      // Quick filter: only test keys in spatial proximity (< 32mm center-to-center)
      const centerA = sockA.node.position;
      const centerB = sockB.node.position;
      const distCentersSq =
        (centerA[0] - centerB[0]) ** 2 +
        (centerA[1] - centerB[1]) ** 2 +
        (centerA[2] - centerB[2]) ** 2;

      if (distCentersSq > 32 * 32) continue;

      // Compute shortest Euclidean distance between collar perimeter segments
      let minDistanceSq = Infinity;
      const edgesA = [
        [sockA.cornersWorld[0], sockA.cornersWorld[1]],
        [sockA.cornersWorld[1], sockA.cornersWorld[2]],
        [sockA.cornersWorld[2], sockA.cornersWorld[3]],
        [sockA.cornersWorld[3], sockA.cornersWorld[0]],
      ];
      const edgesB = [
        [sockB.cornersWorld[0], sockB.cornersWorld[1]],
        [sockB.cornersWorld[1], sockB.cornersWorld[2]],
        [sockB.cornersWorld[2], sockB.cornersWorld[3]],
        [sockB.cornersWorld[3], sockB.cornersWorld[0]],
      ];

      for (let eAIdx = 0; eAIdx < 4; eAIdx++) {
        for (let eBIdx = 0; eBIdx < 4; eBIdx++) {
          const dSq = segmentSegmentDistanceSq(
            edgesA[eAIdx][0],
            edgesA[eAIdx][1],
            edgesB[eBIdx][0],
            edgesB[eBIdx][1]
          );
          if (dSq < minDistanceSq) minDistanceSq = dSq;
        }
      }

      const throatDistance = Math.sqrt(minDistanceSq);

      if (webReadsShort(throatDistance)) {
        const deficitMm = minRequiredMm - throatDistance;
        let bridgeType: ThinWebbingWarning['bridgeType'] = 'corner';
        if (sockA.node.isThumb || sockB.node.isThumb) {
          bridgeType = 'tray_to_thumb';
        } else if (sockA.node.col === sockB.node.col) {
          bridgeType = 'column';
        } else if (sockA.node.row === sockB.node.row) {
          bridgeType = 'row';
        }

        const { message, recommendation } = generateThinWebRecommendation(
          sockA.node,
          sockB.node,
          throatDistance,
          minRequiredMm,
        );

        warnings.push({
          keyIdA: sockA.node.keyId,
          keyIdB: sockB.node.keyId,
          labelA: sockA.node.label || sockA.node.keyId,
          labelB: sockB.node.label || sockB.node.keyId,
          side: sockA.node.side,
          throatThicknessMm: throatDistance,
          minRequiredMm,
          deficitMm,
          bridgeType,
          message,
          recommendation,
        });
      }
    }
  }

  return warnings;
}
