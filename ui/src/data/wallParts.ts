/**
 * wallParts -- A PART MOUNTED ON A WALL, as the part folders describe one (the MCU's machinery is a part on a wall,
 * the MCU and the TRRS two kinds of it): the option a part's folder declares (`WallPartOption`, made by
 * `partCatalog.options.ts`) and the mount it sits on (`WallPartMountSpec`), its boxes brought into the seated frame
 * (`turnedBoxOf`). The box a part is seated by is `mountToWall.box.ts`'s (`seatBoxOf`). The kinds themselves are
 * `wallPartKinds.ts`'s.
 *
 * THE SEATED FRAME. The mount rule (`mountToWall/`) takes every mount in one frame: the back plate's outer face at the
 * box's low y, the rails on +y, the part's width along x and its length along z, and THE END THAT FACES THE WALL (the
 * MCU's port end, the TRRS's jack face, a switch socket's front) at the LOW-Z end. A mount whose file has that end at
 * its high z (`faceEnd: 'highZ'`) is turned half a turn about its y on the way in (`mountFaceSign`: x and z negated),
 * its boxes here, its mesh in `mountToWall.asset.ts`, its models in the part node.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { PartArmDeclaration, PartAttach, PartBandDeclaration, PartBoxMm, PartFaced, PartMounting, PartOpeningDeclaration, PartSeatFaces, PartSecondFaceDeclaration, PartWall } from './peripheralCatalog.part';
import type { LykillWallFit } from '../types/lykillBoard.partSeat';
import type { StandoffScrewSize } from '../types/keyboardTypes.fastenerMode';

/**
 * THE FACE AND THE DISTANCE a part registers to its wall by: its wall-facing end (the seated frame's low-z face)
 * registers to the wall's OUTER face, its centre `intoMm` into the wall past it (0: flush, every wall mount). The snap
 * holds a part there (`mountToWall.snap/`). A mount SET INTO its wall (`embedMm`, its folder's
 * `PartMountDeclaration.embedMm`) registers instead to the wall's INNER face, its end face that far into the wall past
 * it and never past the outer face, and is merged with the wall, never cut through; `intoMm` stays 0, the mark of a
 * seat on its wall.
 */
export interface WallFace {
  intoMm: number;
  embedMm?: number;
}

/** Whether a part with `face` is set into its wall and merged (`WallFace.embedMm`), never cut through. */
export const isEmbeddedFace = (face: WallFace | null | undefined): boolean => face?.embedMm !== undefined;

/**
 * The mount a part sits on (its GLB in the part's folder), as its folder's `part.mount` declares it. Its own frame:
 * the back plate's outer face at `boxMm.min[1]`, the rails on +y, the part's width along x and its length along z, the
 * end that faces the wall at the low-z end unless `faceEnd` says otherwise. The mount carries its own windows and
 * bores (`openings`); the wall is cut for its band and it is set in whole once, in the real solid and the export
 * (`mountToWall.setIn.ts`).
 */
export interface WallPartMountSpec {
  /** The mount GLB, in the part's folder. */
  glbPath: string;
  /** The socket's cap (`PartMountDeclaration.cap`), drawn on the mount in its file frame; absent where it has none. */
  capGlbPath?: string;
  /** The part's `dimensions.json`, whose `part` block declares the mount. */
  dimensionsPath: string;
  /** The entry of the folder's `variants` whose mount this is (the lemon's two variants); absent: the folder's own. */
  variant?: string;
  /** The mount's box in its file's frame, from its GLB. */
  boxMm: PartBoxMm;
  /** The y of the face the part's board sits on (its underside): the part's model stands on it. */
  boardSeatYMm: number;
  /** The x, across the mount in its file's frame, of the board model's origin (Fit to Mount's "across"); absent: 0, centred. */
  boardSeatXMm?: number;
  /** The z, along the mount in its file's frame, of the board model's origin (an MCU's board centred on it, its port toward the
   * end face): the board's seat along the mount; absent: 0, the mount's own origin. */
  boardSeatZMm?: number;
  /** The end of the file's frame that faces the wall; absent: the low-z end (every MCU mount: the port end). */
  faceEnd?: 'highZ';
  /** The band at the end face, in the file's frame (`mountToWall.band.ts` brings it to the seated frame): the wall is
   * cut for it. */
  band: PartBandDeclaration;
  /** The corner radius of the cut through the wall for the band, mm, from the folder's one declaration of it
   * (`bandCutCornerOf`; 0: a square cut); the reason, naming the field, where the folder declares none: the cut is named
   * missing where it is made. */
  cutCorner: { cornerMm: number } | { missing: string };
  /** The arm roots, in the file's frame: a block is built from each to the shell once the part is set in. */
  arms: readonly PartArmDeclaration[];
  /** The part's body behind the end face, in the file's frame (`turnedBoxOf` brings it to the seated frame): the
   * keep-out, the hull of the mount and the part on its seat. */
  bodyBoxMm: PartBoxMm;
  /** Each window or bore the mount's model carries, as declared (the end face's frame: x across, y up), for the
   * report and the bar; empty where it declares none. */
  openings: readonly PartOpeningDeclaration[];
  /** The face and the distance the part registers to its wall by. */
  wallFace: WallFace;
  /** What the picker calls the end face (`PartMountDeclaration.faceName`); absent: the end. */
  faceName?: string;
  /** The mount's second face, on a part that meets two walls (`PartMountDeclaration.secondFace`); absent on one face. */
  secondFace?: PartSecondFaceDeclaration;
}

/** The body a part with a band stands in (`LykillPartRecord.faceplate`): a wall of the case, or the faceplate. */
export type PartBody = 'wall' | 'faceplate';

