/**
 * craftPanel.corner.ts -- THE BOX'S CORNER SEAT: a part whose mount has a second face (`mountToWall.corner.ts`) seated
 * in a corner of a box (`SmidCornerPart`, its corner one of the two panels its own panel meets at its ends,
 * `SMID_CORNERS_OF`). A box's corners are square.
 *
 * WHERE A PART STANDS (`craftPartPlaceOf`): the one place every reader of a part takes, the drawing, the socket and the
 * corner cut, the gizmo, the edits and the lines alike. A part of its own panel stands at its file's x, y and yaw. A
 * corner part writes no x and no yaw: they are THE RULE's, read off the box as it is now, so a box resized carries the
 * part with its corner, and every face of every panel is placed by the one path.
 *
 * THE RULE (`cornerPlaceOf`): the primary face flush in its own panel, as any part set in a panel is (the band's face on
 * the panel's outer face); the part's x the place where its other face lies on the corner panel's outer face; its yaw
 * the turn about the panel's normal that puts that face toward the corner (0, or a half turn where the mount's other face
 * stands at the band's other end). Its y is the user's: it slides up and down the corner. A move along x or a turn has
 * nothing to write on a corner part, so the gizmo shows its y handle alone and the steppers its y.
 *
 * THE SEAT (`cornerSeated`): where a part's corner is named (a part added, made another part, or given a corner), its
 * primary face is the one that stands it upright in that corner (`cornerUprightFaceOf`: a handed mount has one at each
 * corner of a panel), and on a new corner its y the one that centres its mount between the corner blocks' rows. A mount
 * no face of which stands upright there keeps its face, and its line names why.
 *
 * THE CUTS: the primary face's band is the part's socket in its own panel (`craftPanel.parts.ts`); the corner panel is
 * cut through for the other face's band where the rule puts it, on that panel's outer face (`craftCornerCutsOn`, the
 * band's rectangle on that panel's plane, inset `CORNER_CUT_INSET_MM` all round so the cut lies inside the mount's body
 * and the body overlaps the panel at every edge of it), so the ports on both faces open to the outside.
 *
 * THE UNION: a mount seated in a corner prints with the box, and the two panels it spans print as one. Each panel is
 * cut first, the mount whole stands in both cuts (the primary face's as the part's socket in its own panel, the other
 * face's overlapping the corner panel all round its cut), and the panels and the mount are unioned into one solid, one
 * printed piece (`craftCornerJoinsOf`: the panels each such mount links, built on the first one's plane). No screw joins
 * two panels of one piece: at each corner where they meet, the side screws and the blocks' side inserts go
 * (`craftJoinedCornersOf`, `craftScrewHolesOf`); the blocks stay, for the top's and the baseplate's screws.
 *
 * UPRIGHT: a mount with two faces is handed, and a half turn about the panel's normal stands it upside down. Where the
 * rule turns a part half a turn, its line names the arrangements that stand it upright (`uprightWaysOf`): the other face
 * primary in the same corner, the part on the corner panel, or the panel's other corner.
 *
 * THE LINES (`craftCornerLines`), each naming the part, the part drawn where it stands: a corner its panel does not
 * meet, a part with one face named to a corner, a part standing upside down, a mount that strikes a corner block or
 * reaches through another panel, the top or into the baseplate, and a corner cut that meets the corner panel's screw
 * holes.
 *
 * Coordinates: a panel's own plane (x right and y up seen from outside, z its outward normal) and the assembled box's
 * world (`craftBox.frames.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import {
  SMID_BOX_FACES, SMID_CORNERS_OF, type LykillSmid, type SmidBoxFace, type SmidCornerPart, type SmidMountingHole,
  type SmidPart, type SmidPartPlace,
} from '@/types/lykillSmid';
import type { CraftFailure } from '@/stores/craftStore';
import { WALL_PART_KINDS, partOptionOf } from '@/data/wallPartKinds';
import { resolveScrewHardware } from '@/data/hardwareCatalog';
import { SMID_PANEL_THICKNESS_MM } from '@/data/smidLoader.extent';
import {
  SMID_BASEPLATE_TOP_MM, smidBlockCornersOf, smidBlockFootMm, smidBlockScrewHolesOf, smidJoineryOf, type SmidBlockCorner,
} from '@/data/smidLoader.blocks';
import type { WallPartOption } from '@/data/wallParts';
import {
  faceplateBandPoseOf, levelFaceplateFrame, takesFaceplate, type FaceplateOption,
} from '../mountToWall/mountToWall.faceplate';
import {
  bodyCornersInBand, facedOptionOf, mountFaceNameOf, otherFaceInBand, type FacedOption, type MountFaceChoice,
} from '../mountToWall/mountToWall.corner';
import { assembledFrameOf } from './craftBox.frames';

/** The panel's plane: its outer face is z 0. */
const PANEL_PLANE = levelFaceplateFrame(0);

