/**
 * sculptedShell/ -- the sculpted engine in the viewport: which boards it takes, the coarse build and the export's
 * solid, the state-version stamp, the meshes as drawn; the baseplate mounting mode (the bosses fused into the
 * shell and the baseplate beside it); a right half built as the reflection of a left one (`sculptedShell.mirror.ts`);
 * the socket a half is built with, its scanned band placeholder (`sculptedShell.template.ts`, from the assets
 * `sculptedShell.socketAsset.ts` loads), and what the headless plate check reads of a case (`sculptedShell.checks.ts`).
 *
 * Not exported here: the build's worker and what runs it (`sculptedShell.worker.ts`,
 * `.workerJobs.ts`, `.workerClient.ts`, `.workerProtocol.ts`, and the faceplate test fit an export asks of it,
 * `.faceplate.ts`), and the half that uses it (`sculptedShell.hook.ts`,
 * `.publish.ts`, and `SculptedHalfMesh` in `sculptedShell.mesh.tsx`, imported from its file). The node runs (the plate check) load this barrel through Vite SSR, where there is no `Worker`; nothing they reach imports the worker
 * or its client.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './sculptedShell.engine';
export * from './sculptedShell.stamp';
export * from './sculptedShell.geometry';
export * from './sculptedShell.mirror';
export * from './sculptedShell.template';
export * from './sculptedShell.socketAsset';
export * from './sculptedShell.build';
export * from './sculptedShell.exportSolid';
export * from './sculptedShell.checks';
export * from './sculptedShell.composite';
export * from './sculptedShell.mounting';
export * from './sculptedShell.editInputs';
export * from './sculptedShell.height';
export * from './sculptedShell.halfInputs';
export * from './sculptedShell.realSolid';
export * from './sculptedShell.buildTypes';
