/**
 * mountToWall.corner.ts -- A PART THAT MEETS TWO WALLS: a mount with a second face (`PartMountDeclaration.secondFace`,
 * the Pi 4's back beside its side), read in the band frame of the face chosen as primary (`mountToWall.faceplate.ts`,
 * THE BAND FRAME). Either face may be primary: the end face as the mount declares it, or the second face, the mount
 * then read through a quarter turn about its y (`facedOptionOf`) that carries the second face onto the low-z end, so
 * every reader of the band frame takes the turned option as it takes any other. The other face stands square to the
 * primary one at one end of the band's x (`otherFaceInBand`), with its band, which the wall it meets is cut for.
 *
 * The turn is a file frame's: the mount's GLB stays as it is, and a matrix that carries the GLB into the band frame
 * takes `fileTurn` after it (`facedFileToBandOf`).
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { PartArmDeclaration, PartBoxMm, PartOpeningDeclaration, PartSecondFaceDeclaration } from '@/data/peripheralCatalog.part';
import { mountFaceSign, type WallPartMountSpec } from '@/data/wallParts';
import { fileToBandOf, type FaceplateOption } from './mountToWall.faceplate';

/** Which of a mount's faces is primary, flush in its own wall: its end face, or its second face. */
export type MountFaceChoice = 'end' | 'second';

/** A part's option with the chosen face primary: the option as the band frame reads it, and the turn from the mount's
 * own file frame into the frame that option's mount is declared in (none with the end face primary). */
export interface FacedOption {
  option: FaceplateOption;
  fileTurn: THREE.Matrix4;
  face: MountFaceChoice;
}

/** What the picker calls the mount's face `face`. */
export function mountFaceNameOf(spec: WallPartMountSpec, face: MountFaceChoice): string {
  return face === 'second' ? spec.secondFace?.name ?? 'second' : spec.faceName ?? 'end';
}

/** `box` turned by `turn`: the box round its eight corners turned. */
function turnedBoxOf(box: PartBoxMm, turn: THREE.Matrix4): PartBoxMm {
  const b = new THREE.Box3();
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(turn));
  }
  return { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
}

/** The axis name `axis` is carried to by a quarter turn about y. */
const turnedAxis = (axis: 'x' | 'y' | 'z'): 'x' | 'y' | 'z' => (axis === 'x' ? 'z' : axis === 'z' ? 'x' : 'y');

/** `arm` turned by `turn`, a quarter turn about y. */
function turnedArmOf(arm: PartArmDeclaration, turn: THREE.Matrix4): PartArmDeclaration {
  const n = new THREE.Vector3(...arm.normal).transformDirection(turn).round();
  const c = new THREE.Vector3(...arm.centreMm).applyMatrix4(turn);
  return { ...arm, normal: [n.x, n.y, n.z], centreMm: [c.x, c.y, c.z], rectAxes: [turnedAxis(arm.rectAxes[0]), turnedAxis(arm.rectAxes[1])] };
}

/**
 * `option` with face `face` primary (see the header). With the second face primary the mount is read turned: its box,
 * its keep-out and its arms turned; its band, its openings and its face name the second face's; and its second face the
 * end face, as an x end of the turned frame. A mount with no second face is itself whatever is asked.
 */
export function facedOptionOf(option: FaceplateOption, face: MountFaceChoice): FacedOption {
  const spec = option.mount;
  const second = spec.secondFace;
  if (face === 'end' || second === undefined) return { option, fileTurn: new THREE.Matrix4(), face: 'end' };
  // The quarter turn about y that carries the second face's outward normal onto the low-z end's.
  const turn = new THREE.Matrix4().makeRotationY(second.faceEnd === 'lowX' ? -Math.PI / 2 : Math.PI / 2);
  const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(turn);
  const secondAt = (z: number, y: number): THREE.Vector3 => at(second.band.faceXMm, y, z);
  const endAt = (x: number, y: number): THREE.Vector3 => at(x, y, spec.band.faceZMm);
  const secondCentre = secondAt(second.band.centreMm[0], second.band.centreMm[1]);
  const endCentre = endAt(spec.band.centreMm[0], spec.band.centreMm[1]);
  const endNormal = new THREE.Vector3(0, 0, -mountFaceSign(spec)).transformDirection(turn);
  const onSecond = (o: PartOpeningDeclaration): PartOpeningDeclaration => {
    const c = secondAt(o.centreMm[0], o.centreMm[1]);
    return { ...o, centreMm: [c.x, c.y] };
  };
  const onEnd = (o: PartOpeningDeclaration): PartOpeningDeclaration => {
    const c = endAt(o.centreMm[0], o.centreMm[1]);
    return { ...o, centreMm: [c.z, c.y] };
  };
  const endAsSecond: PartSecondFaceDeclaration = {
    name: mountFaceNameOf(spec, 'end'),
    faceEnd: endNormal.x < 0 ? 'lowX' : 'highX',
    band: {
      widthMm: spec.band.widthMm, heightMm: spec.band.heightMm, depthMm: spec.band.depthMm,
      centreMm: [endCentre.z, endCentre.y], faceXMm: endCentre.x,
    },
    openings: spec.openings.map(onEnd),
  };
  const turned: WallPartMountSpec = {
    ...spec,
    boxMm: turnedBoxOf(spec.boxMm, turn),
    bodyBoxMm: turnedBoxOf(spec.bodyBoxMm, turn),
    band: {
      widthMm: second.band.widthMm, heightMm: second.band.heightMm, depthMm: second.band.depthMm,
      centreMm: [secondCentre.x, secondCentre.y], faceZMm: secondCentre.z,
    },
    arms: spec.arms.map((a) => turnedArmOf(a, turn)),
    openings: second.openings.map(onSecond),
    faceName: second.name,
    secondFace: endAsSecond,
  };
  // The turned frame's end face is its low z.
  delete turned.faceEnd;
  return { option: { ...option, mount: turned }, fileTurn: turn, face: 'second' };
}

/** The matrix that carries the mount's GLB, as it is, into the band frame of `faced`. */
export const facedFileToBandOf = (faced: FacedOption): THREE.Matrix4 => fileToBandOf(faced.option.mount).multiply(faced.fileTurn);

/** The other face of a faced mount in its band frame: the x of its plane (its sign the end of the band it stands at,
 * the way it looks), and its band's four corners on that plane; null for a mount with one face. */
export function otherFaceInBand(faced: FacedOption): { xMm: number; corners: THREE.Vector3[] } | null {
  const spec = faced.option.mount;
  const other = spec.secondFace;
  if (other === undefined) return null;
  const toBand = fileToBandOf(spec);
  const [cz, cy] = other.band.centreMm;
  const w = other.band.widthMm / 2;
  const h = other.band.heightMm / 2;
  const corners = [[-w, -h], [w, -h], [w, h], [-w, h]]
    .map(([dz, dy]) => new THREE.Vector3(other.band.faceXMm, cy + dy, cz + dz).applyMatrix4(toBand));
  return { xMm: corners[0].x, corners };
}

/** The eight corners of a faced mount's keep-out (its body box) in its band frame. */
export function bodyCornersInBand(faced: FacedOption): THREE.Vector3[] {
  const toBand = fileToBandOf(faced.option.mount);
  const { min, max } = faced.option.mount.bodyBoxMm;
  const corners: THREE.Vector3[] = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    corners.push(new THREE.Vector3(x, y, z).applyMatrix4(toBand));
  }
  return corners;
}
