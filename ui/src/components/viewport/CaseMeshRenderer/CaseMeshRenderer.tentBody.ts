/**
 * CaseMeshRenderer.tentBody -- one flat half's tenting wedge, built after the whole half, on the half's wedge worker.
 *
 * The wedge (`enclosure/tentBody`: a ring under the case's bottom outline with a lip round it and four pads at the
 * ring's bottom) is made from the walls' bottom outer contour, the height of the wall's foot (the walls' lowest
 * point), the tent and the tilt, the ring's floor (the card's Wedge Floor raised to clear the tallest leg,
 * `tentRingFloorMm`) and the legs' plan the ring is cut round (`legColumnsOf`), both from the feet the half's
 * baseplate is built with, and the project's one bump-on cut the pads take (`bumponPocketOf`). The angles are the ones
 * the flat side acts on (`selectFlatTentDeg`, `selectFlatTiltDeg`); with the wedge off there is no wedge, and with it
 * on at 0 and 0 the ring stands level. None of the half's stages reads either angle, so an angle edit rebuilds this
 * wedge and nothing of the case; the bump-on cut rebuilds it with the baseplate.
 *
 * The build runs on the half's wedge worker (`TentBodyWorker.client.ts`), never on the main thread. A job is made
 * whenever the wedge's inputs change and answers one `input`; until the answer for the current one arrives the wedge
 * is `building`: the build before it stays drawn, the bar carries a caution (`tenting_wedge_building`) and the export
 * has no wedge bound. A built wedge is bound to the export gate as its own body (`tenting_wedge`), the very mesh
 * drawn. A wedge that fails to build is drawn as none and is withheld from the export gate, which names it in the
 * collisions bar with the reason and holds the exports; it is built again at the next change of its inputs. An answer
 * for another board, for a wedge switched off, or after the half left is ignored.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { vertexCountOf } from '../manifold';
import { tentRingFloorMm } from '../enclosure/tentBody';
import { bumponPocketOf, legColumnsOf } from '../enclosure/baseplateGenerator.legs';
import { halfComponentLabel } from './WristRestMesh.label';
import { CASE_COMPONENT_NAME } from '../shell/shellExport/shellExport.componentName';
import { useBodyBuild, useBodyGate, type BodyLaneTarget } from './BodyLane.hook';
import { requestTentBody } from './TentBodyWorker.client';
import type { TentBodyBuild, TentBodyJobInput } from './TentBodyWorker.protocol';
import type { useEnclosureGeometries } from './useEnclosureGeometries';

/** The lowest z a body reaches in the half's frame; `null` when it has no vertex. */
function lowestZOf(body: THREE.BufferGeometry): number | null {
  if (vertexCountOf(body) === 0) return null;
  body.computeBoundingBox();
  return body.boundingBox?.min.z ?? null;
}

/** The wedge's angles a half stands at, degrees, signed: the tent about its long axis and the tilt about its short. */
export interface HalfTent {
  tentDeg: number;
  tiltDeg: number;
}

/** The meshes of a half's wedge: the body, and its bottom's height in the desk frame (the desk it stands the half on). */
export interface TentBodyMeshes {
  body: THREE.BufferGeometry;
  deskZ: number;
}

/** The wedge on its worker: a failed build is drawn as none. The body is hard-edged, with per-face normals. */
const WEDGE_BODY: BodyLaneTarget<TentBodyJobInput, TentBodyBuild> = {
  request: requestTentBody,
  geometryOf: (build) => {
    if (build.state === 'failed') return null;
    const body = new THREE.BufferGeometry();
    body.setAttribute('position', new THREE.BufferAttribute(build.positions, 3));
    body.computeVertexNormals();
    return body;
  },
  component: 'tenting_wedge',
  buildingSlot: 'tentBodyBuilding',
  buildingKind: 'tenting_wedge_building',
  labelOf: (side) => halfComponentLabel(side, CASE_COMPONENT_NAME.tenting_wedge),
  failureDrawsTriangles: false,
};

/** The half's wedge as drawn (`null` with the wedge off, while the case has no footprint or walls, and after a build
 * that failed). The geometries are in the desk frame: draw them under the half's desk rotation. */
export function useHalfTentBody(
  side: 'left' | 'right',
  tent: HalfTent | null,
  geometries: ReturnType<typeof useEnclosureGeometries>,
): TentBodyMeshes | null {
  const { sidewallGeometry, bottomOuterContour } = geometries.enclosure;
  const { feet, legWidthMm } = geometries;
  const wedgeFloorMm = useKeyboardStore((s) => s.wedgeFloorMm);
  const floorMm = useMemo(() => tentRingFloorMm(wedgeFloorMm, feet), [wedgeFloorMm, feet]);
  const legs = useMemo(() => legColumnsOf(feet ?? [], legWidthMm), [feet, legWidthMm]);
  const bumponDiameterMm = useKeyboardStore((s) => s.bumponDiameterMm);
  const bumponDepthMm = useKeyboardStore((s) => s.bumponDepthMm);
  const bumponPocket = useMemo(() => bumponPocketOf({ bumponDiameterMm, bumponDepthMm }), [bumponDiameterMm, bumponDepthMm]);

  // The wall's foot: the walls' lowest point, the plane the case stands on in the ring.
  const bottomZ = useMemo(() => lowestZOf(sidewallGeometry), [sidewallGeometry]);

  // What the wedge is built from now; null where it has nothing to be built from.
  const input = useMemo<TentBodyJobInput | null>(
    () => (!tent || bottomZ === null || bottomOuterContour.length < 3
      ? null
      : { footprint: bottomOuterContour, bottomZ, tentDeg: tent.tentDeg, tiltDeg: tent.tiltDeg, floorMm, legs, bumponPocket, side }),
    [bottomOuterContour, bottomZ, tent, floorMm, legs, bumponPocket, side],
  );
  const { drawn, shown, current } = useBodyBuild(WEDGE_BODY, side, input, side);
  const meshes = useMemo<TentBodyMeshes | null>(
    () => (shown?.geometry && shown.build.state === 'built' ? { body: shown.geometry, deskZ: shown.build.deskZ } : null),
    [shown],
  );

  // The export takes the wedge as built, drawn or not (the walls' layer hides it), and none with the wedge off or while
  // it builds again; one that failed is withheld.
  useBodyGate(WEDGE_BODY, side, drawn, current?.geometry ?? null, current?.build.state === 'failed' ? current.build.reason : null);

  return meshes;
}
