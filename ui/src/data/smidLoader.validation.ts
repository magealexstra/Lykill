/**
 * The craft file's check at open (`validateSmidFile`): the file whole against its schema (`types/lykillSmid.ts`), every
 * field present with the right shape and nothing else in it, every size within the 400 mm limit, every part a catalog
 * part that a faceplate takes or a switch with its socket and its own cap (`switchPart`), each part's own box clearance,
 * where it has one, a board part's `fit`, a box big enough for its
 * joinery (`smidLoader.blocks.ts`). A Panel's panel has its mounting holes; a box's panels have none written, its holes
 * being the joinery's. Any panel may carry the Cutter's holes (`cutter`), each with its id, shape and size; their places
 * are not held to the panel (a hole off its panel is named in the collisions bar). A file failing any check is refused by a named `SmidValidationError` whose message is
 * the one plain line the collisions bar shows; nothing is defaulted, guessed or partly accepted.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  SMID_BOX_FACES, SMID_CORNERS_OF, SMID_MAX_SIZE_MM, SMID_SCREW_SIZES, SMID_SWITCH_KIND,
  type LykillSmid, type SmidBoxFace, type SmidOutline, type SmidPoint,
} from '../types/lykillSmid';
import type { ScrewHeadStyle } from '../types/keyboardTypes.fastenerMode';
import type { SwitchType } from '../types/keyboardTypes.catalogEnums';
import { KEY_PARTS } from './partCatalog';
import { findSocketModelEntry, isSocketVariantCompatible } from './socketVariants';
import { KEYCAP_FOOTPRINT_MM } from './keyPitch.footprints';
import { HOLE_SIZE_RANGE_MM } from '../types/keyboardTypes.holes';
import { SMID_PANEL_THICKNESS_MM } from './smidLoader.extent';
import { smidBlockFitLines } from './smidLoader.blocks';
import { PERIPHERAL_LIST } from './peripheralCatalog';
import { resolvedPartsOf, type ResolvedPart } from './peripheralCatalog.part';
import { FIT_BOX_FACES } from './boardLoader.validation.parts';

/** Thrown when a craft file fails a check: names the file and the field, and says what is wrong. */
export class SmidValidationError extends Error {
  constructor(source: string, field: string, detail: string) {
    super(`Craft file ${source} is refused: ${field} ${detail}`);
    this.name = 'SmidValidationError';
  }
}

/** The head recesses a box's screws take: the keyboard's two. */
const SCREW_HEAD_STYLES: readonly ScrewHeadStyle[] = ['counterbored', 'countersunk'];

/** How far an imported perimeter's extent may differ from the craft's length and width, mm. */
const EXTENT_TOLERANCE_MM = 0.01;

type Fields = Record<string, unknown>;

/** The checks of one file, each refusing with the file's name. */
function checksFor(source: string) {
  const fail = (field: string, detail: string): never => {
    throw new SmidValidationError(source, field, detail);
  };
  const got = (value: unknown): string => `; got ${JSON.stringify(value)}`;

  const object = (value: unknown, field: string): Fields => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(field, `must be an object${got(value)}`);
    return value as Fields;
  };
  /** The object's keys are exactly `required` plus any of `optional`. */
  const keys = (value: Fields, field: string, required: readonly string[], optional: readonly string[] = []): void => {
    for (const key of required) if (!(key in value)) fail(`${field}.${key}`, 'is missing');
    for (const key of Object.keys(value)) {
      if (!required.includes(key) && !optional.includes(key)) fail(`${field}.${key}`, 'is not a field of a craft file');
    }
  };
  const array = (value: unknown, field: string): unknown[] => {
    if (!Array.isArray(value)) fail(field, `must be an array${got(value)}`);
    return value as unknown[];
  };
  const text = (value: unknown, field: string): string => {
    if (typeof value !== 'string' || value === '') fail(field, `must be a non-empty string${got(value)}`);
    return value as string;
  };
  const finite = (value: unknown, field: string): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) fail(field, `must be a number${got(value)}`);
    return value as number;
  };
  const positive = (value: unknown, field: string, max: number): number => {
    const n = finite(value, field);
    if (n <= 0 || n > max) fail(field, `must be above 0 and at most ${max} mm${got(value)}`);
    return n;
  };
  const point = (value: unknown, field: string): SmidPoint => {
    const pair = array(value, field);
    if (pair.length !== 2) fail(field, `must be a point [x, y]${got(value)}`);
    return [finite(pair[0], `${field}[0]`), finite(pair[1], `${field}[1]`)];
  };
  const loop = (value: unknown, field: string): SmidPoint[] => {
    const points = array(value, field).map((p, i) => point(p, `${field}[${i}]`));
    if (points.length < 3) fail(field, `must be a closed loop of at least 3 points; got ${points.length}`);
    return points;
  };
  return { fail, object, keys, array, text, finite, positive, loop };
}

