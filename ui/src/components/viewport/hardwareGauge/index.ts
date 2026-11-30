/**
 * hardwareGauge/ -- the hardware calibration gauge: the picker's items read off
 * the catalogs, the labels, the layout, the solid, its checks and measures, and the Create action.
 *
 * Its own family, beside `flat/`, `sculpted/` and `shell/` rather than inside `shell/`: `shell/` holds
 * the rules both engines apply to a case, and the gauge is a separate printed body that uses them
 * (`shell/shellCavity`, `shell/socketSolid`, `shell/shellChecks`) the way an engine does.
 *
 * This index carries what the studio's gauge picker takes: the tree, its items and the Create action.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type { GaugeItem, GaugeTreeNode } from './hardwareGauge.types';
export { buildGaugeTree, gaugeNodeItemIds } from './hardwareGauge.catalog';
export { createHardwareGauge, type GaugeCreateResult } from './hardwareGauge.create';
