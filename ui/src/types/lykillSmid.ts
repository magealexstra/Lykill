// lykillSmid.ts
// The lykill-smid.json schema: these types are it. A craft is flat building beside the keyboards, a PANEL (one
// faceplate, sized and shaped, with mounting holes) or a BOX (five faceplates, the front and the back carrying the
// corner blocks the others screw into, closed by the baseplate). A craft is not a board: it has no matrix, no hand and
// no pose; a switch on it is a part of its panel (`SmidSwitchPart`), standing as a key stands on a flat board.
//
// Coordinates: right-handed, mm, each panel in its own plane, seen from outside with its outer face toward the
// viewer: x to the right, y up. A rectangle's origin is its centre; an imported outline keeps its drawing's own
// origin. On a box, the top runs x along the length and y along the width (away from the front); the front and back
// run x along the length and y up the height; the left and right run x along the width and y up the height.
import type { ScrewHeadStyle } from './keyboardTypes.fastenerMode';
import type { KeycapProfile, SocketVariant, SwitchType } from './keyboardTypes.catalogEnums';
import type { HoleShape } from './keyboardTypes.holes';
import type { LykillPartFit } from './lykillBoard.partSeat';

/** The two kinds of craft. */
export type LykillSmidKind = 'panel' | 'box';

/** The largest a craft is in any direction, mm. */
export const SMID_MAX_SIZE_MM = 400;

/** The panel a Panel is, and the five a Box is: the top, and the four sides between the top and the baseplate. */
export type SmidBoxFace = 'top' | 'front' | 'back' | 'left' | 'right';

export const SMID_BOX_FACES: readonly SmidBoxFace[] = ['top', 'front', 'back', 'left', 'right'];

/** A box's corners, by the wall panel a corner is seen from: the two panels it meets at its ends (the front's and the
 * back's the left and the right, the left's and the right's the front and the back); the top has none. */
export const SMID_CORNERS_OF: Readonly<Record<SmidBoxFace, readonly SmidBoxFace[]>> = {
  top: [], front: ['left', 'right'], back: ['left', 'right'], left: ['front', 'back'], right: ['front', 'back'],
};

/** The screw sizes a craft is fastened with: the screw control's choices. */
export type SmidScrewSize = 'M2' | 'M2.5' | 'M3';

export const SMID_SCREW_SIZES: readonly SmidScrewSize[] = ['M2', 'M2.5', 'M3'];

/** A point on a panel's own plane, mm: `[x, y]`. */
export type SmidPoint = [number, number];

/**
 * The built-in outline: a rectangle with rounded corners, centred on the panel's origin. Its extent is not written
 * here: a Panel's is the craft's length by width; a box panel's is the box's size on that face, by the edge rule (the
 * top and the baseplate cover the full footprint, the front and back run the full length between them, the left and
 * right fit between the front and back).
 */
export interface SmidRectangleOutline {
  shape: 'rectangle';
  cornerRadiusMm: number;
}

/**
 * An outline imported from a drawing, as the DXF reader returns it (`data/dxf`, `DxfPanelLoops`): the perimeter
 * counter-clockwise, every cut-out hole clockwise, in the drawing's own coordinates, and the drawing's name. A Panel
 * only. Its extent is the craft's length by width.
 */
interface SmidImportedOutline {
  shape: 'imported';
  perimeter: SmidPoint[];
  holes: SmidPoint[][];
  source: string;
}

export type SmidOutline = SmidRectangleOutline | SmidImportedOutline;

/** A Panel's mounting hole: a screw's clearance hole through the panel at its centre, sized by the craft's screw size. */
export interface SmidMountingHole {
  x: number;
  y: number;
}

/** A part's place on its panel's plane: its centre, mm, and its turn about the panel's normal, counter-clockwise,
 * degrees. */
export interface SmidPartPlace {
  x: number;
  y: number;
  yawDeg: number;
}

/**
 * What every part on a panel writes, set in the panel as a faceplate socket.
 *
 * - `id`: the instance's own, unique in the file.
 * - `kind`, `type`: the peripheral catalog part, its kind and its option's id (`powerSwitch` and `rocker`).
 * - `socket`: the socket it is set in, one of the part's own; absent, the socket the part is made for.
 * - `y`: its centre's y on the panel's plane.
 * - `fit`: this instance's own box clearance over its declared one (the Part fit card, as a board's part carries it);
 *   absent, the declared numbers.
 * - `primaryFace`: `second` where the mount's second face is the one flush in its panel; absent, its end face.
 */
interface SmidPartCommon {
  id: string;
  kind: string;
  type: string;
  socket?: string;
  y: number;
  fit?: LykillPartFit;
  primaryFace?: 'second';
}

/** A part of its own panel alone: `x` its centre's x on the panel's plane, `yawDeg` its turn about the panel's normal,
 * counter-clockwise. */
export interface SmidPanelPart extends SmidPartCommon {
  x: number;
  yawDeg: number;
  corner?: undefined;
}

