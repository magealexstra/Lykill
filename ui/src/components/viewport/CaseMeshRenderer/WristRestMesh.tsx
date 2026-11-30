/**
 * WristRestMesh.tsx -- one half's wrist rest: built on the half's rest worker (`WristRestWorker.client.ts`) from the
 * store's fields, the board's pose (mirrored on the right half) and the settled case's contour and floor, bound to the
 * export gate as the half's `wrist_rest`, and drawn in its texture. The vault's and the weight bars' figures are
 * published for the card and the export (`publishWristRestVaultFigures`, `publishWristRestWeightFigures`); a weight
 * bar the rest is too low to hold is said in the collisions bar.
 *
 * A rest that failed to build is drawn as its raw surface in the fault colour (`--key-deficit`), and the export gate
 * withholds it, which names it in the collisions bar with the reason. It is built again at the next change of what it
 * is built from. The same holds for a rest of a pair (`pair`) that overlaps the other in plan: each is drawn in the
 * fault colour and withheld, and the verdict follows the two builds as they change.
 *
 * A press on the drawn rest selects it (`selectWristRest`), on either half; the one selection gizmo then moves and
 * turns it (`SelectionGizmo.restView.tsx`), and where it stands before its pose is published for that gizmo
 * (`WristRestPivot.ts`).
 *
 * The rest is its own stage: it rebuilds on its own fields, its pose, the case's contour and floor, and nothing else,
 * and no stage of the case reads it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { wristRestFieldsOf, wristRestParamsOf, type WristRestBuild } from './WristRestSolid';
import { WRIST_REST_NO_POSE, wristRestPoseFor, type WristRestStartShift } from './WristRestPlan';
import { useBodyBuild, useBodyGate, type BodyLaneTarget } from './BodyLane.hook';
import { requestWristRest } from './WristRestWorker.client';
import type { WristRestJobInput } from './WristRestWorker.protocol';
import { caseFrontHeightMm as caseFrontHeightOf, useGeometryStore } from '@/stores/geometryStore';
import type { DisplayedPlateSide } from '../shell/shellExport';
import type { ThreeEvent } from '@react-three/fiber';
import { armDirectDrag } from '../SelectionGizmo/SelectionGizmo.directDrag';
import { publishWristRestOutline, publishWristRestPlace, restOutlinesOverlap, useWristRestOutline } from './WristRestPivot';
import { WRIST_REST_NO_FOLLOW, wristRestFollow } from './WristRestFollow';
import { publishWristRestVaultFigures } from './WristRestVault';
import { publishWristRestWeightFigures, wristRestWeightLowCorners } from './WristRestWeights';
import { setBuildFailures, weightPocketOmittedLine } from '../validation/caseFailures';
import { readGraphToken } from '../caseMaterials.tokens';
import { wristRestLabel } from './WristRestMesh.label';

export interface WristRestMeshProps {
  /** The half this rest belongs to: the key its export file carries. */
  side: DisplayedPlateSide;
  /** The case's walls' bottom outer loop the rest is built from; absent while the half has handed over none. */
  footprint: ReadonlyArray<{ x: number; y: number }> | undefined;
  floorDatumZ: number;
  material: THREE.Material;
  /** The rest exists (`wristRestEnabled`). It is built, and bound to the export gate, whether or not
   * it is drawn. */
  isEnabled: boolean;
  /** The Rest layer is on: display only, it never decides what is exported. */
  isVisible: boolean;
  /** This rest is one of the two of a one-body board: the left slot's starts under the case's left half and the right
   * slot's under its right, both on the one pose (the right slot's mirrored), each named in the bar if they overlap. */
  pair?: boolean;
}

/** The rest on its worker: its build is drawn as its surface even where it failed (in the fault colour). */
const REST_BODY: BodyLaneTarget<WristRestJobInput, WristRestBuild> = {
  request: requestWristRest,
  geometryOf: (build) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(build.positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  },
  component: 'wrist_rest',
  buildingSlot: 'wristRestBuilding',
  buildingKind: 'wrist_rest_building',
  labelOf: wristRestLabel,
  failureDrawsTriangles: true,
};

