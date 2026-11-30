/**
 * KeyboardCanvas geometric validation: mounting-hole warnings, the clearance
 * validation report, and the desk lift (the scene raised so the case's lowest point stands on the grid).
 *
 * `useViewportValidation` is called once from the root component, after `useKeyboardKeyNodes` (it
 * consumes that hook's node/transform output). `usePublishCaseLowestZ` is called by each half's case mesh
 * (`KeyboardHalfMesh`, `SculptedHalfMesh`) with the bodies it built.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { withCaseFailures } from './KeyboardCanvas.validation.report';

export { useViewportValidation } from './KeyboardCanvas.validation.hook';

export { usePublishCaseLowestZ } from './KeyboardCanvas.validation.lowestZ';