/** The catalog parts a faceplate takes: every option with a mounting (a socket set in the plate), by `kind:id`. */
let faceplateParts: Map<string, ResolvedPart> | null = null;
function faceplatePartsByKey(): Map<string, ResolvedPart> {
  if (faceplateParts) return faceplateParts;
  faceplateParts = new Map();
  for (const entry of PERIPHERAL_LIST) {
    if (!entry.part) continue;
    for (const option of resolvedPartsOf(entry.part)) {
      if (option.mounting) faceplateParts.set(`${option.kind}:${option.id}`, option);
    }
  }
  return faceplateParts;
}

/**
 * The file as a craft, or a `SmidValidationError`. `id` is the craft's folder name, which the file's `id` must equal;
 * `source` names the file in the refusal.
 */
export function validateSmidFile(raw: unknown, id: string, source: string): LykillSmid {
  const c = checksFor(source);
  const file = c.object(raw, 'the file');
  const kind = file.kind;
  if (kind !== 'panel' && kind !== 'box') c.fail('kind', `must be "panel" or "box"; got ${JSON.stringify(kind)}`);
  const isBox = kind === 'box';
  c.keys(file, 'the file', ['id', 'name', 'kind', 'size', 'panels', 'screwSize', ...(isBox ? ['screwHeadStyle', 'feet'] : [])]);

  if (c.text(file.id, 'id') !== id) c.fail('id', `must be the folder's name "${id}"; got ${JSON.stringify(file.id)}`);
  c.text(file.name, 'name');
  if (!SMID_SCREW_SIZES.includes(file.screwSize as never)) {
    c.fail('screwSize', `must be one of ${SMID_SCREW_SIZES.join(', ')}; got ${JSON.stringify(file.screwSize)}`);
  }

  const size = c.object(file.size, 'size');
  c.keys(size, 'size', isBox ? ['lengthMm', 'widthMm', 'heightMm'] : ['lengthMm', 'widthMm']);
  const lengthMm = c.positive(size.lengthMm, 'size.lengthMm', SMID_MAX_SIZE_MM);
  const widthMm = c.positive(size.widthMm, 'size.widthMm', SMID_MAX_SIZE_MM);
  const heightMm = isBox ? c.positive(size.heightMm, 'size.heightMm', SMID_MAX_SIZE_MM) : 0;

  if (isBox) {
    if (!SCREW_HEAD_STYLES.includes(file.screwHeadStyle as never)) {
      c.fail('screwHeadStyle', `must be one of ${SCREW_HEAD_STYLES.join(', ')}; got ${JSON.stringify(file.screwHeadStyle)}`);
    }
    const feet = c.object(file.feet, 'feet');
    c.keys(feet, 'feet', ['diameterMm', 'depthMm']);
    c.positive(feet.diameterMm, 'feet.diameterMm', SMID_MAX_SIZE_MM);
    c.positive(feet.depthMm, 'feet.depthMm', SMID_MAX_SIZE_MM);
  }

  // Each panel's rectangle extent on its own plane (x by y), from the craft's size.
  const extents: Record<string, [number, number]> = isBox
    ? {
      top: [lengthMm, widthMm], front: [lengthMm, heightMm], back: [lengthMm, heightMm],
      left: [widthMm - 2 * SMID_PANEL_THICKNESS_MM, heightMm], right: [widthMm - 2 * SMID_PANEL_THICKNESS_MM, heightMm],
    }
    : { top: [lengthMm, widthMm] };
  const panels = c.object(file.panels, 'panels');
  c.keys(panels, 'panels', isBox ? SMID_BOX_FACES : ['top']);

  const partIds = new Set<string>();
  const cutterIds = new Set<string>();
  for (const [face, [extentX, extentY]] of Object.entries(extents)) {
    const field = `panels.${face}`;
    const panel = c.object(panels[face], field);
    c.keys(panel, field, isBox ? ['outline', 'parts'] : ['outline', 'holes', 'parts'], ['cutter']);
    const bounds = outlineBounds(c, panel.outline, `${field}.outline`, isBox, extentX, extentY);

    if (!isBox) {
      c.array(panel.holes, `${field}.holes`).forEach((value, i) => {
        const holeField = `${field}.holes[${i}]`;
        const hole = c.object(value, holeField);
        c.keys(hole, holeField, ['x', 'y']);
        inside(c, c.finite(hole.x, `${holeField}.x`), c.finite(hole.y, `${holeField}.y`), bounds, holeField);
      });
    }

    // The Cutter's holes: each its id, centre, shape and size. A hole off its panel is the user's to move back: it is
    // drawn and named in the collisions bar, never refused here.
    if ('cutter' in panel) {
      c.array(panel.cutter, `${field}.cutter`).forEach((value, i) => {
        const holeField = `${field}.cutter[${i}]`;
        const hole = c.object(value, holeField);
        c.keys(hole, holeField, ['id', 'x', 'y', 'shape', 'sizeMm']);
        const holeId = c.text(hole.id, `${holeField}.id`);
        if (cutterIds.has(holeId)) c.fail(`${holeField}.id`, `"${holeId}" is used by another hole of the file`);
        cutterIds.add(holeId);
        c.finite(hole.x, `${holeField}.x`);
        c.finite(hole.y, `${holeField}.y`);
        if (hole.shape !== 'circle' && hole.shape !== 'square') c.fail(`${holeField}.shape`, `must be "circle" or "square"; got ${JSON.stringify(hole.shape)}`);
        const size = c.finite(hole.sizeMm, `${holeField}.sizeMm`);
        if (size < HOLE_SIZE_RANGE_MM.min || size > HOLE_SIZE_RANGE_MM.max) {
          c.fail(`${holeField}.sizeMm`, `must be ${HOLE_SIZE_RANGE_MM.min} to ${HOLE_SIZE_RANGE_MM.max} mm; got ${String(hole.sizeMm)}`);
        }
      });
    }

    c.array(panel.parts, `${field}.parts`).forEach((value, i) => {
      const partField = `${field}.parts[${i}]`;
      const part = c.object(value, partField);
      if (part.kind === SMID_SWITCH_KIND) {
        const partId = switchPart(c, part, partField, bounds);
        if (partIds.has(partId)) c.fail(`${partField}.id`, `"${partId}" is used by another part of the file`);
        partIds.add(partId);
        return;
      }
      // A corner part writes no x and no yaw: its corner sets both (`SmidCornerPart`).
      const isCornered = 'corner' in part;
      c.keys(part, partField, ['id', 'kind', 'type', 'y', ...(isCornered ? [] : ['x', 'yawDeg'])], ['socket', 'fit', 'corner', 'primaryFace']);
      const partId = c.text(part.id, `${partField}.id`);
      if (partIds.has(partId)) c.fail(`${partField}.id`, `"${partId}" is used by another part of the file`);
      partIds.add(partId);
      const key = `${c.text(part.kind, `${partField}.kind`)}:${c.text(part.type, `${partField}.type`)}`;
      const option = faceplatePartsByKey().get(key);
      if (!option) c.fail(partField, `names "${key}", which is no catalog part a faceplate takes`);
      if ('socket' in part) {
        const socket = c.text(part.socket, `${partField}.socket`);
        const sockets = option?.rotary?.fits.map((fit) => fit.socket) ?? [];
        if (!sockets.includes(socket)) {
          c.fail(`${partField}.socket`, sockets.length > 0
            ? `must be one of the part's sockets (${sockets.join(', ')}); got "${socket}"`
            : `is not taken: "${key}" has one socket, the one it is made for`);
        }
      }
      if ('fit' in part) fitOf(c, part.fit, `${partField}.fit`);
      if ('corner' in part || 'primaryFace' in part) {
        // A corner seat takes a box's wall panel and a mount with a second face.
        if (!option?.mount?.secondFace) c.fail(partField, `names a corner or a primary face, and "${key}" has one face`);
        const corners: readonly string[] = isBox ? SMID_CORNERS_OF[face as SmidBoxFace] : [];
        if ('corner' in part && !corners.includes(part.corner as string)) {
          c.fail(`${partField}.corner`, corners.length > 0
            ? `must be one of the panels ${face} meets at its ends (${corners.join(', ')}); got ${JSON.stringify(part.corner)}`
            : `is not taken: the ${face} panel has no corners`);
        }
        if ('primaryFace' in part && part.primaryFace !== 'second') c.fail(`${partField}.primaryFace`, `must be "second"; got ${JSON.stringify(part.primaryFace)}`);
      }
      if (isCornered) {
        // Its x is its corner's, at the panel's end: its y alone is the file's to keep on the panel.
        const y = c.finite(part.y, `${partField}.y`);
        if (y < bounds[1] || y > bounds[3]) c.fail(partField, `stands at y ${y}, off the panel`);
      } else {
        inside(c, c.finite(part.x, `${partField}.x`), c.finite(part.y, `${partField}.y`), bounds, partField);
        c.finite(part.yawDeg, `${partField}.yawDeg`);
      }
    });
  }

  // A box whose joinery does not fit it is the wrong file, not a box to draw.
  const craft = raw as LykillSmid;
  const [misfit] = smidBlockFitLines(craft);
  if (misfit !== undefined) c.fail('size', misfit);
  return craft;
}

