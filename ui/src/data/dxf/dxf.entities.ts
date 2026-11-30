/**
 * Turns the model space's entities into pieces: LINE, ARC, CIRCLE, LWPOLYLINE, POLYLINE (with bulges) and SPLINE,
 * each a polyline in millimetres. A piece is `closed` when the entity closes on itself (a circle, a closed
 * polyline); the rest are open runs the loop step chains. Any other entity type refuses the file by name.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { groupNumber, parseNumber, type DxfGroup, type DxfRawEntity } from './dxf.groups';
import { sampleArc, sampleBulge, sampleCircle, sampleSpline, type DxfSplineData } from './dxf.sample';
import { DxfRefusalError, type Point2 } from './dxf.types';

/** One entity as a polyline in millimetres. */
export interface DxfPiece {
  points: Point2[];
  closed: boolean;
}

/** A polyline flag bit: the polyline closes. */
const POLYLINE_CLOSED = 1;

/** The POLYLINE flag bits that make it something other than a plain run of vertices: curve-fit (2), spline-fit (4),
 * polygon mesh (16), mesh closed in N (32) and polyface mesh (64). */
const POLYLINE_NOT_PLAIN = 2 | 4 | 16 | 32 | 64;

const required = (groups: readonly DxfGroup[], code: number, type: string): number => {
  const value = groupNumber(groups, code);
  if (value === null) throw new DxfRefusalError(`a ${type} in the DXF lacks its group ${code}`);
  return value;
};

/** True when the entity's own plane is mirrored (extrusion toward -Z), so its x runs the other way in the drawing.
 * An extrusion that is neither +Z nor -Z is a tilted plane and refuses. */
function isMirrored(groups: readonly DxfGroup[], type: string): boolean {
  const ex = groupNumber(groups, 210) ?? 0;
  const ey = groupNumber(groups, 220) ?? 0;
  const ez = groupNumber(groups, 230) ?? 1;
  if (Math.abs(ex) > 1e-9 || Math.abs(ey) > 1e-9 || Math.abs(Math.abs(ez) - 1) > 1e-9) {
    throw new DxfRefusalError(`a ${type} in the DXF lies on a tilted plane; the drawing must be flat`);
  }
  return ez < 0;
}

const scaled = (point: Point2, scale: number): Point2 => [point[0] * scale, point[1] * scale];

function linePiece(groups: readonly DxfGroup[], scale: number): DxfPiece {
  const a: Point2 = [required(groups, 10, 'LINE'), required(groups, 20, 'LINE')];
  const b: Point2 = [required(groups, 11, 'LINE'), required(groups, 21, 'LINE')];
  return { points: [scaled(a, scale), scaled(b, scale)], closed: false };
}

function arcPiece(groups: readonly DxfGroup[], scale: number): DxfPiece {
  const mirrored = isMirrored(groups, 'ARC');
  const cx = required(groups, 10, 'ARC') * (mirrored ? -1 : 1);
  const cy = required(groups, 20, 'ARC');
  const radius = required(groups, 40, 'ARC');
  let startDeg = required(groups, 50, 'ARC');
  let endDeg = required(groups, 51, 'ARC');
  if (mirrored) [startDeg, endDeg] = [180 - endDeg, 180 - startDeg];
  if (radius <= 0) throw new DxfRefusalError('an ARC in the DXF has no radius');
  let sweepDeg = endDeg - startDeg;
  while (sweepDeg <= 0) sweepDeg += 360;
  const toRad = Math.PI / 180;
  const points = sampleArc(scaled([cx, cy], scale), radius * scale, startDeg * toRad, sweepDeg * toRad);
  return { points, closed: false };
}

function circlePiece(groups: readonly DxfGroup[], scale: number): DxfPiece {
  const mirrored = isMirrored(groups, 'CIRCLE');
  const cx = required(groups, 10, 'CIRCLE') * (mirrored ? -1 : 1);
  const cy = required(groups, 20, 'CIRCLE');
  const radius = required(groups, 40, 'CIRCLE');
  if (radius <= 0) throw new DxfRefusalError('a CIRCLE in the DXF has no radius');
  return { points: sampleCircle(scaled([cx, cy], scale), radius * scale), closed: true };
}

interface PolylineVertex {
  point: Point2;
  bulge: number;
}

/** The vertices as one polyline: each bulge becomes its arc, and a closed polyline ends on its first vertex's
 * point without repeating it. */
function polylinePiece(vertices: readonly PolylineVertex[], closed: boolean, type: string, scale: number): DxfPiece {
  if (vertices.length < 2) throw new DxfRefusalError(`a ${type} in the DXF has fewer than two vertices`);
  const points: Point2[] = [scaled(vertices[0].point, scale)];
  const segments = closed ? vertices.length : vertices.length - 1;
  for (let i = 0; i < segments; i++) {
    const from = scaled(vertices[i].point, scale);
    const to = scaled(vertices[(i + 1) % vertices.length].point, scale);
    points.push(...sampleBulge(from, to, vertices[i].bulge).slice(1));
  }
  if (closed) points.pop();
  return { points, closed };
}

