/**
 * The finger column kinematics barrel. Importers of `@/components/viewport/fingerColumnKinematics`
 * resolve through this barrel; it exports only what an importer of the barrel
 * reads. A name read only by a sibling module or a deep import is not exported
 * here.
 *
 * `generateHalfKeyNodes` (`fingerColumnKinematics.generator.ts`) is one half's
 * key nodes, from the loaded board. `withStoredPoseMatrixCells` gives a stored
 * pose's nodes their places in the hand's matrix.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { generateHalfKeyNodes, withStoredPoseMatrixCells } from './fingerColumnKinematics.generator';
