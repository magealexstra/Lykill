/**
 * craftPanelEdits.ts -- the Plate tab's edits of a craft's top panel, each a pure function from the file to the edited
 * file: its size (the rectangle's width and depth), its corner radius, a Panel's mounting hole pattern (a hole in each
 * corner at an inset) and its screw size. A Panel's rectangle is its `top`, and so is a Box's top; both are rectangles
 * here (an imported outline's size is read-only). A Box's holes are its joinery's and are not edited here.
 * `withImportedOutline` replaces a Panel's outline with the loops of a drawing.
 *
 * Width is the craft's `lengthMm` (x on the panel's plane), depth its `widthMm` (y).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  LykillSmid, SmidMountingHole, SmidPanel, SmidPoint, SmidRectangleOutline, SmidScrewSize,
} from '@/types/lykillSmid';

/** A Panel's file: the kind with mounting holes. */
export type CraftPanelFile = Extract<LykillSmid, { kind: 'panel' }>;
import type { DxfPanelLoops } from '@/data/dxf';

/** The ranges the Plate tab's sliders run over, mm. */
export const PANEL_SIZE_MIN_MM = 20;
export const PANEL_SIZE_MAX_MM = 400;
export const CORNER_RADIUS_MAX_MM = 20;
export const HOLE_INSET_MIN_MM = 4;
export const HOLE_INSET_MAX_MM = 20;

/** The values a panel starts at and Reset returns to. */
export const DECLARED_PANEL = {
  lengthMm: 100, widthMm: 60, cornerRadiusMm: 3, holeInsetMm: 6, screwSize: 'M3',
} as const satisfies { lengthMm: number; widthMm: number; cornerRadiusMm: number; holeInsetMm: number; screwSize: SmidScrewSize };

/** How far a hole's position may differ from the corner pattern's and still be read as it, mm. */
const PATTERN_TOLERANCE_MM = 0.001;

/** A hole in each corner of a `lengthMm` by `widthMm` panel, `insetMm` in from both edges (held to the panel's half). */
function cornerHoles(lengthMm: number, widthMm: number, insetMm: number): SmidMountingHole[] {
  const inset = Math.min(insetMm, lengthMm / 2, widthMm / 2);
  const x = lengthMm / 2 - inset;
  const y = widthMm / 2 - inset;
  return [{ x: -x, y: -y }, { x, y: -y }, { x: -x, y }, { x, y }];
}

/** How a panel's mounting holes are laid: a hole in each corner at one inset, none, or as the file places them. */
type HolePattern = { kind: 'corners'; insetMm: number } | { kind: 'none' } | { kind: 'custom'; count: number };

/** The top panel as a rectangle, or null when its outline is imported. */
export function rectangleTopOf(file: LykillSmid): SmidPanel<SmidRectangleOutline> | null {
  const { outline } = file.panels.top;
  return outline.shape === 'rectangle' ? { ...file.panels.top, outline } : null;
}

/** The hole pattern of a Panel's panel. */
export function holePatternOf(file: CraftPanelFile): HolePattern {
  const { holes } = file.panels.top;
  if (holes.length === 0) return { kind: 'none' };
  const { lengthMm, widthMm } = file.size;
  const insetMm = lengthMm / 2 - Math.abs(holes[0].x);
  const corners = cornerHoles(lengthMm, widthMm, insetMm);
  const isCorners = holes.length === 4 && corners.every((c) => holes.some((h) => (
    Math.abs(h.x - c.x) < PATTERN_TOLERANCE_MM && Math.abs(h.y - c.y) < PATTERN_TOLERANCE_MM
  )));
  return isCorners && Math.abs(insetMm - (widthMm / 2 - Math.abs(holes[0].y))) < PATTERN_TOLERANCE_MM
    ? { kind: 'corners', insetMm }
    : { kind: 'custom', count: holes.length };
}

