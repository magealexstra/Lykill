/**
 * shellExport.componentName -- what every line calls a case component. A leaf beside `CaseComponentKey`
 * (`shellExport.gate.ts` re-exports it): the gate imports the failure lines, which import the wrist rest's label, which
 * needs these names, so the table cannot live in the gate itself.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CaseComponentKey } from './shellExport.gate';

/** The name of each case component as a line about it writes it. */
export const CASE_COMPONENT_NAME: Readonly<Record<CaseComponentKey, string>> = {
  case_walls: 'Walls', bottom_plate: 'Baseplate', tenting_wedge: 'Tenting wedge', wrist_rest: 'Wrist rest',
};