/** One part a part folder declares: what the picker shows and the mount rule seats. */
export interface WallPartOption {
  value: string;
  label: string;
  desc: string;
  /** The part's own model; '' where it has none. */
  glbPath: string;
  /** The part's picker thumbnail (a PNG made from its model by `npm run parts:thumbs`, web path); absent where it has no model. */
  thumbPath?: string;
  /** How its folder says it meets the case (`attach`): `floor` stands on the baseplate, `plate` is a hole bored in the plate;
   * absent on a rotary part, which names none. */
  attach?: PartAttach;
  /** The mount it sits on; `null`: none, so the part is seated on its own outline and never set in a wall. */
  mount: WallPartMountSpec | null;
  /** How the plate meets its mount, its socket, set in the faceplate (its folder's flag, a rotary part's default fit's);
   * absent: its folder declares none, and it is not set in the faceplate. */
  mounting?: PartMounting;
  /** The fastener card's screw size a heat insert is the insert of (the folder's `insert.screw`): the plate cuts the part's
   * opening round at that size's insert bore and the Export tab's tolerance, in place of its band; absent on any other part. */
  insertScrew?: StandoffScrewSize;
  /** A part standing on the baseplate: the insert length its folder declares (`insert.lengthMm`), the one its base is
   * cut for until the user chooses another; absent: the card's length for its screw. */
  insertLengthMm?: number;
  /** The wall the part lands on when it has no seat (the folder's `landing`); absent with no mount. */
  landing?: PartWall;
  /** The part's overall height over its board's underside, mm: it stands this far over its mount's board seat face. */
  boardHeightMm?: number;
  /** The frame the part's model is in: `board` (an MCU's: width x, length y with the port at +y, height z up from the
   * board's underside; `mcuInMount` stands it on the mount) or `mount` (the mount's own axes, y from the board's
   * underside: the TRRS breakout's). Absent: `board`. */
  modelFrame?: 'board' | 'mount';
  /** A part set in its socket from below: the faces that set its seat, its model raised along the mount's z by their
   * difference (`PartSeatFaces`); absent: the model stands as drawn. */
  seatFaces?: PartSeatFaces;
  /** A part set in its socket from below: its model moved across the socket's plane, x and y in the mount's frame, mm
   * (`PartRotaryFit.centreMm`); absent: none. */
  seatCentreMm?: [number, number];
  /** The room the part keeps on a wall that its folder declares (`wall.fitMm`, the variant's own where it gives one), only
   * the figures it gives; the rest take the app's starting values (`declaredWallFitOf`, `mountToWall.fit.ts`). Absent: the
   * folder gives none. */
  wallFitMm?: Partial<LykillWallFit>;
  /** The part's folder in the peripheral catalog (`peripheralCatalog.ts` key); absent on an encoder. */
  partFolder?: string;
  /** The ids of the categories the part is listed under (`partCatalog.categories.ts`); absent on an encoder. */
  categories?: readonly string[];
  /** A PCB part's faces (its folder's `faced`): `single` mounts its one way, top or bottom; `double` also face up or down.
   * Absent on a part that is never soldered on a PCB. */
  faced?: PartFaced;
  /** Set where the part is one VARIANT of a folder that declares several (the lemon's wired and wireless, the KF128's
   * pin counts): the picker shows the folder's variants as ONE card with a dropdown, in the order the folder declares
   * them. Absent on a part that stands alone. */
  group?: WallPartGroup;
  /** The socket a rotary part's option is set in (its mount is that socket); absent on every other part. */
  socket?: string;
  /** Set on a rotary part's default option: the part set in each socket it can take as a part of the board, its `fits`
   * order, the first the default (this option itself). `optionInSocket` picks one. Absent on every other part. */
  socketOptions?: readonly WallPartOption[];
}

/** The folder a variant belongs to, as the picker's one card shows it. */
interface WallPartGroup {
  /** The folder (its `peripheralCatalog.ts` key): the variants of one folder are one group. */
  id: string;
  /** The card's name: the folder's shared `label`, else the folder's name. */
  name: string;
  /** What the dropdown (`sizes`) or the bar's Mounting entry (`mountings`) calls this variant: the variant's
   * `variantLabel`, else its label. */
  variantLabel: string;
  /** What the folder's variants are (`PartDeclaration.variantsAre`): sizes, picked under the card, or the faces one part
   * is mounted by, picked in the picker's bar. */
  variantsAre: 'sizes' | 'mountings';
}

/** Every option `option` can be set as: one per socket a rotary part takes, else `option` alone. */
export const socketOptionsOf = (option: WallPartOption): readonly WallPartOption[] => option.socketOptions ?? [option];

/** `option` set in `socket`: the option's own where `socket` is absent; throws, naming them, for a socket the part does
 * not take. */
export function optionInSocket(option: WallPartOption, socket: string | undefined): WallPartOption {
  if (socket === undefined) return option;
  const found = socketOptionsOf(option).find((o) => o.socket === socket);
  if (!found) throw new Error(`part ${option.value} does not take the socket ${socket}`);
  return found;
}

/** The sign a mount's x and z take on the way into the seated frame (see the header): -1 for a mount whose file has
 * the wall-facing end at its high z, else 1. */
export const mountFaceSign = (spec: WallPartMountSpec | null | undefined): 1 | -1 => (spec?.faceEnd === 'highZ' ? -1 : 1);

/** `box`, a box in `spec`'s file frame, in the seated frame: turned where `faceEnd` says. */
export function turnedBoxOf(box: PartBoxMm, spec: WallPartMountSpec | null | undefined): PartBoxMm {
  if (mountFaceSign(spec) === 1) return box;
  return { min: [-box.max[0], box.min[1], -box.max[2]], max: [-box.min[0], box.max[1], -box.min[2]] };
}