/** `file` with its top panel's rectangle outline replaced by `outline`, a Panel's holes `holes` (its own unless given). */
function withTopOutline(file: LykillSmid, outline: SmidRectangleOutline, holes?: SmidMountingHole[]): LykillSmid {
  return file.kind === 'panel'
    ? { ...file, panels: { top: { ...file.panels.top, outline, holes: holes ?? file.panels.top.holes } } }
    : { ...file, panels: { ...file.panels, top: { ...file.panels.top, outline } } };
}

/**
 * `file` at width `lengthMm` and depth `widthMm`. The corner radius is held to half the smaller side, and a Panel's
 * corner hole pattern keeps its inset on the new size; holes laid otherwise stay where they are.
 */
export function withPanelSize(file: LykillSmid, lengthMm: number, widthMm: number): LykillSmid {
  const top = rectangleTopOf(file);
  if (top === null) throw new Error('an imported outline has no size to set');
  const outline = { ...top.outline, cornerRadiusMm: Math.min(top.outline.cornerRadiusMm, lengthMm / 2, widthMm / 2) };
  if (file.kind === 'box') return withTopOutline({ ...file, size: { ...file.size, lengthMm, widthMm } }, outline);
  const pattern = holePatternOf(file);
  return withTopOutline(
    { ...file, size: { ...file.size, lengthMm, widthMm } },
    outline,
    pattern.kind === 'corners' ? cornerHoles(lengthMm, widthMm, pattern.insetMm) : undefined,
  );
}

/** `file` with its top panel's corners rounded to `cornerRadiusMm`. */
export function withCornerRadius(file: LykillSmid, cornerRadiusMm: number): LykillSmid {
  const top = rectangleTopOf(file);
  if (top === null) throw new Error('an imported outline has no corner radius to set');
  return withTopOutline(file, { ...top.outline, cornerRadiusMm });
}

/** A Panel `file` with a hole in each corner at `insetMm`, or with no holes (`null`). A box's holes are its joinery's. */
export function withCornerHoles(file: LykillSmid, insetMm: number | null): LykillSmid {
  if (file.kind !== 'panel') throw new Error('only a Panel has mounting holes to set');
  const holes = insetMm === null ? [] : cornerHoles(file.size.lengthMm, file.size.widthMm, insetMm);
  return { ...file, panels: { top: { ...file.panels.top, holes } } };
}

/**
 * A Panel `file` with its outline replaced by the drawing's `loops`: the perimeter and cut-outs as drawn, the craft's
 * size the perimeter's extent. The reader keeps the drawing's own coordinates; they are moved so the perimeter's
 * bounding box is centred on the panel's origin, where a rectangle of that size is, so an imported panel lands where
 * the built-in one is drawn. The parts stay where they were on the panel's plane. The mounting holes are the drawing's
 * cut-outs, so the rectangle's hole pattern goes. A Box's panels are rectangles and take no outline.
 */
export function withImportedOutline(file: LykillSmid, loops: DxfPanelLoops): LykillSmid {
  if (file.kind !== 'panel') throw new Error('only a Panel takes an imported outline');
  const xs = loops.perimeter.map(([x]) => x);
  const ys = loops.perimeter.map(([, y]) => y);
  const lengthMm = Math.max(...xs) - Math.min(...xs);
  const widthMm = Math.max(...ys) - Math.min(...ys);
  const centreX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const centreY = (Math.max(...ys) + Math.min(...ys)) / 2;
  const centred = (loop: readonly SmidPoint[]): SmidPoint[] => loop.map(([x, y]) => [x - centreX, y - centreY]);
  return {
    ...file,
    size: { lengthMm, widthMm },
    panels: {
      top: {
        ...file.panels.top,
        outline: { shape: 'imported', perimeter: centred(loops.perimeter), holes: loops.holes.map(centred), source: loops.source },
        holes: [],
      },
    },
  };
}

/** `file` fastened with `screwSize`. */
export function withScrewSize(file: LykillSmid, screwSize: SmidScrewSize): LykillSmid {
  return { ...file, screwSize };
}
