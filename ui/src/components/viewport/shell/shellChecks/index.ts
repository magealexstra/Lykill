/**
 * shellChecks/ -- the assertions the scripts and the hardware gauge run on a built solid:
 * topology, aperture, self-intersection, the two-tier thin-wall sampler and the cap strike. The app's export reads the
 * topology as its tripwire (`shell/shellExport`), and on a welled half's one solid the thin wall and the cap strike too
 * (`sculptedShell.exportSolid.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './shellChecks.types';
export * from './shellChecks.topology';
export * from './shellChecks.aperture';
export * from './shellChecks.intersect';
export * from './shellChecks.thickness';
export * from './shellChecks.capStrike';
