/**
 * shellExport/ -- binds a verdict to the displayed plate mesh (or sculpted case) and writes it to STL
 * only when that verdict passes; binds the case's other bodies, and holds back a component that failed
 * its own checks, refusing the first export of that state; lays each case body the way it prints (the
 * flat walls top-down).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './shellExport.finalWalls';
export * from './shellExport.gate';
export * from './shellExport.orientation';
export * from './shellExport.stl';
export * from './shellExport.tripwire';
export * from './shellExport.withheld';