/** On a box's wall panel, a part whose mount has a second face seated in a corner: `corner` the panel it meets there
 * (`SMID_CORNERS_OF`), its primary face flush in its own panel and its second face on that panel's outside. It writes no
 * x and no yaw: the corner sets both, read off the box as it is every time the part is placed
 * (`craftPartPlaceOf`, `craftPanel.corner.ts`); its `y` slides it along the corner. */
export interface SmidCornerPart extends SmidPartCommon {
  corner: SmidBoxFace;
  x?: undefined;
  yawDeg?: undefined;
}

/** What a switch on a panel wears: its own keycap profile and its cap's size in units along the panel's x
 * (`unitWidth`) and y (`unitHeight`), as a key on a board writes them. */
export type SmidSwitchCap = Pick<SmidSwitchPart, 'keycapProfile' | 'unitWidth' | 'unitHeight'>;

/**
 * A keyboard switch on a panel, as a key stands on a flat board: the switch, its socket set flush in the panel and its
 * keycap, at `x`, `y` and `yawDeg` on its panel alone.
 *
 * - `kind`: `switch`; `type`: the switch standard (`MX`, `ChocV1`, `ChocV2`, `KS33`); `socket`: the socket variant it
 *   sits in, one its standard takes.
 * - `keycapProfile`, `unitWidth`, `unitHeight`: its own cap (`SmidSwitchCap`); every switch writes its own, the craft
 *   has none of its own.
 * - `fit`: its own box clearance, as every part's.
 */
export interface SmidSwitchPart {
  id: string;
  kind: typeof SMID_SWITCH_KIND;
  type: SwitchType;
  socket: SocketVariant;
  keycapProfile: KeycapProfile;
  unitWidth: number;
  unitHeight: number;
  x: number;
  y: number;
  yawDeg: number;
  fit?: LykillPartFit;
  corner?: undefined;
  primaryFace?: undefined;
}

/** The kind a switch on a panel writes. */
export const SMID_SWITCH_KIND = 'switch';

/** One part on a panel: of its panel alone, seated in a corner, or a switch. */
export type SmidPart = SmidPanelPart | SmidCornerPart | SmidSwitchPart;

/** Whether `part` is a switch (`SmidSwitchPart`). */
export const isSmidSwitch = (part: SmidPart): part is SmidSwitchPart => part.kind === SMID_SWITCH_KIND;

/**
 * One hole the Cutter cuts through a panel (`components/viewport/holes`): cut through the panel's body alone, before its
 * parts' sockets and its joinery join it, so a socket, a boss or a block standing in its circle is left whole.
 *
 * - `id`: the hole's own, unique in the file.
 * - `x`, `y`: its centre on the panel's plane.
 * - `shape`: a circle or a square, the square's sides on the panel's axes; `sizeMm`: the circle's diameter or the
 *   square's side, the hole cut, exactly (nothing is added to it).
 */
export interface SmidCutterHole {
  id: string;
  x: number;
  y: number;
  shape: HoleShape;
  sizeMm: number;
}

/** A hole's place on its panel's plane, mm. */
export type CraftHolePlace = Pick<SmidCutterHole, 'x' | 'y'>;

/** What a hole is: its shape and size. */
export type CraftHoleShape = Pick<SmidCutterHole, 'shape' | 'sizeMm'>;

/** One faceplate: its outline, its parts, and the Cutter's holes through it (`cutter`; absent: none). */
export interface SmidPanel<O extends SmidOutline = SmidOutline> {
  outline: O;
  parts: SmidPart[];
  cutter?: SmidCutterHole[];
}

/** A Panel's faceplate: with its mounting holes. A box's holes are its joinery's, fixed, and are not written. */
interface SmidHoledPanel extends SmidPanel {
  holes: SmidMountingHole[];
}

/** The baseplate's feet: the bumpons' diameter and the depth of their pockets, placed by the baseplate's rule. */
interface SmidFeet {
  diameterMm: number;
  depthMm: number;
}

interface SmidCommon {
  /** The craft's folder name under `assets/smid/`. */
  id: string;
  name: string;
  screwSize: SmidScrewSize;
}

/** A Panel: one faceplate, sized and shaped, with mounting holes; no walls, no base. */
interface LykillSmidPanel extends SmidCommon {
  kind: 'panel';
  size: { lengthMm: number; widthMm: number };
  panels: { top: SmidHoledPanel };
}

/**
 * A Box: five rectangular faceplates, the front and back each carrying four corner blocks, the left, right and top screwed
 * into the blocks and the baseplate inside the walls with its feet (`data/smidLoader.blocks.ts`). `screwHeadStyle` is
 * every screw's head recess, the baseplate's included.
 */
interface LykillSmidBox extends SmidCommon {
  kind: 'box';
  size: { lengthMm: number; widthMm: number; heightMm: number };
  panels: Record<SmidBoxFace, SmidPanel<SmidRectangleOutline>>;
  screwHeadStyle: ScrewHeadStyle;
  feet: SmidFeet;
}

/** A `lykill-smid.json` file. */
export type LykillSmid = LykillSmidPanel | LykillSmidBox;