function lwPolylinePiece(groups: readonly DxfGroup[], scale: number): DxfPiece {
  const mirrored = isMirrored(groups, 'LWPOLYLINE');
  const vertices: PolylineVertex[] = [];
  for (const g of groups) {
    if (g.code === 10) vertices.push({ point: [parseNumber(g.value, 10) * (mirrored ? -1 : 1), NaN], bulge: 0 });
    else if (g.code === 20 && vertices.length > 0) vertices[vertices.length - 1].point[1] = parseNumber(g.value, 20);
    else if (g.code === 42 && vertices.length > 0) vertices[vertices.length - 1].bulge = parseNumber(g.value, 42) * (mirrored ? -1 : 1);
  }
  if (vertices.some((v) => Number.isNaN(v.point[1]))) throw new DxfRefusalError('a LWPOLYLINE in the DXF has a vertex without a y');
  const declared = groupNumber(groups, 90);
  if (declared !== null && declared !== vertices.length) {
    throw new DxfRefusalError(`a LWPOLYLINE in the DXF declares ${declared} vertices and holds ${vertices.length}`);
  }
  const flags = groupNumber(groups, 70) ?? 0;
  return polylinePiece(vertices, (flags & POLYLINE_CLOSED) !== 0, 'LWPOLYLINE', scale);
}

function polylineEntityPiece(entity: DxfRawEntity, scale: number): DxfPiece {
  const flags = groupNumber(entity.groups, 70) ?? 0;
  if ((flags & POLYLINE_NOT_PLAIN) !== 0) {
    throw new DxfRefusalError('a POLYLINE in the DXF is a curve-fit, spline-fit or mesh polyline; only plain polylines are read');
  }
  const mirrored = isMirrored(entity.groups, 'POLYLINE');
  const vertices = entity.vertices.map((v): PolylineVertex => ({
    point: [required(v, 10, 'POLYLINE vertex') * (mirrored ? -1 : 1), required(v, 20, 'POLYLINE vertex')],
    bulge: (groupNumber(v, 42) ?? 0) * (mirrored ? -1 : 1),
  }));
  return polylinePiece(vertices, (flags & POLYLINE_CLOSED) !== 0, 'POLYLINE', scale);
}

function splinePiece(groups: readonly DxfGroup[], scale: number): DxfPiece {
  const degree = required(groups, 71, 'SPLINE');
  const knots: number[] = [];
  const weights: number[] = [];
  const control: Point2[] = [];
  let fitCount = 0;
  for (const g of groups) {
    if (g.code === 40) knots.push(parseNumber(g.value, 40));
    else if (g.code === 41) weights.push(parseNumber(g.value, 41));
    else if (g.code === 10) control.push([parseNumber(g.value, 10), NaN]);
    else if (g.code === 20 && control.length > 0) control[control.length - 1][1] = parseNumber(g.value, 20);
    else if (g.code === 11) fitCount++;
  }
  if (control.length === 0 && fitCount > 0) throw new DxfRefusalError('a SPLINE in the DXF is stored by its fit points only; export it with its control points');
  if (control.some((p) => Number.isNaN(p[1]))) throw new DxfRefusalError('a SPLINE in the DXF has a control point without a y');
  if (!Number.isInteger(degree) || degree < 1 || control.length < degree + 1 || knots.length !== control.length + degree + 1) {
    throw new DxfRefusalError(`a SPLINE in the DXF is malformed (degree ${degree}, ${control.length} control points, ${knots.length} knots)`);
  }
  if (weights.length !== 0 && weights.length !== control.length) {
    throw new DxfRefusalError('a SPLINE in the DXF has a different number of weights than control points');
  }
  const data: DxfSplineData = { degree, knots, control: control.map((p) => scaled(p, scale)), weights };
  return { points: sampleSpline(data), closed: false };
}

/** The entity types the reader takes. */
const SUBSET: ReadonlySet<string> = new Set(['LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE', 'POLYLINE', 'SPLINE']);

/** The pieces of the model space's entities, in millimetres (`scale` is the drawing's millimetres per unit). */
export function readPieces(entities: readonly DxfRawEntity[], scale: number): DxfPiece[] {
  const outside = [...new Set(entities.map((e) => e.type).filter((t) => !SUBSET.has(t)))];
  if (outside.length > 0) {
    throw new DxfRefusalError(`the DXF holds ${outside.join(', ')}, outside the entities read (LINE, ARC, CIRCLE, LWPOLYLINE, POLYLINE, SPLINE)`);
  }
  return entities.map((e): DxfPiece => {
    switch (e.type) {
      case 'LINE': return linePiece(e.groups, scale);
      case 'ARC': return arcPiece(e.groups, scale);
      case 'CIRCLE': return circlePiece(e.groups, scale);
      case 'LWPOLYLINE': return lwPolylinePiece(e.groups, scale);
      case 'POLYLINE': return polylineEntityPiece(e, scale);
      case 'SPLINE': return splinePiece(e.groups, scale);
      default: throw new DxfRefusalError(`the DXF holds ${e.type}, outside the entities read`);
    }
  });
}
