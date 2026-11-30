/**
 * flatPlate/ -- the flat engine's plate solid: the 2D section with every hole
 * already in it, the slab extruded down from the collar datum, and the socket bodies unioned in once. Built on
 * `viewport/shell/` (`socketSolid`, `outline2d`) and `viewport/flat/flatOutline`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './flatPlate.types';
export * from './flatPlate.rim';
export * from './flatPlate.bandDepth';
export * from './flatPlate.edge';
export * from './flatPlate.fasteners';
export * from './flatPlate.headRecess';
export * from './flatPlate.headPad';
export * from './flatPlate.section';
export * from './flatPlate.build';
export * from './flatPlate.insertColumns';
