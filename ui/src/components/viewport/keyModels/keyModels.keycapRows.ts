/**
 * Each keycap profile's height and legend dish tilt per row (0 to 5), and the row a key sits in: where
 * `keyModels.switchAndKeycap.tsx` seats its legend on the cap's top. The table is keyed by the app's profiles
 * (`KeycapProfile`); the cap profile decides on every switch.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode, KeycapProfile } from '@/types/keyboardTypes';

interface KeycapRowSpec {
  height: number;
  dishPitchRad: number;
}

const DEG2RAD = Math.PI / 180;

/** One spec for every row of a uniform profile. */
const uniformRows = (height: number): readonly KeycapRowSpec[] => Array.from({ length: 6 }, () => ({ height, dishPitchRad: 0 }));

const KEYCAP_PROFILE_ROW_SPECS: Readonly<Record<KeycapProfile, readonly KeycapRowSpec[]>> = {
  // OEM Profile: High sculpted profile with steep row pitch
  OEM: [
    { height: 11.2, dishPitchRad: -3.0 * DEG2RAD },
    { height: 9.45, dishPitchRad: 1.0 * DEG2RAD },
    { height: 9.0, dishPitchRad: 6.0 * DEG2RAD },
    { height: 9.25, dishPitchRad: 9.0 * DEG2RAD },
    { height: 9.25, dishPitchRad: 10.0 * DEG2RAD },
    { height: 11.2, dishPitchRad: -3.0 * DEG2RAD },
  ],
  // Cherry Profile: Traditional low sculpted profile
  Cherry: [
    { height: 9.3, dishPitchRad: 0.0 * DEG2RAD },
    { height: 9.3, dishPitchRad: 0.0 * DEG2RAD },
    { height: 7.0, dishPitchRad: 2.5 * DEG2RAD },
    { height: 6.0, dishPitchRad: 5.0 * DEG2RAD },
    { height: 7.0, dishPitchRad: 11.5 * DEG2RAD },
    { height: 7.0, dishPitchRad: 11.5 * DEG2RAD },
  ],
  // SA Profile: Tall spherical sculpted profile
  SA: [
    { height: 14.89, dishPitchRad: -13.0 * DEG2RAD },
    { height: 14.89, dishPitchRad: -13.0 * DEG2RAD },
    { height: 12.925, dishPitchRad: -7.0 * DEG2RAD },
    { height: 12.5, dishPitchRad: 0.0 * DEG2RAD },
    { height: 12.925, dishPitchRad: 7.0 * DEG2RAD },
    { height: 12.5, dishPitchRad: 0.0 * DEG2RAD },
  ],
  // MT3 Profile: Deep-dish spherical sculpted profile
  MT3: [
    { height: 14.7, dishPitchRad: -12.5 * DEG2RAD },
    { height: 13.1, dishPitchRad: -6.0 * DEG2RAD },
    { height: 10.7, dishPitchRad: -6.0 * DEG2RAD },
    { height: 10.7, dishPitchRad: 6.0 * DEG2RAD },
    { height: 11.6, dishPitchRad: 12.0 * DEG2RAD },
    { height: 11.6, dishPitchRad: 0.0 * DEG2RAD },
  ],
  // DES Profile: Deep Ergonomic Spherical profile
  DES: [
    { height: 15.0, dishPitchRad: -20.0 * DEG2RAD },
    { height: 15.0, dishPitchRad: -20.0 * DEG2RAD },
    { height: 9.75, dishPitchRad: -13.0 * DEG2RAD },
    { height: 8.75, dishPitchRad: 4.0 * DEG2RAD },
    { height: 10.55, dishPitchRad: 9.0 * DEG2RAD },
    { height: 11.0, dishPitchRad: -3.0 * DEG2RAD },
  ],
  // DSA Profile: Uniform low spherical profile, from `Reference/keycaps/SignaturePlastics-DSA-family-spec.pdf`;
  // uniform across rows (non-sculpted), so this matches `validation/types.ts`'s `getKeycapProfileHeight('dsa')`.
  DSA: uniformRows(7.39),
  // XDA Profile: Uniform medium spherical profile
  XDA: uniformRows(9.8),
  // MA Profile: Uniform tall rounded profile; its 1u GLB tops out at 11.85 over the skirt plane.
  MA: uniformRows(11.9),
  // ChocV1 Profile: the cap is about 3.45 from its skirt plane to its top at rest, so with the 0.15 lift the legend
  // sits 0.2 over the top.
  ChocV1: uniformRows(3.5),
};

/** The height and legend tilt of a `profile` cap in `row` (clamped to 0 to 5). */
export function getKeycapRowSpec(profile: KeycapProfile, row: number): KeycapRowSpec {
  return KEYCAP_PROFILE_ROW_SPECS[profile][Math.max(0, Math.min(5, Math.round(row)))];
}

export function getRowIndexFromKeyNode(node: KeyNode): number {
  if (node.row !== undefined && !isNaN(node.row)) {
    return Math.max(0, Math.min(5, Math.round(node.row)));
  }
  if (node.isThumb) {
    return 4;
  }
  const rowMatch = node.keyId.match(/R(\d+)/i);
  if (rowMatch) {
    const r = parseInt(rowMatch[1], 10);
    return Math.max(0, Math.min(5, r > 0 ? r - 1 : 0));
  }
  const altMatch = node.keyId.match(/_(\d+)_(\d+)$/);
  if (altMatch) {
    return Math.max(0, Math.min(5, parseInt(altMatch[1], 10)));
  }
  return 2;
}
