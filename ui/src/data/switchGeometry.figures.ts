/**
 * The keycap and switch figures the clearance math, the hand kinematics and the well pose read: a cap's height, skirt
 * and top width by profile, and a switch's travel, stem offset and socket collar by standard. Choc V1 and KS33 read the
 * switch registry (`switchGeometry.ts`); the rest are the constants below, each with its source.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes';
import { switchGeometrySpecOf, resolveKeycapSkirtDatumZ } from '@/data/switchGeometry';
import { resolveSocketFootprintMm } from '@/data/socketVariants';

const MX_TRAVEL_MM = 4.0; // 4.0mm depression travel for Cherry MX / MX derivatives
const CHOC_V2_TRAVEL_MM = 3.2; // 3.2mm depression travel for Kailh Choc V2 -- SOURCED: `Reference/switches/Kailh-CPG135301D01-choc-v2-red-datasheet.pdf`

const MX_STEM_Z_OFFSET = 7.0; // mm above switch seat datum
const CHOC_V2_STEM_Z_OFFSET = 3.8; // mm above switch seat datum

const MX_SOCKET_COLLAR_WIDTH = 15.6; // mm outer switch collar dimension
const CHOC_V2_SOCKET_COLLAR_WIDTH = 14.2; // mm outer switch collar dimension

// Choc V1 reads the registry rather than a second set of constants: travel 3.0, the cap resting datum 3.93
// (`resolveKeycapSkirtDatumZ`) as the stem offset, and the solder socket's narrower footprint axis (17.5 by 16.5, so
// 16.5) as the collar, the width a square collar can have on a 17 mm column pitch.
// KS33 reads it too: travel 2.0 (the cap's), the cap datum 3.0 (the housing top) as the stem offset, and the
// switch's 15 mm flange as the collar (it has no socket footprint of its own yet).
const isChocV1 = (switchType: SwitchType): boolean => switchType === 'ChocV1' || switchType === 'KS33';

/** The overall cap height, mm, per profile (`getKeycapProfileHeight`). */
const KEYCAP_PROFILE_HEIGHT_MM: Readonly<Record<KeycapProfile, number>> = {
  ChocV1: 4.0, Cherry: 7.2, DSA: 7.39, OEM: 9.7, SA: 13.2, MT3: 11.2, XDA: 9.65, MA: 11.8, DES: 10.7,
};

/** The cap's skirt width, mm, per profile (`getKeycapBaseWidth`). */
const KEYCAP_BASE_WIDTH_MM: Readonly<Record<KeycapProfile, number>> = {
  ChocV1: 17.5, Cherry: 18.2, DSA: 18.4, OEM: 18.2, SA: 18.2, MT3: 18.2, XDA: 18.0, MA: 18.15, DES: 18.2,
};

/** The cap's top width, mm, per profile (`getKeycapTopWidth`). */
const KEYCAP_TOP_WIDTH_MM: Readonly<Record<KeycapProfile, number>> = {
  ChocV1: 15.0, Cherry: 12.0, DSA: 13.0, OEM: 12.0, SA: 12.0, MT3: 12.0, XDA: 14.5, MA: 14.9, DES: 12.0,
};

/** One profile's figure from a table; throws on a profile that is not one of the app's (the collisions bar names such a
 * key, `cap_unknown_profile`, and the clearance math never reads it as another profile). */
function keycapFigure(table: Readonly<Record<KeycapProfile, number>>, profile: KeycapProfile): number {
  const figure = Object.prototype.hasOwnProperty.call(table, profile) ? table[profile] : undefined;
  if (figure === undefined) throw new Error(`keycap profile "${profile}" is not one of the app's, so it has no figure`);
  return figure;
}

/**
 * Overall keycap height (mm) by profile, single flat number per profile (not per row -- `keyModels.keycapRows.ts`'s
 * `KEYCAP_PROFILE_ROW_SPECS` carries the per-row sculpt heights used for rendering; this is the coarser figure the
 * hand kinematics and the validation clearance math read).
 *
 * Sourcing status:
 * - `DSA` 7.39mm -- SOURCED: `Reference/keycaps/SignaturePlastics-DSA-family-spec.pdf`.
 * - `SA` 13.2mm -- **UNVERIFIED**. `Reference/keycaps/README.md` / `SignaturePlastics-SA-family-spec.pdf` give one
 *   overall silhouette height, 11.74mm, for the tallest row only (Row 1, -13deg) -- not broken out per row and not a
 *   match for this flat figure. Not substituted: reconciling it is a geometry change with downstream well and
 *   clearance effects; left for a sourcing pass.
 * - `MT3` 11.2mm -- **UNVERIFIED**. No manufacturer or designer dimensional spec was obtained for MT3.
 * - `XDA` 9.65mm -- MEASURED: an XDA cap on an MX switch in the MX socket stands 16.25mm above
 *   the socket top face (the switch flange / plate-top datum). The skirt datum under it,
 *   `resolveKeycapSkirtDatumZ('MX', false)` = 6.60, is the Cherry datasheet's upper-housing height above the plate, so
 *   the cap's own height is 16.25 - 6.60 = 9.65.
 * - `MA` 11.8mm -- MEASURED from the model: the Z extent of `key-ma-1.glb` (bounding box over the mesh vertices, Z up,
 *   its skirt plane at 0) is 11.845, read to 0.1. The same read on `key-xda-1.glb` gives 9.727 against the bench's 9.65.
 */
