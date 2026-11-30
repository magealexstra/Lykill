/**
 * shellEdits/ -- the dots edit layer of the flat engine's plate outline and walls' bottom loop:
 * the `LoopEdits` record, the eased control-point field that applies it to
 * a derived loop, the fold removal that keeps the edited loop simple, the seed/write rules that keep it
 * across re-derivations, and where a drag may land. Engine-neutral: pure functions, no store, no
 * three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './shellEdits.types';
export * from './shellEdits.apply';
export * from './shellEdits.seed';
export * from './shellEdits.constrain';
export { removeBacktracking } from './shellEdits.polygon';
export * from '@/types/keyboardTypes.loopEdits';