type Checks = ReturnType<typeof checksFor>;

/** A panel's bounds on its plane, `[minX, minY, maxX, maxY]`: what its holes and parts must stand within. */
type Bounds = [number, number, number, number];

/** Checks one outline against the panel's extent and returns its bounds. A box panel takes the rectangle only. */
function outlineBounds(c: Checks, value: unknown, field: string, isBox: boolean, extentX: number, extentY: number): Bounds {
  const outline = c.object(value, field);
  const shape = outline.shape as SmidOutline['shape'] | undefined;
  if (shape === 'rectangle') {
    c.keys(outline, field, ['shape', 'cornerRadiusMm']);
    const radius = c.finite(outline.cornerRadiusMm, `${field}.cornerRadiusMm`);
    // A box's panels are sized, never shaped.
    if (isBox && radius !== 0) c.fail(`${field}.cornerRadiusMm`, `must be 0 on a box panel; got ${radius}`);
    const maxRadius = Math.min(extentX, extentY) / 2;
    if (radius < 0 || radius > maxRadius) c.fail(`${field}.cornerRadiusMm`, `must be 0 to ${maxRadius} mm on this panel; got ${radius}`);
    return [-extentX / 2, -extentY / 2, extentX / 2, extentY / 2];
  }
  if (shape === 'imported' && !isBox) {
    c.keys(outline, field, ['shape', 'perimeter', 'holes', 'source']);
    c.text(outline.source, `${field}.source`);
    const perimeter = c.loop(outline.perimeter, `${field}.perimeter`);
    c.array(outline.holes, `${field}.holes`).forEach((hole, i) => c.loop(hole, `${field}.holes[${i}]`));
    const xs = perimeter.map(([x]) => x);
    const ys = perimeter.map(([, y]) => y);
    const bounds: Bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const spanX = bounds[2] - bounds[0];
    const spanY = bounds[3] - bounds[1];
    if (Math.abs(spanX - extentX) > EXTENT_TOLERANCE_MM || Math.abs(spanY - extentY) > EXTENT_TOLERANCE_MM) {
      c.fail(`${field}.perimeter`, `spans ${spanX.toFixed(2)} x ${spanY.toFixed(2)} mm, not the craft's ${extentX} x ${extentY} mm`);
    }
    return bounds;
  }
  return c.fail(`${field}.shape`, isBox
    ? `must be "rectangle" on a box panel; got ${JSON.stringify(outline.shape)}`
    : `must be "rectangle" or "imported"; got ${JSON.stringify(outline.shape)}`);
}

