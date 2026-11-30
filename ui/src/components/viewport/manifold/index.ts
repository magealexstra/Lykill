/**
 * Manifold 3D WebAssembly CSG Module for Project Lykill.
 *
 * The WASM module's initialization (`manifoldInit`), the Manifold-mesh-to-`BufferGeometry` adapter
 * (`manifoldToThree`) and its reverse (`manifoldBufferGeometry`) and the drilled baseplate (`manifoldBaseplate`).
 * All are engine-neutral.
 *
 * The flat plate is one solid built from the sockets in
 * `viewport/flat/flatPlate`, checked by `viewport/shell/shellChecks`, and is not cached: a plate
 * that is not the one the current inputs describe is rebuilt, never served from a cache.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './manifoldInit';
export * from './manifoldToThree';
export * from './manifoldBaseplate';
export * from './manifoldBufferGeometry';
export * from './manifoldMeshArrays';
