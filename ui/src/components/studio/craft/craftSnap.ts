/**
 * craftSnap.ts -- SNAP TO SURFACE ON A CRAFT: where a part of a box's panel lands when it is snapped. A ray runs out from
 * the part's face (the face flush in its panel, at its place) into the box, square to its panel; the part moves onto the
 * first panel the ray meets, flush on that panel at the point the ray meets it, and is that panel's part. Where the ray
 * meets no panel (a Panel craft has no other; a part on the top looks down at the baseplate, which is no panel; a part
 * whose ray passes beside every panel), the snap is refused with the reason, and the part stays.
 *
 * IT IS THE KEYBOARD'S SNAP (`mountToWall.snap/`): the panel is read by the keyboard's own reading of the surface a
 * face meets ahead (`surfaceAheadOf`, over the panels' inner faces as triangles in the assembled box), and the part is
 * turned onto it by the keyboard's square (`squareTurnOf`: the least turn that lays its axis, into the box, on the
 * landing panel's, a part snapped to the panel opposite turned half a turn about its own up, so it keeps its up). Its
 * yaw on the landing panel is that turn's, read on that panel's plane.
 *
 * A CORNER PART (`SmidCornerPart`) follows the corner's rule (`craftPanel.corner.ts`): its ray starts where the rule
 * stands it; on a landing panel that meets its corner it stays in that corner, the rule setting its x and its yaw and
 * the ray's point its y; on one that does not, it leaves the corner at the place and yaw the snap gives it, its own
 * (`withPartMovedToPanel`).
 *
 * Coordinates: a panel's own plane (x right and y up seen from outside, z its outward normal, `craftBox.frames.ts`) and
 * the assembled box's world.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { SMID_BOX_FACES, type LykillSmid, type SmidBoxFace, type SmidPart, type SmidPartPlace } from '@/types/lykillSmid';
import { SMID_PANEL_THICKNESS_MM, smidFaceExtentOf } from '@/data/smidLoader.extent';
import { assembledFrameOf } from '@/components/viewport/CraftCanvas/craftBox.frames';
import { craftPartPlaceOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import { squareTurnOf, surfaceAheadOf } from '@/components/viewport/mountToWall/mountToWall.snap';
import type { WallTris } from '@/components/viewport/mountToWall/mountToWall.rays';
import { normalisedYaw, round2 } from './craftPartEdits';

/** The inner faces of a box's panels as the snap's ray reads them: their triangles in the assembled box, and the panel
 * each triangle is of. */
interface PanelSurfaces {
  tris: WallTris;
  panelOf: SmidBoxFace[];
}

/** The inner faces of box `craft`'s panels but `except` (see the header): each panel's rectangle one panel thickness in
 * from its outer face, two triangles looking into the box. */
function panelSurfacesOf(craft: LykillSmid, except: SmidBoxFace): PanelSurfaces {
  const v: number[] = [];
  const t: number[] = [];
  const n: THREE.Vector3[] = [];
  const panelOf: SmidBoxFace[] = [];
  for (const face of SMID_BOX_FACES) {
    if (face === except) continue;
    const frame = assembledFrameOf(craft, face);
    const { xMm, yMm } = smidFaceExtentOf(craft, face);
    const base = v.length / 3;
    for (const [x, y] of [[-xMm / 2, -yMm / 2], [xMm / 2, -yMm / 2], [xMm / 2, yMm / 2], [-xMm / 2, yMm / 2]]) {
      v.push(...new THREE.Vector3(x, y, -SMID_PANEL_THICKNESS_MM).applyMatrix4(frame).toArray());
    }
    const inward = new THREE.Vector3().setFromMatrixColumn(frame, 2).negate().normalize();
    // Each triangle's normal is the panel's inward one: the face looks into the box, at a ray from inside it.
    t.push(base, base + 2, base + 1, base, base + 3, base + 2);
    n.push(inward, inward);
    panelOf.push(face, face);
  }
  return { tris: { v: new Float32Array(v), t, n }, panelOf };
}

/** Where a snapped part lands: the panel and its place there. */
export interface CraftSnapLanding {
  to: SmidBoxFace;
  place: SmidPartPlace;
}

/**
 * SNAP TO SURFACE (see the header) of `part` on panel `face` of `craft`: the panel the ray from its face meets first and
 * the place it lands at there, flush at the ray's point; or why it stays, the ray meeting no panel.
 */
export function craftSnapOf(craft: LykillSmid, face: SmidBoxFace, part: SmidPart): CraftSnapLanding | { refused: string } {
  if (craft.kind !== 'box') return { refused: 'a Panel has no other panel for the ray from its face to meet' };
  const place = craftPartPlaceOf(craft, face, part);
  const from = assembledFrameOf(craft, face);
  const origin = new THREE.Vector3(place.x, place.y, 0).applyMatrix4(from);
  const axis = new THREE.Vector3().setFromMatrixColumn(from, 2).negate().normalize();
  const { lengthMm, widthMm, heightMm } = craft.size;
  const reachMm = Math.hypot(lengthMm, widthMm, heightMm) + 2 * SMID_PANEL_THICKNESS_MM;
  const surfaces = panelSurfacesOf(craft, face);
  const hit = surfaceAheadOf(surfaces.tris, origin, axis, reachMm);
  if (hit === null) {
    return { refused: `the ray from its face into the box meets no panel (from (${place.x.toFixed(1)}, ${place.y.toFixed(1)}) on the ${face} panel, square to it)` };
  }
  const to = surfaces.panelOf[hit.tri];
  const onto = assembledFrameOf(craft, to);
  const at = hit.at.clone().applyMatrix4(onto.clone().invert());
  // The part's own x on its panel, turned by the square onto the landing panel and read on that panel's plane: the turn
  // that lays its axis into the box on the landing panel's (the panel's inner face's normal), the panel's up its up.
  const up = new THREE.Vector3().setFromMatrixColumn(from, 1).normalize();
  const turn = squareTurnOf(axis, hit.normal, up);
  const yaw = THREE.MathUtils.degToRad(place.yawDeg);
  const ownX = new THREE.Vector3().setFromMatrixColumn(from, 0).multiplyScalar(Math.cos(yaw))
    .addScaledVector(new THREE.Vector3().setFromMatrixColumn(from, 1), Math.sin(yaw)).applyQuaternion(turn);
  const yawDeg = THREE.MathUtils.radToDeg(Math.atan2(ownX.dot(new THREE.Vector3().setFromMatrixColumn(onto, 1)), ownX.dot(new THREE.Vector3().setFromMatrixColumn(onto, 0))));
  return { to, place: { x: round2(at.x), y: round2(at.y), yawDeg: round2(normalisedYaw(yawDeg)) } };
}