/** Checks one switch on a panel (`SmidSwitchPart`) and returns its id: its standard one of the catalog's, its socket a
 * socket that standard takes with a model for it, its cap profile one of the app's, its cap's units above 0, and its
 * place on the panel. */
function switchPart(c: Checks, part: Fields, field: string, bounds: Bounds): string {
  c.keys(part, field, ['id', 'kind', 'type', 'socket', 'keycapProfile', 'unitWidth', 'unitHeight', 'x', 'y', 'yawDeg'], ['fit']);
  const id = c.text(part.id, `${field}.id`);
  const type = c.text(part.type, `${field}.type`);
  if (!Object.prototype.hasOwnProperty.call(KEY_PARTS, type)) {
    c.fail(`${field}.type`, `must be one of the switch standards (${Object.keys(KEY_PARTS).join(', ')}); got "${type}"`);
  }
  const switchType = type as SwitchType;
  const socket = c.text(part.socket, `${field}.socket`);
  if (!isSocketVariantCompatible(socket, switchType) || findSocketModelEntry(socket, switchType) === undefined) {
    c.fail(`${field}.socket`, `must be a socket ${switchType} takes, with a model for it; got "${socket}"`);
  }
  const profile = c.text(part.keycapProfile, `${field}.keycapProfile`);
  if (!Object.prototype.hasOwnProperty.call(KEYCAP_FOOTPRINT_MM, profile)) {
    c.fail(`${field}.keycapProfile`, `must be one of the keycap profiles (${Object.keys(KEYCAP_FOOTPRINT_MM).join(', ')}); got "${profile}"`);
  }
  for (const axis of ['unitWidth', 'unitHeight'] as const) {
    if (c.finite(part[axis], `${field}.${axis}`) <= 0) c.fail(`${field}.${axis}`, `must be above 0 units; got ${String(part[axis])}`);
  }
  if ('fit' in part) fitOf(c, part.fit, `${field}.fit`);
  inside(c, c.finite(part.x, `${field}.x`), c.finite(part.y, `${field}.y`), bounds, field);
  c.finite(part.yawDeg, `${field}.yawDeg`);
  return id;
}

/** Checks a part's own box clearance: `box` alone, naming faces of the clearance, each mm not below 0. */
function fitOf(c: Checks, value: unknown, field: string): void {
  const fit = c.object(value, field);
  c.keys(fit, field, ['box']);
  const box = c.object(fit.box, `${field}.box`);
  c.keys(box, `${field}.box`, [], FIT_BOX_FACES);
  for (const [face, mm] of Object.entries(box)) {
    if (c.finite(mm, `${field}.box.${face}`) < 0) c.fail(`${field}.box.${face}`, `must not be below 0; got ${String(mm)}`);
  }
}

/** Refuses a point outside the panel's bounds. */
function inside(c: Checks, x: number, y: number, [minX, minY, maxX, maxY]: Bounds, field: string): void {
  if (x < minX || x > maxX || y < minY || y > maxY) c.fail(field, `stands at (${x}, ${y}), off the panel`);
}