export const WristRestMesh: React.FC<WristRestMeshProps> = ({
  side,
  footprint,
  floorDatumZ,
  material,
  isEnabled,
  isVisible,
  pair = false,
}) => {
  const startShift: WristRestStartShift = pair ? (side === 'left' ? -1 : 1) : 0;
  const fields = useKeyboardStore(useShallow(wristRestFieldsOf));
  const storedPose = useKeyboardStore((s) => s.wristRestPose);
  const params = useMemo(() => wristRestParamsOf(fields), [fields]);
  const pose = useMemo(() => wristRestPoseFor(side, storedPose ?? WRIST_REST_NO_POSE), [side, storedPose]);

  // The rest is built whenever it exists (enabled) and the case has handed over its contour (and, for a Slope that
  // follows the case, its front height or its settled build), drawn or hidden: the
  // export reads this same mesh. `input` is what the rest is built from now; a build answers one `input`, and until
  // the answer for the current one arrives the rest is `building`.
  // One height for the board: the left case's front height, or the right's where only it is built.
  const caseFrontHeightMm = useGeometryStore(caseFrontHeightOf);
  // Whether the case has settled: a half is on screen and none is still building. A Slope that follows the case waits
  // for its height, as the rest waits for the contour, while the case may still hand it over (its height is published
  // a moment after its contour); once the case has settled with no height, the rest is built and its failure names it.
  const caseSettled = useGeometryStore((s) => {
    const onScreen = [s.caseShownLeft, s.caseShownRight].filter((h) => h !== null);
    return onScreen.length > 0 && onScreen.every((h) => !h.building);
  });
  const waitsForHeight = !!params.top.slope && params.top.slope.rearHeightMm === undefined && caseFrontHeightMm === null && !caseSettled;
  const input = useMemo<WristRestJobInput | null>(
    () => (isEnabled && footprint && footprint.length >= 3 && !waitsForHeight ? { contour: footprint, floorZ: floorDatumZ, caseFrontHeightMm, params, pose, startShift } : null),
    [isEnabled, footprint, floorDatumZ, caseFrontHeightMm, params, pose, startShift, waitsForHeight],
  );
  const { drawn, shown, current } = useBodyBuild(REST_BODY, side, input, pair);
  const built = current?.build ?? null;

  // Two rests of a pair that overlap in plan are each a fault, as drawn: neither is merged into the other, and each is
  // judged again whenever either is rebuilt. Each publishes the outline it draws for the other to read.
  const otherOutline = useWristRestOutline(side === 'left' ? 'right' : 'left');
  const ownOutline = pair && shown?.build.state === 'built' ? shown.build.outline : null;
  useEffect(() => {
    publishWristRestOutline(side, ownOutline);
    return () => publishWristRestOutline(side, null);
  }, [side, ownOutline]);
  const overlapReason = ownOutline && otherOutline && restOutlinesOverlap(ownOutline, otherOutline)
    ? 'it overlaps the other rest in plan: slide them apart or narrow the rest'
    : null;
  const builtGeo = built?.state === 'built' && overlapReason === null ? current!.geometry : null;

  const faultMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: readGraphToken('--key-deficit'), roughness: 0.8, metalness: 0, side: THREE.DoubleSide }),
    [],
  );
  useEffect(() => () => faultMaterial.dispose(), [faultMaterial]);

  // The export gate: a built rest is bound as this half's `wrist_rest`; one that failed is withheld
  // (the bar names it, and the exports refuse while it stands: the download button is held and the bundle stops on the
  // bar's line), as is one that overlaps its pair; anything else clears both.
  const faultReason = built?.state === 'failed' ? built.reason : overlapReason;
  useBodyGate(REST_BODY, side, drawn, builtGeo, faultReason);

  // Where the rest stands before its pose, for the selection's gizmo: from the last build drawn (it follows the case,
  // never the pose), so the gizmo stays on a rest that failed and on one being rebuilt.
  const pivot = shown?.build.pivot ?? null;
  const placeFloorZ = shown?.input.floorZ ?? null;
  useEffect(() => {
    publishWristRestPlace(side, pivot && placeFloorZ !== null ? { x: pivot[0], y: pivot[1], floorZ: placeFloorZ } : null);
    return () => publishWristRestPlace(side, null);
  }, [side, pivot, placeFloorZ]);

  // A press on the rest selects it, on either half, and arms the direct drag the selection's gizmo takes.
  const onPress = (e: ThreeEvent<PointerEvent>): void => {
    e.stopPropagation();
    const store = useKeyboardStore.getState();
    store.selectWristRest(side);
    store.openEditMenu();
    armDirectDrag(e.nativeEvent, { kind: 'foot', isSelected: () => true, select: () => undefined });
  };

  // The vault's figures as built, for the card's sliders.
  useEffect(() => {
    publishWristRestVaultFigures(side, built?.state === 'built' ? built.vault : null);
    return () => publishWristRestVaultFigures(side, null);
  }, [side, built]);

  // The weight bars' figures as built, for the card and the export's readout, and the end walls too low for one in the bar.
  useEffect(() => {
    const weights = built?.state === 'built' ? built.weights : null;
    publishWristRestWeightFigures(side, weights);
    const low = weights ? wristRestWeightLowCorners(weights) : [];
    setBuildFailures(side, 'wristRestWeights', low.length > 0 ? [weightPocketOmittedLine(side, low)] : []);
    return () => {
      publishWristRestWeightFigures(side, null);
      setBuildFailures(side, 'wristRestWeights', []);
    };
  }, [side, built, pair]);

  // The drawn build stands at the pose it was made for; the mesh is carried by the move from that pose to the pose now,
  // so it follows a drag at once, whatever the build in flight still has to catch up with.
  const follow = useMemo(
    () => (shown && input && shown.build.pivot ? wristRestFollow(shown.build.pivot, shown.input.pose, input.pose) : WRIST_REST_NO_FOLLOW),
    [shown, input],
  );

  if (!shown?.geometry || !isVisible || shown.build.positions.length === 0) {
    return null;
  }

  return (
    <mesh
      geometry={shown.geometry}
      position={[follow.x, follow.y, 0]}
      rotation={[0, 0, follow.rotationZ]}
      material={shown.build.state === 'built' && overlapReason === null ? material : faultMaterial}
      castShadow
      receiveShadow
      onPointerDown={onPress}
    />
  );
};
