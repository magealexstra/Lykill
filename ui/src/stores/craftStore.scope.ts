/**
 * craftStore.scope.ts -- the craft's Row, Column and Layer scope sets: what a craft's tapped part holds under the
 * keyboard's scope buttons. A keyboard reads its rows and columns from the matrix assignment; a craft has none, so a
 * set is read from where the switches stand, in the frame the Nudge Frame selector names (Panel: the panel's own axes;
 * Part: turned by the tapped part's yaw).
 *
 * - A ROW is every switch of the panel whose centre lies within half the MX pitch (9.525) of the tapped switch's line
 *   across the frame (its y there), whatever the switch: every board aligns to the MX pitch.
 * - A COLUMN is the same along the frame (its x there).
 * - A LAYER is every switch of the panel.
 * - A part that is no switch is its own set, and a part seated in a corner never joins one.
 *
 * Pure: the file, the panel, the tapped part, the scope and the frame in; the ids out, the tapped part first.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { isSmidSwitch, type LykillSmid, type SmidBoxFace, type SmidPart } from '@/types/lykillSmid';
import type { SelectionScope } from '@/types/keyboardTypes';
import { switchPitchMm } from '@/data/keyPitch';
import { craftPartPlaceOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';

/** The craft frame a Row or Column reads in: the panel's axes, or turned by the tapped part's yaw. */
export type CraftScopeFrame = 'panel' | 'part';

/** Slack on the half-pitch edge (mm), so a switch exactly one half pitch off the line is on it despite float error. */
const EDGE_EPS_MM = 1e-6;

/** The parts of panel `face` of `file`; none for a face the craft does not have. */
function partsOnFace(file: LykillSmid, face: SmidBoxFace): readonly SmidPart[] {
  if (file.kind === 'panel') return face === 'top' ? file.panels.top.parts : [];
  return file.panels[face].parts;
}

/** The switch standard of `part`, or null where it is no switch. */
const standardOf = (part: SmidPart) => (isSmidSwitch(part) ? part.type : null);

/** A point on the panel's plane read in a frame: along its x, across its y. */
export interface CraftFramed {
  along: number;
  across: number;
}

/** The reader of points on the panel's plane in the frame turned `turnRad` about the normal. */
export function craftFramedIn(turnRad: number): (x: number, y: number) => CraftFramed {
  const [cos, sin] = [Math.cos(turnRad), Math.sin(turnRad)];
  return (x, y) => ({ along: x * cos + y * sin, across: -x * sin + y * cos });
}

/** THE HALF-PITCH TEST: whether `a` and `b`, read in one frame, lie within half the MX pitch of each other along `axis`
 * (half the y pitch across, half the x pitch along). */
export function isWithinHalfPitch(a: CraftFramed, b: CraftFramed, axis: keyof CraftFramed): boolean {
  const pitch = switchPitchMm('MX');
  const half = axis === 'across' ? pitch.y / 2 : pitch.x / 2;
  return Math.abs(a[axis] - b[axis]) <= half + EDGE_EPS_MM;
}

/**
 * The ids the `scope` holds for the part `anchorId` of panel `face` of `file` (see the header), the anchor first. The
 * anchor alone for the key scope, for an anchor that is no switch, a corner part, or an id the panel does not hold.
 */
export function craftScopeIdsOf(
  file: LykillSmid, face: SmidBoxFace, anchorId: string, scope: SelectionScope, frame: CraftScopeFrame,
): string[] {
  const parts = partsOnFace(file, face);
  const anchor = parts.find((p) => p.id === anchorId);
  const standard = anchor === undefined ? null : standardOf(anchor);
  if (anchor === undefined || scope === 'key' || standard === null || anchor.corner !== undefined) return [anchorId];
  const free = parts.filter((p) => p.id !== anchorId && p.corner === undefined && standardOf(p) !== null);
  if (scope === 'layer') return [anchorId, ...free.map((p) => p.id)];
  const place = craftPartPlaceOf(file, face, anchor);
  const framed = craftFramedIn(frame === 'part' ? (place.yawDeg * Math.PI) / 180 : 0);
  const at = framed(place.x, place.y);
  const axis = scope === 'row' ? 'across' : 'along';
  const members = free.filter((p) => {
    const q = craftPartPlaceOf(file, face, p);
    return isWithinHalfPitch(framed(q.x, q.y), at, axis);
  });
  return [anchorId, ...members.map((p) => p.id)];
}
