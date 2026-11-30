/**
 * The DXF panel reader's types: a point, the two outcomes of reading a drawing, and the error the reader's own steps
 * raise to refuse a file. Pure data, no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A point on the panel's own plane, millimetres: `[x, y]`. */
export type Point2 = [number, number];

/** A drawing read as a panel: the perimeter and the cut-out holes, in millimetres, in the drawing's own coordinates.
 * The perimeter runs counter-clockwise and every hole clockwise. */
export interface DxfPanelLoops {
  perimeter: Point2[];
  holes: Point2[][];
  /** The name the caller gave the drawing (the file's name); the DXF itself is not kept. */
  source: string;
}

/** A drawing the reader will not turn into a panel: one plain sentence naming what is wrong, for the collisions bar. */
interface DxfRefusal {
  refusal: string;
}

export type DxfPanelResult = DxfPanelLoops | DxfRefusal;

/** Raised inside the reader's steps to refuse the file; `readDxfPanel` turns it into a `DxfRefusal`. Any other error
 * is a defect and propagates. */
export class DxfRefusalError extends Error {}
