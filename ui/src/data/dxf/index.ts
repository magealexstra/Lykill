/**
 * The DXF panel reader: the public API. A DXF drawing in, a panel's perimeter and holes out (or the reason it is
 * refused); no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { readDxfPanel } from './dxf.read';
export type { DxfPanelLoops } from './dxf.types';
