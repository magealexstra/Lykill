/**
 * Reads a DXF drawing as a panel: the text's entities in millimetres, chained into loops, the loop rule applied. The
 * outcome is the perimeter and the holes, or one plain reason the drawing is refused; a user's file never throws.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DXF_UNIT_MM } from './dxf.constants';
import { readPieces } from './dxf.entities';
import { readSections } from './dxf.groups';
import { chainLoops } from './dxf.loops';
import { pickPerimeter } from './dxf.rules';
import { DxfRefusalError, type DxfPanelResult } from './dxf.types';

/** The drawing in `text` as a panel's loops, named `source`, or the reason it is refused. A drawing whose header has
 * no `$INSUNITS`, or the unitless 0, is refused: its size is never assumed. */
export function readDxfPanel(text: string, source: string): DxfPanelResult {
  try {
    const { insUnits, entities } = readSections(text);
    if (insUnits === null || insUnits === 0) {
      throw new DxfRefusalError('the DXF has no units ($INSUNITS missing or unitless); export it with its units set');
    }
    const scale = DXF_UNIT_MM[insUnits];
    if (scale === undefined) throw new DxfRefusalError(`the DXF's units (code ${insUnits}) are not read; export it in millimetres`);
    const { perimeter, holes } = pickPerimeter(chainLoops(readPieces(entities, scale)));
    return { perimeter, holes, source };
  } catch (err) {
    if (err instanceof DxfRefusalError) return { refusal: err.message };
    throw err;
  }
}
