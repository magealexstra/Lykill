/**
 * partPicker.profiles -- the keycap profiles a board can wear, in display order, and the gate that says which of
 * them a PCB board's pitch refuses. The part picker's cap style reads the list.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KeycapProfile } from '@/stores/keyboardStore';
import { MIN_CAP_GAP_MM } from '@/data/keyPitch';
import { KEYCAP_FOOTPRINT_MM, type PitchMm } from '@/data/keyPitch.footprints';

interface ProfileMeta {
  id: KeycapProfile;
  name: string;
  sculpt: 'Sculpted' | 'Uniform';
}

/** The picker's roster, in display order: exactly the `KeycapProfile` union. */
export const KEYCAP_PROFILES: ProfileMeta[] = [
  { id: 'OEM', name: 'OEM', sculpt: 'Sculpted' },
  { id: 'Cherry', name: 'Cherry', sculpt: 'Sculpted' },
  { id: 'DSA', name: 'DSA', sculpt: 'Uniform' },
  { id: 'XDA', name: 'XDA', sculpt: 'Uniform' },
  { id: 'MA', name: 'MA', sculpt: 'Uniform' },
  { id: 'SA', name: 'SA', sculpt: 'Sculpted' },
  { id: 'MT3', name: 'MT3', sculpt: 'Sculpted' },
  { id: 'ChocV1', name: 'Choc v1', sculpt: 'Uniform' },
  { id: 'DES', name: 'DES', sculpt: 'Sculpted' },
];

/**
 * The fit gate: the reason a profile cannot be picked on a PCB board, or null when it fits. A PCB never
 * scales, so a cap whose skirt (`KEYCAP_FOOTPRINT_MM`) plus `MIN_CAP_GAP_MM` exceeds the board's pitch on either
 * axis would run into its neighbour. The axis that overshoots most is the one named. The gate only greys a pick; a
 * profile already selected is shown as it is (anything that can be picked is displayed).
 */
export function capFitReason(profile: KeycapProfile, pitch: PitchMm): string | null {
  const skirt = KEYCAP_FOOTPRINT_MM[profile];
  const overX = skirt.x + MIN_CAP_GAP_MM - pitch.x;
  const overY = skirt.y + MIN_CAP_GAP_MM - pitch.y;
  if (overX <= 1e-9 && overY <= 1e-9) return null;
  const onX = overX >= overY;
  const skirtMm = onX ? skirt.x : skirt.y;
  const pitchMm = onX ? pitch.x : pitch.y;
  return `${profile}: ${skirtMm} mm skirt needs ${+(skirtMm + MIN_CAP_GAP_MM).toFixed(3)} mm pitch; this PCB is ${pitchMm} mm`;
}
