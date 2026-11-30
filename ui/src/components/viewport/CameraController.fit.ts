/**
 * The camera's one fit: the camera stands on `FIT_DIRECTION` at the distance that fits what the scene shows, and the
 * orbit target is the middle of it. `CameraController` calls it on every board open and on the RESET preset; nothing
 * is stored per board. `measureShown` reads what is shown (a content group's drawn geometry, in world space) and
 * `fitCameraToBox` places the camera.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { RefObject } from 'react';
import { invalidate } from '@react-three/fiber';
import { Box3, Line, MathUtils, Mesh, PerspectiveCamera, Points, Sphere, Vector3, type Camera, type Object3D } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

/**
 * From the orbit target toward the camera, the unit vector of (-5.71, -286.66, 425.46): a framing of the
 * dactyl, read through the dev API (camera position less target). Almost straight in front, 34 degrees off vertical.
 */
const FIT_DIRECTION: Readonly<Vector3> = new Vector3(-5.71, -286.66, 425.46).normalize();

/** The distance that fits the shown board's sphere, times this: the walls and baseplate still to build on a fresh open, and air round the board. */
const FIT_MARGIN = 1.25;

/** How far past the fit distance the orbit may zoom out: the controls' max distance is raised to this times the fit when the fit is beyond it. */
const ZOOM_OUT_ROOM = 1.5;

/** The `userData` a group wears to be left out of the measure (a helper drawn inside the content: markers, ghosts). */
export const FIT_EXCLUDED = { fitExcluded: true } as const;

/** What a scene hands the camera to fit: the group that holds the shown content, and the key of the open (null until the board's nodes can be in the scene). */
export interface CameraFit {
  contentRef: RefObject<Object3D | null>;
  /** The open's identity: the fit fires once each time it changes to a value that is not null. */
  openKey: string | null;
}

/** The perspective preset of a scene that hands no content to fit (the craft's): where the camera stood before the fit. */
const UNFITTED_POSITION = new Vector3(0, -300, 260);
const UNFITTED_TARGET = new Vector3(0, 0, 10);

/**
 * The world-space box of what the content group draws: every visible mesh, line and point under it, skipping a
 * subtree that wears `FIT_EXCLUDED` and anything hidden. Empty when nothing is drawn yet.
 */
export function measureShown(root: Object3D): Box3 {
  root.updateWorldMatrix(true, true);
  const box = new Box3();
  const part = new Box3();
  const visit = (object: Object3D): void => {
    const excluded: unknown = object.userData.fitExcluded;
    if (!object.visible || excluded === true) return;
    if (object instanceof Mesh || object instanceof Line || object instanceof Points) {
      const geometry = object.geometry;
      if (geometry.boundingBox === null) geometry.computeBoundingBox();
      if (geometry.boundingBox !== null && !geometry.boundingBox.isEmpty()) {
        box.union(part.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld));
      }
    }
    for (const child of object.children) visit(child);
  };
  visit(root);
  return box;
}

/**
 * Stands the camera on `FIT_DIRECTION` from the box's centre, at `FIT_MARGIN * r / sin(fov_eff / 2)` for r the radius of
 * the box's bounding sphere and fov_eff the smaller of the vertical and the horizontal field; the orbit target is the
 * centre. False, with the camera left where it is, for an empty box or a camera that is not a perspective one.
 */
export function fitCameraToBox(camera: Camera, controls: OrbitControlsImpl, box: Box3): boolean {
  if (box.isEmpty() || !(camera instanceof PerspectiveCamera)) return false;
  const centre = box.getCenter(new Vector3());
  const radius = box.getBoundingSphere(new Sphere()).radius;
  if (radius <= 0) return false;
  const halfVertical = MathUtils.degToRad(camera.fov) / 2;
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
  const distance = (FIT_MARGIN * radius) / Math.sin(Math.min(halfVertical, halfHorizontal));
  // A board far enough to need it takes the far plane and the zoom-out limit with it.
  if (camera.far < 2 * (distance + radius)) {
    camera.far = 2 * (distance + radius);
    camera.updateProjectionMatrix();
  }
  controls.maxDistance = Math.max(controls.maxDistance, distance * ZOOM_OUT_ROOM);
  camera.up.set(0, 0, 1);
  controls.target.copy(centre);
  camera.position.copy(centre).addScaledVector(FIT_DIRECTION, distance);
  controls.update();
  invalidate();
  return true;
}

/** The perspective preset of a scene with no content to fit: the camera's old fixed place. */
export function placeUnfittedPerspective(camera: Camera, controls: OrbitControlsImpl): void {
  camera.position.copy(UNFITTED_POSITION);
  camera.up.set(0, 0, 1);
  controls.target.copy(UNFITTED_TARGET);
}
