/**
 * The pictures of the preset badge: a top-down outline of a board or of a thumb cluster,
 * drawn from the file itself. Each key is a rectangle of its `unitWidth` x `unitHeight` units at the file's
 * seat (`x`, `y`) turned by its `rotationDeg`, so a new file gets its picture for free and the picture is the
 * file by construction. The files are right-handed, Z-up, in mm; the picture is the view from above, so the
 * file's Y is drawn up the page.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { ThumbClusterFile, ThumbClusterHandSide } from '@/types/thumbCluster';
import type { LykillSide } from '@/types/lykillBoard.side';

interface SvgSwitchRect {
  id: string;
  /** The key's centre, picture coordinates (mm, Y down). */
  x: number;
  y: number;
  /** The drawn size, mm. */
  width: number;
  height: number;
  /** The turn as the picture's `rotate()` takes it (degrees, clockwise on the page). */
  rotationDeg: number;
  isThumb: boolean;
}

export interface SvgLayoutGeometry {
  switches: SvgSwitchRect[];
  viewBox: string;
}

/** One key unit, mm. */
const UNIT_MM = 19.05;
/** What is taken off a key's drawn size so neighbours on a tight pitch (Choc) stay apart. */
const KEY_CLEARANCE_MM = 3.5;
/** The space between the two bodies of a split board, mm. */
const BODY_GAP_MM = 12;
/** The space around the keys in the viewBox, mm. */
const MARGIN_MM = 6;
/** The viewBox of a file with no keys. */
const EMPTY_VIEW_BOX = '0 0 40 30';

interface Seat {
  id: string;
  x: number;
  y: number;
  rotationDeg: number;
  unitWidth: number;
  unitHeight: number;
  isThumb: boolean;
}

/** One seat as a rectangle of the picture: Y flipped to run down the page, the turn reversed with it. */
function rectOf(seat: Seat): SvgSwitchRect {
  return {
    id: seat.id,
    x: seat.x,
    y: -seat.y,
    width: Math.max(seat.unitWidth * UNIT_MM - KEY_CLEARANCE_MM, 1),
    height: Math.max(seat.unitHeight * UNIT_MM - KEY_CLEARANCE_MM, 1),
    rotationDeg: -seat.rotationDeg,
    isThumb: seat.isThumb,
  };
}

interface Extent { minX: number; minY: number; maxX: number; maxY: number }

/** The box that holds every rectangle, turned corners included; null when there are none. */
function extentOf(rects: SvgSwitchRect[]): Extent | null {
  if (rects.length === 0) return null;
  const box: Extent = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const r of rects) {
    const rad = (r.rotationDeg * Math.PI) / 180;
    const halfW = (Math.abs(Math.cos(rad)) * r.width + Math.abs(Math.sin(rad)) * r.height) / 2;
    const halfH = (Math.abs(Math.sin(rad)) * r.width + Math.abs(Math.cos(rad)) * r.height) / 2;
    box.minX = Math.min(box.minX, r.x - halfW);
    box.maxX = Math.max(box.maxX, r.x + halfW);
    box.minY = Math.min(box.minY, r.y - halfH);
    box.maxY = Math.max(box.maxY, r.y + halfH);
  }
  return box;
}

/** The rectangles with a viewBox fitted to them and a margin around. */
function fitted(switches: SvgSwitchRect[]): SvgLayoutGeometry {
  const box = extentOf(switches);
  if (!box) return { switches, viewBox: EMPTY_VIEW_BOX };
  const minX = box.minX - MARGIN_MM;
  const minY = box.minY - MARGIN_MM;
  const width = box.maxX - box.minX + 2 * MARGIN_MM;
  const height = box.maxY - box.minY + 2 * MARGIN_MM;
  return { switches, viewBox: `${minX} ${minY} ${width} ${height}` };
}

const BODY_ORDER: LykillSide[] = ['left', 'center', 'right'];

/**
 * The picture of a board, from its file's switches. Each body keeps its own origin in the file, so the bodies
 * of a split board are set side by side (left, then centre, then right) with a gap between. A thumb key is
 * marked as one.
 */
export function boardSvgGeometryOf(board: LykillBoard): SvgLayoutGeometry {
  const placed: SvgSwitchRect[] = [];
  let cursorX: number | null = null;
  for (const side of BODY_ORDER) {
    const body = board.switches
      .filter((sw) => sw.side === side)
      .map((sw) => rectOf({
        id: sw.id,
        x: sw.x,
        y: sw.y,
        rotationDeg: sw.rotationDeg,
        unitWidth: sw.unitWidth ?? 1,
        unitHeight: sw.unitHeight ?? 1,
        isThumb: sw.isThumb === true,
      }));
    const box = extentOf(body);
    if (!box) continue;
    const shift: number = cursorX === null ? 0 : cursorX + BODY_GAP_MM - box.minX;
    for (const r of body) placed.push({ ...r, x: r.x + shift });
    cursorX = box.maxX + shift;
  }
  return fitted(placed);
}

/**
 * The picture of one hand of a thumb cluster file, from its keys' seats in the primary key's frame. The
 * every key is a thumb key.
 */
export function clusterSvgGeometryOf(file: ThumbClusterFile, hand: ThumbClusterHandSide): SvgLayoutGeometry {
  const shape = file.hands[hand];
  if (!shape) return fitted([]);
  return fitted(shape.keys.map((key) => rectOf({
    id: key.keyId,
    x: key.position[0],
    y: key.position[1],
    rotationDeg: key.rotationDeg,
    unitWidth: key.unitWidth,
    unitHeight: key.unitHeight,
    isThumb: true,
  })));
}