/** How far inside the other face's band the corner cut lies, mm: the mount's body overlaps the panel by this much all
 * round the cut, so the union holds by overlap, never by faces only touching. */
const CORNER_CUT_INSET_MM = 0.2;

/** A face of the box a mount may touch without striking it (a solid only touched is clear of it), mm. */
const TOUCH_MM = 1e-6;

/** One corner cut through a panel: the part it is for and the rectangle on the panel's plane. */
export interface CraftCornerCut {
  partId: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** `part`'s catalog option as a socket of its panel, or null for a part the catalog does not resolve or that is no socket
 * (the panel's build names either, `resolveCraftParts`). */
function socketOptionOf(part: Pick<SmidPart, 'kind' | 'type' | 'socket'>): FaceplateOption | null {
  const kind = WALL_PART_KINDS.find((k) => k === part.kind);
  if (kind === undefined) return null;
  try {
    const option = partOptionOf({ kind, type: part.type, socket: part.socket });
    return option !== null && takesFaceplate(option) ? option : null;
  } catch {
    return null;
  }
}

/** `part`'s option faced as it stands (its `primaryFace`), or null where it is no socket (`socketOptionOf`). */
function facedPartOf(part: Pick<SmidPart, 'kind' | 'type' | 'socket' | 'primaryFace'>): FacedOption | null {
  const option = socketOptionOf(part);
  return option === null ? null : facedOptionOf(option, part.primaryFace === 'second' ? 'second' : 'end');
}

/** A place as the file writes it: to a hundredth of a mm. */
const toWritten = (mm: number): number => Math.round(mm * 100) / 100;

/** Whether `corner` is a corner of box `craft`'s panel `face`. */
const isCornerOf = (craft: LykillSmid, face: SmidBoxFace, corner: SmidBoxFace): boolean =>
  craft.kind === 'box' && SMID_CORNERS_OF[face].includes(corner);

/** The x on panel `face`'s plane of panel `corner`'s outer face: the plane the other face of a part in that corner lies on. */
function cornerPlaneXOf(craft: LykillSmid, face: SmidBoxFace, corner: SmidBoxFace): number {
  const into = assembledFrameOf(craft, face).invert().multiply(assembledFrameOf(craft, corner));
  return new THREE.Vector3().setFromMatrixPosition(into).x;
}

/** THE RULE's place (see the header) of a part faced `faced` in corner `corner` of panel `face`: its x and yaw; null for a
 * corner the panel does not meet or a mount with one face. */
function cornerPlaceOf(
  craft: LykillSmid, face: SmidBoxFace, corner: SmidBoxFace, faced: FacedOption,
): { x: number; yawDeg: number } | null {
  const other = otherFaceInBand(faced);
  if (other === null || !isCornerOf(craft, face, corner)) return null;
  const planeX = cornerPlaneXOf(craft, face, corner);
  const toward = Math.sign(planeX);
  // At yaw 0 the band's x is the panel's; at a half turn it runs against it.
  return { x: planeX - toward * Math.abs(other.xMm), yawDeg: Math.sign(other.xMm) === toward ? 0 : 180 };
}

/**
 * WHERE A PART STANDS (see the header): `part` on panel `face` of `craft`, its x, y and yaw on the panel's plane. A part
 * of its own panel stands at its file's place; a corner part at THE RULE's x and yaw for the box as it is, its y its own.
 * A corner part the rule cannot place (a corner its panel does not meet, a mount with one face, a part that is no socket)
 * stands on the panel's centre line, unturned, drawn there and named by its line (`craftCornerLines`,
 * `resolveCraftParts`).
 */
export function craftPartPlaceOf(craft: LykillSmid, face: SmidBoxFace, part: SmidPart): SmidPartPlace {
  if (part.corner === undefined) return { x: part.x, y: part.y, yawDeg: part.yawDeg };
  const faced = facedPartOf(part);
  const place = faced === null ? null : cornerPlaceOf(craft, face, part.corner, faced);
  return { x: place?.x ?? 0, y: part.y, yawDeg: place?.yawDeg ?? 0 };
}

/** The world box of the mount body faced `faced` standing at `place` on panel `face` of `craft`. */
function worldBodyOf(craft: LykillSmid, face: SmidBoxFace, place: SmidPartPlace, faced: FacedOption): THREE.Box3 {
  const toWorld = bandInWorldOf(craft, face, place);
  return new THREE.Box3().setFromPoints(bodyCornersInBand(faced).map((c) => c.applyMatrix4(toWorld)));
}

/** UPRIGHT's face: the face of `option`'s mount that, primary in panel `face` of `craft`, the rule places in its corner
 * with panel `corner` with no half turn; null for a corner the panel does not meet, a mount with one face, or a mount no
 * face of which stands upright there. */
export function cornerUprightFaceOf(craft: LykillSmid, face: SmidBoxFace, corner: SmidBoxFace, option: WallPartOption): MountFaceChoice | null {
  if (!takesFaceplate(option)) return null;
  const faces: readonly MountFaceChoice[] = ['end', 'second'];
  return faces.find((f) => cornerPlaceOf(craft, face, corner, facedOptionOf(option, f))?.yawDeg === 0) ?? null;
}

/** THE SEAT (see the header): corner part `part` on panel `face` of `craft` with the face that stands it upright in its
 * corner primary, its y centred between the blocks where `isNewCorner`, else its own; a part that is no socket, as it is. */
export function cornerSeated(craft: LykillSmid, face: SmidBoxFace, part: SmidCornerPart, isNewCorner: boolean): SmidCornerPart {
  const option = socketOptionOf(part);
  if (option === null) return part;
  const primary = cornerUprightFaceOf(craft, face, part.corner, option) ?? (part.primaryFace === 'second' ? 'second' : 'end');
  const rest = { ...part };
  delete rest.primaryFace;
  const seated: SmidCornerPart = { ...rest, ...(primary === 'second' ? { primaryFace: 'second' as const } : {}) };
  return isNewCorner ? { ...seated, y: blockClearYOf(craft, face, seated) } : seated;
}

/** The y on wall panel `face` of `craft` (its y the world's z) that centres corner part `part`'s mount, where its corner
 * puts it, between the corner blocks' rows: the lower row's top and the upper row's foot. A mount taller than that gap
 * still strikes, and its line names the blocks. */
function blockClearYOf(craft: LykillSmid, face: SmidBoxFace, part: SmidCornerPart): number {
  const faced = facedPartOf(part);
  if (craft.kind !== 'box' || faced === null) return part.y;
  const { blockHeightMm: height } = smidJoineryOf(craft.screwSize);
  const gapMidMm = (smidBlockFootMm(craft) + height + craft.size.heightMm - height) / 2;
  const body = worldBodyOf(craft, face, craftPartPlaceOf(craft, face, part), faced);
  return toWritten(part.y + gapMidMm - (body.min.z + body.max.z) / 2);
}

/** The band frame of a part standing at `place` on panel `face` in the assembled box's world. */
function bandInWorldOf(craft: LykillSmid, face: SmidBoxFace, place: SmidPartPlace): THREE.Matrix4 {
  return assembledFrameOf(craft, face).multiply(faceplateBandPoseOf({ ...place, z: 0 }, PANEL_PLANE));
}

/** The cut the other face of corner part `part` (of panel `face`, faced `faced`) makes through its corner panel, on that
 * panel's plane, where its corner puts that face (on the corner panel's outer face, THE CUTS); null for a corner the
 * panel does not meet or a mount with one face. */
function cornerCutOf(craft: LykillSmid, face: SmidBoxFace, part: SmidCornerPart, faced: FacedOption): CraftCornerCut | null {
  const other = otherFaceInBand(faced);
  if (other === null || !isCornerOf(craft, face, part.corner)) return null;
  const toCorner = assembledFrameOf(craft, part.corner).invert().multiply(bandInWorldOf(craft, face, craftPartPlaceOf(craft, face, part)));
  const on = other.corners.map((c) => c.clone().applyMatrix4(toCorner));
  const xs = on.map((p) => p.x);
  const ys = on.map((p) => p.y);
  const inset = CORNER_CUT_INSET_MM;
  return {
    partId: part.id, minX: Math.min(...xs) + inset, minY: Math.min(...ys) + inset, maxX: Math.max(...xs) - inset, maxY: Math.max(...ys) - inset,
  };
}

/** The corner cuts through panel `face` of `craft`: one for each corner part of another panel seated in the corner it
 * makes with this one. */
export function craftCornerCutsOn(craft: LykillSmid, face: SmidBoxFace): CraftCornerCut[] {
  if (craft.kind !== 'box') return [];
  return SMID_CORNERS_OF[face].flatMap((neighbour) => craft.panels[neighbour].parts.flatMap((part) => {
    if (part.corner === undefined || part.corner !== face) return [];
    const faced = facedPartOf(part);
    const cut = faced === null ? null : cornerCutOf(craft, neighbour, part, faced);
    return cut === null ? [] : [cut];
  }));
}

/** One printed piece of a box whose panels a corner mount joins (THE UNION): the panel whose plane it is built on
 * (`owner`, the first of them in the box's order) and the others joined onto it. */
export interface CraftCornerJoin {
  owner: SmidBoxFace;
  members: SmidBoxFace[];
}

/** The panels of `craft` the corner mounts join (THE UNION): each set of panels linked by a mount with two faces seated
 * in a corner its panel meets, as one piece; a panel no such mount links is its own piece and is not listed. */
export function craftCornerJoinsOf(craft: LykillSmid): CraftCornerJoin[] {
  if (craft.kind !== 'box') return [];
  const faces = SMID_BOX_FACES;
  const root = new Map<SmidBoxFace, SmidBoxFace>(faces.map((f) => [f, f]));
  const find = (f: SmidBoxFace): SmidBoxFace => {
    const up = root.get(f) ?? f;
    return up === f ? f : find(up);
  };
  for (const face of faces) {
    for (const part of craft.panels[face].parts) {
      const corner = part.corner;
      const faced = corner === undefined ? null : facedPartOf(part);
      if (corner === undefined || faced === null || otherFaceInBand(faced) === null || !isCornerOf(craft, face, corner)) continue;
      const [a, b] = [find(face), find(corner)];
      // The root is the earlier face in the box's order, so it is the piece's owner.
      const [first, second] = faces.indexOf(a) < faces.indexOf(b) ? [a, b] : [b, a];
      if (first !== second) root.set(second, first);
    }
  }
  return faces.flatMap((owner) => {
    if (find(owner) !== owner) return [];
    const members = faces.filter((f) => f !== owner && find(f) === owner);
    return members.length === 0 ? [] : [{ owner, members }];
  });
}

/** The corners of `craft` where two panels of one joined piece meet (THE UNION): no screw joins them there, so their
 * side screws and the blocks' side inserts go (`smidBlockScrewHolesOf`, `buildCraftJoinery`). */
export function craftJoinedCornersOf(craft: LykillSmid): Array<Pick<SmidBlockCorner, 'signX' | 'signY'>> {
  return craftCornerJoinsOf(craft).flatMap(({ owner, members }) => {
    const faces = [owner, ...members];
    return faces.flatMap((carrier) => (carrier !== 'front' && carrier !== 'back' ? [] : faces.flatMap((side) => (
      side !== 'left' && side !== 'right' ? [] : [{ signX: side === 'left' ? -1 as const : 1 as const, signY: carrier === 'front' ? -1 as const : 1 as const }]
    ))));
  });
}

/** The screw holes of `face` of `craft` into its corner blocks, none at a joined corner (`craftJoinedCornersOf`). */
export const craftScrewHolesOf = (craft: LykillSmid, face: SmidBoxFace): SmidMountingHole[] =>
  smidBlockScrewHolesOf(craft, face, craftJoinedCornersOf(craft));

/** The matrix that carries panel `from`'s plane onto panel `to`'s, in the assembled box. */
export const planeOntoOf = (craft: LykillSmid, from: SmidBoxFace, to: SmidBoxFace): THREE.Matrix4 =>
  assembledFrameOf(craft, to).invert().multiply(assembledFrameOf(craft, from));

/** The ways corner part `part` of panel `face` stands upright in a corner (UPRIGHT): each the panel, the corner and the
 * face primary at which the rule places it with no half turn. */
function uprightWaysOf(craft: LykillSmid, face: SmidBoxFace, part: SmidCornerPart): string[] {
  const own: MountFaceChoice = part.primaryFace === 'second' ? 'second' : 'end';
  const other: MountFaceChoice = own === 'end' ? 'second' : 'end';
  const otherCorner = SMID_CORNERS_OF[face].find((c) => c !== part.corner);
  const ways: Array<{ panel: SmidBoxFace; at: SmidBoxFace; primary: MountFaceChoice }> = [
    { panel: face, at: part.corner, primary: other },
    { panel: part.corner, at: face, primary: own },
    ...(otherCorner === undefined ? [] : [{ panel: face, at: otherCorner, primary: own }]),
  ];
  return ways.flatMap(({ panel, at, primary }) => {
    const faced = facedPartOf({ kind: part.kind, type: part.type, socket: part.socket, ...(primary === 'second' ? { primaryFace: 'second' as const } : {}) });
    const place = faced === null ? null : cornerPlaceOf(craft, panel, at, faced);
    if (faced === null || place === null || place.yawDeg !== 0) return [];
    return [`with its ${mountFaceNameOf(faced.option.mount, 'end')} face primary in the ${panel} panel at its corner with the ${at} panel`];
  });
}

/** A box in the world, its least and greatest corners. */
type WorldBox = { min: THREE.Vector3; max: THREE.Vector3 };

/** Whether `a` and `b` share a volume (boxes that only touch do not). */
const boxesMeet = (a: WorldBox, b: WorldBox): boolean =>
  a.min.x < b.max.x - TOUCH_MM && b.min.x < a.max.x - TOUCH_MM
  && a.min.y < b.max.y - TOUCH_MM && b.min.y < a.max.y - TOUCH_MM
  && a.min.z < b.max.z - TOUCH_MM && b.min.z < a.max.z - TOUCH_MM;

/** The corner blocks of box `craft` in the world, each named. */
function blocksOf(craft: Extract<LykillSmid, { kind: 'box' }>): Array<{ name: string; box: WorldBox }> {
  const { blockSquareMm: square, blockHeightMm: height } = smidJoineryOf(craft.screwSize);
  const foot = smidBlockFootMm(craft);
  const top = craft.size.heightMm;
  return smidBlockCornersOf(craft).flatMap((c) => {
    const corner = `${c.signY < 0 ? 'front' : 'back'}-${c.signX < 0 ? 'left' : 'right'}`;
    return [{ row: 'lower', from: foot }, { row: 'upper', from: top - height }].map(({ row, from }) => ({
      name: `the ${row} block at the ${corner} corner`,
      box: {
        min: new THREE.Vector3(c.xMm - square / 2, c.yMm - square / 2, from),
        max: new THREE.Vector3(c.xMm + square / 2, c.yMm + square / 2, from + height),
      },
    }));
  });
}

/** What a mount whose box in the world is `body` reaches through, past its own panel `face` and its corner panel `corner`:
 * the other walls' inner faces, the top's underside and the baseplate's top. */
function reachedThrough(craft: Extract<LykillSmid, { kind: 'box' }>, body: WorldBox, face: SmidBoxFace, corner: SmidBoxFace): string[] {
  const { lengthMm: length, widthMm: width, heightMm: height } = craft.size;
  const t = SMID_PANEL_THICKNESS_MM;
  const past: Array<{ panel: SmidBoxFace | 'baseplate'; is: boolean }> = [
    { panel: 'front', is: body.min.y < -width / 2 + t - TOUCH_MM },
    { panel: 'back', is: body.max.y > width / 2 - t + TOUCH_MM },
    { panel: 'left', is: body.min.x < -length / 2 + t - TOUCH_MM },
    { panel: 'right', is: body.max.x > length / 2 - t + TOUCH_MM },
    { panel: 'top', is: body.max.z > height + TOUCH_MM },
    { panel: 'baseplate', is: body.min.z < SMID_BASEPLATE_TOP_MM - TOUCH_MM },
  ];
  return past.filter((p) => p.is && p.panel !== face && p.panel !== corner).map((p) => (p.panel === 'baseplate' ? 'the baseplate' : `the ${p.panel} panel`));
}

/** Whether the disc of radius `r` at (`x`, `y`) meets the rectangle `cut` (a disc that only touches it does not). */
function discMeetsCut(x: number, y: number, r: number, cut: CraftCornerCut): boolean {
  const dx = Math.max(cut.minX - x, 0, x - cut.maxX);
  const dy = Math.max(cut.minY - y, 0, y - cut.maxY);
  return Math.hypot(dx, dy) < r - 1e-9;
}

/** THE LINES (see the header) for the corner parts of panel `face` of `craft`. */
export function craftCornerLines(craft: LykillSmid, face: SmidBoxFace, parts: readonly SmidPart[]): CraftFailure[] {
  return parts.flatMap((part) => {
    if (part.corner === undefined) return [];
    const corner = part.corner;
    const name = `Part ${part.id} (${part.kind}:${part.type})`;
    const line = (message: string): CraftFailure => ({ partId: part.id, message: `${name} ${message}` });
    if (craft.kind !== 'box' || !isCornerOf(craft, face, corner)) {
      const corners = craft.kind === 'box' ? SMID_CORNERS_OF[face] : [];
      return [line(`is seated in a corner with the ${corner} panel, which the ${face} panel does not meet: ${corners.length > 0 ? `its corners are with the ${corners.join(' and the ')}` : 'it has no corners'}. It stands on the panel's centre line.`)];
    }
    const faced = facedPartOf(part);
    const place = faced === null ? null : cornerPlaceOf(craft, face, corner, faced);
    if (faced === null || place === null) return [line(`is seated in a corner, and its mount has one face: it is set in the ${face} panel alone, on its centre line.`)];
    const lines: CraftFailure[] = [];
    // The faced option's second face is the other face, whichever face is primary.
    const otherName = mountFaceNameOf(faced.option.mount, 'second');
    if (place.yawDeg !== 0) {
      const ways = uprightWaysOf(craft, face, part);
      const primaryName = mountFaceNameOf(faced.option.mount, 'end');
      lines.push(line(`stands upside down: with its ${primaryName} face primary in the ${face} panel, the rule turns it half a turn so its ${otherName} face meets the ${corner} panel. ${ways.length > 0 ? `It stands upright ${ways.join(', or ')}.` : 'No corner of this box stands it upright.'}`));
    }
    const body = worldBodyOf(craft, face, craftPartPlaceOf(craft, face, part), faced);
    const struck = blocksOf(craft).filter((b) => boxesMeet(body, b.box)).map((b) => b.name);
    if (struck.length > 0) {
      lines.push(line(`strikes ${struck.join(' and ')}: its mount stands ${(body.max.z - body.min.z).toFixed(1)} mm tall, from ${body.min.z.toFixed(1)} to ${body.max.z.toFixed(1)} mm over the walls' bottom. Slide it clear of the blocks along the panel's y.`));
    }
    const through = reachedThrough(craft, body, face, corner);
    if (through.length > 0) lines.push(line(`reaches through ${through.join(' and ')}: its mount does not fit inside the box where it stands.`));
    const cut = cornerCutOf(craft, face, part, faced);
    if (cut !== null) {
      const r = resolveScrewHardware(craft.screwSize).plateDiameter / 2;
      const met = craftScrewHolesOf(craft, corner).filter((h) => discMeetsCut(h.x, h.y, r, cut));
      if (met.length > 0) {
        lines.push(line(`cuts the ${corner} panel through its screw ${met.length === 1 ? 'hole' : 'holes'} at ${met.map((h) => `(${h.x.toFixed(1)}, ${h.y.toFixed(1)})`).join(' and ')} for its ${otherName} face.`));
      }
    }
    return lines;
  });
}
