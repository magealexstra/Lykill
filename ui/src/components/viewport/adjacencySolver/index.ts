/**
 * Candidate Adjacency Calculation Engine -- public API.
 *
 *   adjacencySolver.types.ts       -- the delete candidate's shape and the state the solver reads
 *   adjacencySolver.geometry.ts    -- the key-frame offset and centroid helpers
 *   adjacencySolver.candidates.ts  -- computeDeleteCandidate (the solver, one function per selection mode)
 *   adjacencySolver.deleteHome.ts  -- where the delete button stands
 *   adjacencySolver.actions.ts     -- executeDeleteAction
 *
 * Strictly zero emojis.
 */

export { computePinnedPosition, computeCentroid } from './adjacencySolver.geometry';

export { computeDeleteCandidate } from './adjacencySolver.candidates';

export { executeDeleteAction } from './adjacencySolver.actions';
