/**
 * sculptedPlate/ -- the sculpted engine's plate: every socket by its own box (`sculptedPlate.band.ts`), the matrix
 * lofted socket to socket in the columns and rows of the assignment (`sculptedPlate.matrixCells.ts`), the thumb block
 * lofted by the thumb rule's map, plan-and-lift with the block, the `web` keys and the "neither" sockets as lone
 * pieces, one union, the perimeter notch fill. Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './sculptedPlate.types';
export * from './sculptedPlate.map';
export * from './sculptedPlate.loft';
export * from './sculptedPlate.lean';
export * from './sculptedPlate.zipper';
export * from './sculptedPlate.thumb';
export * from './sculptedPlate.notch';
export * from './sculptedPlate.build';
export * from './sculptedPlate.matrixCells';
export * from './sculptedPlate.webHull';
export * from './sculptedPlate.joinLean';
