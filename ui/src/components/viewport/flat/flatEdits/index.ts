/**
 * flatEdits/ -- the flat engine's edit layer, under
 * `viewport/flat/`: the plate outline's dot edits (the shared `shell/shellEdits` record applied to
 * `flatOutline`), the walls' bottom loop edits (the same record on the plate outline carried down by
 * the draft), the screw holes' turn-rule anchors, how they follow an edited wall and how a user slides them along
 * it, the store glue, the two gizmos that edit them, and the feet's gizmo (the placed feet and the mount leg).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './flatEdits.types';
export * from './flatEdits.store';
export * from './flatEdits.outline';
export * from './flatEdits.wallBottom';
export * from './flatEdits.fasteners';
export * from './flatEdits.fastenerFollow';
export * from './flatEdits.fastenerPlacement';
export * from './flatEdits.wallFaces';
export * from './flatEdits.bossFit';
export * from './flatEdits.pcbClearance';
export * from './flatEdits.screwAnchors';
export * from './flatEdits.dotsGizmo';
export * from './flatEdits.fastenerGizmo';
export * from './flatEdits.footGizmo';
export * from './flatEdits.holeGizmo';
export * from './flatEdits.caseStack';
export * from './flatEdits.outlineGrowth';
export * from './flatEdits.hiddenScrews';
export * from './flatEdits.baseplateFit';
export * from './flatEdits.bossCheck';
export * from './flatEdits.wallSteps';
export * from './flatEdits.screwBumps';
export * from './flatEdits.partsUnderPcb';
