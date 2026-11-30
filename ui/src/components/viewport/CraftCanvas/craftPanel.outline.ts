/**
 * craftPanel.outline.ts -- a panel's outline as the flat plate builder takes it: one counter-clockwise loop, and the
 * loops cut through it. A rectangle is drawn centred on the panel's origin with its corner radius; an imported outline
 * is its perimeter as it came with each of its holes a cut-out.
 *
 * Coordinates: mm, the panel's own plane, seen from outside (`types/lykillSmid.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FlatOutline, FlatOutlinePoint } from '../flat/flatOutline';
import type { SmidOutline, SmidPoint } from '@/types/lykillSmid';

/** The most a rounded corner's chord may stand off its arc, mm (the viewport's facet rule for the print). */
const CORNER_SAG_MM = 0.1;

/** How many chords one quarter-turn corner of `radiusMm` is drawn with. */
function chordsPerCorner(radiusMm: number): number {
  const halfStep = Math.acos(Math.max(-1, 1 - CORNER_SAG_MM / radiusMm));
  return Math.max(2, Math.ceil(Math.PI / 2 / (2 * halfStep)));
}

/** The rectangle `lengthMm` by `widthMm` centred on the origin with corners of `radiusMm`, counter-clockwise from the
 * lower right. */
function roundedRectangleLoop(lengthMm: number, widthMm: number, radiusMm: number): FlatOutlinePoint[] {
  const hx = lengthMm / 2;
  const hy = widthMm / 2;
  if (radiusMm <= 0) return [{ x: hx, y: -hy }, { x: hx, y: hy }, { x: -hx, y: hy }, { x: -hx, y: -hy }];
  const chords = chordsPerCorner(radiusMm);
  const centres: Array<[number, number, number]> = [
    [hx - radiusMm, -hy + radiusMm, -Math.PI / 2],
    [hx - radiusMm, hy - radiusMm, 0],
    [-hx + radiusMm, hy - radiusMm, Math.PI / 2],
    [-hx + radiusMm, -hy + radiusMm, Math.PI],
  ];
  const loop: FlatOutlinePoint[] = [];
  for (const [cx, cy, from] of centres) {
    for (let i = 0; i <= chords; i++) {
      const angle = from + (Math.PI / 2) * (i / chords);
      loop.push({ x: cx + radiusMm * Math.cos(angle), y: cy + radiusMm * Math.sin(angle) });
    }
  }
  return loop;
}

const pointsOf = (loop: readonly SmidPoint[]): FlatOutlinePoint[] => loop.map(([x, y]) => ({ x, y }));

/** A panel's outline for the plate builder, and the loops it has cut through it. `lengthMm` and `widthMm` are the
 * craft's size, the rectangle's extent. */
export function craftPanelOutline(
  craftId: string, outline: SmidOutline, lengthMm: number, widthMm: number,
): { outline: FlatOutline; cutOuts: FlatOutlinePoint[][] } {
  if (outline.shape === 'rectangle') {
    return {
      // `mode` and `derivationKey` describe a keyboard's derivation; a panel's outline is declared.
      outline: { outer: roundedRectangleLoop(lengthMm, widthMm, outline.cornerRadiusMm), mode: 'socket', derivationKey: craftId },
      cutOuts: [],
    };
  }
  return {
    outline: { outer: pointsOf(outline.perimeter), mode: 'socket', derivationKey: craftId },
    cutOuts: outline.holes.map(pointsOf),
  };
}
