/**
 * outline2d/ -- the Clipper2 2D tools both engines share: CCW normalisation,
 * a Round-joined offset, `toPolygons()`, and the WASM handle-disposal helper; and the plan geometry every engine
 * reads (point in loop, distance to a segment and a loop, signed area, the mirror in x).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './outline2d.clipper';
export * from './outline2d.dispose';
export * from './outline2d.plan';
