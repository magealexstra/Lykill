/**
 * socketSolid/ -- the socket-as-solid family: its types, the GLB loader, world placement, the socket
 * critical-point evaluators (`socketSolid.criticalPoints.ts`), a socket's scanned band: its height, its
 * rectangle, a standard's stock socket (`socketSolid.band.ts`), and a key that takes its own socket
 * body in place of the board's (`socketSolid.keyAsset.ts`), and how the plate meets a socket by its part's mounting
 * rule (`socketSolid.mounting.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './socketSolid.types';
export * from './socketSolid.loader';
export * from './socketSolid.place';
export * from './socketSolid.criticalPoints';
export * from './socketSolid.band';
export * from './socketSolid.keyAsset';
export * from './socketSolid.webMin';
export * from './socketSolid.mounting';
