/**
 * shellChecks.capStrike.ts -- a keycap must never strike the case.
 *
 * Per socket, the cap's swept box in the socket's own frame (z 0 the plate top, +z up; the cap stands on the switch,
 * the socket's seat over it, `switchSeatMm`): in plan the profile's 1u
 * skirt footprint per axis (`KEYCAP_FOOTPRINT_MM`) plus one pitch for each unit over 1 (`unitWidth` along
 * x, `unitHeight` along y), each axis no wider than the profile's base; in height from the skirt at full press (the
 * skirt datum less the switch's travel) less a buffer, up to the cap's top at rest. Any volume of that box inside the
 * case solid is a strike; its depth is the intersection's highest point over the box's floor. One Manifold
 * intersection per socket. Each key is swept with its own switch and its own cap (the caller's `CapPartOf`, the part
 * the key holds); a key holding no cap (a rotary part) is not checked.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { switchGeometrySpecOf, resolveKeycapSkirtDatumZ } from '@/data/switchGeometry';
import { capSpanMm, switchPitchMm } from '@/data/keyPitch';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { toManifoldMat4 } from '../socketSolid/socketSolid.place';
import type { SocketCriticalPoints3D } from '../socketSolid/socketSolid.types';
import type { CapStrike, CapStrikeCheckResult } from './shellChecks.types';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import { getKeycapBaseWidth, getKeycapProfileHeight } from '@/data/switchGeometry.figures';

/** Clearance kept under the cap's skirt at full press, mm: the box's floor is this far below the skirt. */
const CAP_STRIKE_BUFFER_MM = 0.5;

/** A strike counts above this intersection volume, the aperture check's numerical-noise floor, mm3. */
const CAP_STRIKE_TOLERANCE_MM3 = 1e-3;

/** A profile's 1u skirt footprint, mm, per axis; throws on a profile that is not one of the app's (the collisions bar
 * names such a key, `cap_unknown_profile`). */
function capFootprintMm(profile: KeycapProfile): { x: number; y: number } {
  if (!Object.prototype.hasOwnProperty.call(KEYCAP_FOOTPRINT_MM, profile)) {
    throw new Error(`cap strike: keycap profile "${profile}" has no footprint in KEYCAP_FOOTPRINT_MM`);
  }
  return KEYCAP_FOOTPRINT_MM[profile];
}

/** The floor of a switch's swept cap box over its plate's top, mm: the skirt at full press less the buffer. */
export function capBoxFloorZ(switchType: SwitchType): number {
  return resolveKeycapSkirtDatumZ(switchType, false) - switchGeometrySpecOf(switchType).totalTravelMm - CAP_STRIKE_BUFFER_MM;
}

/** One socket's swept cap box: its full extents in plan and its floor and roof, in the socket's frame (also the plate's
 * lean cap). */
export function capStrikeBoxOf(
  socket: SocketCriticalPoints3D, switchType: SwitchType, profile: KeycapProfile,
): { width: number; length: number; floorZ: number; roofZ: number } {
  const pitch = switchPitchMm(switchType);
  // The footprint per axis, never wider than the profile's base width: an MX cap's 18.1 footprint over the 18.0 band
  // is checked at the 18.0 it prints at; the Choc V1 cap's 17.45 x 16.45 stands.
  const base = getKeycapBaseWidth(profile);
  const footprint = capFootprintMm(profile);
  const foot = { x: Math.min(footprint.x, base), y: Math.min(footprint.y, base) };
  // The cap stands on the switch, whose base is the socket's seat over the socket's top face (`switchSeatMm`).
  const seat = socket.switchSeatMm ?? 0;
  return {
    width: capSpanMm(foot.x, pitch.x, socket.unitWidth ?? 1),
    length: capSpanMm(foot.y, pitch.y, socket.unitHeight ?? 1),
    floorZ: seat + capBoxFloorZ(switchType),
    roofZ: seat + resolveKeycapSkirtDatumZ(switchType, false) + getKeycapProfileHeight(profile),
  };
}

/** The switch and the cap a key holds, for its swept cap box; `null` for a key holding no cap (a rotary part). */
export type CapPartOf = (socket: SocketCriticalPoints3D) => { switchType: SwitchType; keycapProfile: KeycapProfile } | null;

/**
 * Intersects the case solid with every socket's swept cap box, each its own key's (`partOf`); a socket whose
 * intersection exceeds the tolerance strikes. `solid` and `sockets` are in one frame (the build frame, as
 * `checkSeatAperture` reads them).
 */
export function checkCapStrikes(
  mf: ManifoldToplevel,
  solid: Manifold,
  sockets: SocketCriticalPoints3D[],
  partOf: CapPartOf,
): CapStrikeCheckResult {
  const strikes: CapStrike[] = [];
  for (const socket of sockets) {
    const part = partOf(socket);
    if (!part) continue;
    const box = capStrikeBoxOf(socket, part.switchType, part.keycapProfile);
    const cube = mf.Manifold.cube([box.width, box.length, box.roofZ - box.floorZ]).translate([-box.width / 2, -box.length / 2, box.floorZ]);
    const placed = cube.transform(toManifoldMat4(socket.worldMatrix));
    const hit = mf.Manifold.intersection(solid, placed);
    try {
      if (hit.getProperties().volume <= CAP_STRIKE_TOLERANCE_MM3) continue;
      const toSocket = socket.worldMatrix.clone().invert();
      const mesh = hit.getMesh();
      const top = new THREE.Vector3(0, 0, -Infinity);
      const p = new THREE.Vector3();
      for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) {
        p.set(mesh.vertProperties[i], mesh.vertProperties[i + 1], mesh.vertProperties[i + 2]).applyMatrix4(toSocket);
        if (p.z > top.z) top.copy(p);
      }
      strikes.push({ keyId: socket.keyId, depthMm: top.z - box.floorZ, point: [top.x, top.y, top.z] });
    } finally {
      hit.delete();
      placed.delete();
      cube.delete();
    }
  }
  return { pass: strikes.length === 0, strikes };
}

/** A strike as one line (`cap strike L_M3C4 3.10 mm at (x, y, z)`), for the scripts' output. */
export function describeCapStrike(s: CapStrike): string {
  return `cap strike ${s.keyId} ${s.depthMm.toFixed(2)} mm at (${s.point.map((v) => v.toFixed(2)).join(', ')})`;
}