export function getKeycapProfileHeight(profile: KeycapProfile): number {
  return keycapFigure(KEYCAP_PROFILE_HEIGHT_MM, profile);
}

export function getSwitchTravel(switchType: SwitchType): number {
  if (isChocV1(switchType)) return switchGeometrySpecOf(switchType).totalTravelMm;
  return switchType === 'ChocV2' ? CHOC_V2_TRAVEL_MM : MX_TRAVEL_MM;
}

export function getSwitchStemOffset(switchType: SwitchType): number {
  if (isChocV1(switchType)) return resolveKeycapSkirtDatumZ(switchType, false);
  return switchType === 'ChocV2' ? CHOC_V2_STEM_Z_OFFSET : MX_STEM_Z_OFFSET;
}

export function getSocketCollarWidth(switchType: SwitchType): number {
  if (isChocV1(switchType)) {
    const footprint = resolveSocketFootprintMm('direct_solder', switchType);
    return footprint ? Math.min(footprint.widthXMm, footprint.lengthYMm) : switchGeometrySpecOf(switchType).flangeWidthXMm;
  }
  return switchType === 'ChocV2' ? CHOC_V2_SOCKET_COLLAR_WIDTH : MX_SOCKET_COLLAR_WIDTH;
}

/**
 * Keycap SKIRT (base) width (mm), by profile: the widest plane of the cap, at the bottom of its skirt. The cap-body
 * clearance test reads it (the cap tops alone miss the skirts, which foul each other first on a stepped row).
 *
 * Sources, and their status:
 * - `DSA` 18.4mm -- SOURCED: `Reference/keycaps/SignaturePlastics-DSA-family-spec.pdf`, base 0.725in square.
 * - `Cherry` 18.2mm -- SOURCED as an ANALOG: `Reference/keycaps/SignaturePlastics-DCS-family-spec.pdf`, base
 *   0.715in square. DCS is the best available manufacturer stand-in for the Cherry profile, not the profile itself.
 * - `XDA` 18.0mm -- UNVERIFIED: no XDA datasheet is obtainable (not a Signature Plastics profile), so this is a
 *   placeholder consistent with the 18.2-18.4mm the two sourced MX-stem families measure.
 * - `MA` 18.15mm -- MEASURED from the model: the XY extent of `key-ma-1.glb`'s vertices at its skirt plane (the bottom
 *   0.5mm slice), 18.150 square.
 * - `ChocV1` 17.5mm -- UNVERIFIED: no Kailh or FlatFootFox drawing exists; the low-profile families are narrower than
 *   the MX ones. (The `chocv1` GLB's own skirt is 17.45 x 16.45.)
 * - `OEM`, `SA`, `MT3`, `DES` -- UNVERIFIED, no dedicated figure: each takes the Cherry 18.2mm. Neither
 *   `SignaturePlastics-SA-family-spec.pdf` nor any MT3 sheet states a base dimension.
 */
export function getKeycapBaseWidth(profile: KeycapProfile): number {
  return keycapFigure(KEYCAP_BASE_WIDTH_MM, profile);
}

/**
 * Keycap top surface width (mm), by profile. Read by the row block's cap-body clearance chord
 * (`boardWellPose.rows.ts`) and by the column roll/rise geometry (`KEYCAP_TOP_WIDTH_DEFAULT_MM`);
 * `getKeycapBaseWidth` is its skirt-plane counterpart.
 *
 * `MA` 14.9mm is MEASURED from the model: the XY extent of `key-ma-1.glb`'s vertices within 0.1mm of its highest point
 * (the top face's edge before the roll-off), 14.906 square, read to 0.1; the same read on `key-xda-1.glb` gives 14.7.
 *
 * UNVERIFIED for every profile below except `XDA` (MEASURED: the XDA top face is 14.5 x 14.5mm) and `MA`: these are placeholders, not measurements. `Reference/keycaps/README.md` records
 * that no XDA source was obtainable and that the DSA and DCS-as-Cherry-analog sheets give top widths of 12.7mm and
 * 11.9mm -- close to, but not identical to, the 13.0/12.0 used here. The sourced numbers are deliberately not
 * substituted in; reconciling them is left for a later pass. `OEM`, `SA`, `MT3` and `DES` take the Cherry 12.0mm: no
 * sourced document gives their top width.
 */
export function getKeycapTopWidth(profile: KeycapProfile): number {
  return keycapFigure(KEYCAP_TOP_WIDTH_MM, profile);
}
