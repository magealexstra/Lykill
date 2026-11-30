/**
 * shellExport.withheld.ts -- the case components that failed their own checks. A component that failed is not bound
 * (`shellExport.gate.ts`), so no file is written for it, and it is a failure the collisions bar lists
 * (`component_withheld`, an error the bar counts, and a kind that blocks the export, `validation/types.ts`), the component
 * and the reason named. The sculpted baseplate's failure the
 * bar already names as `baseplate_fit` from its verdict, so only the other parts are published here (the wrist rest).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { plainReason, publishCaseFailures, reasonSuffix } from '../../validation/caseFailures';
import { halfName } from '../../validation/halfName';
import { halfComponentLabel, wristRestLabel } from '../../CaseMeshRenderer/WristRestMesh.label';
import { CASE_COMPONENT_NAME } from './shellExport.componentName';
import { componentSlot, notifyPlateGate, type CaseComponentKey, type DisplayedPlateSide } from './shellExport.gate';

/** A component its owner built but refused (its own checks failed), with the stamp it was built at. */
interface WithheldComponent {
  stamp: string | null;
  reason: string;
}

const withheld = new Map<string, WithheldComponent>();

/** The reason a side's component failed its own checks (`''` when none is given), `null` while it has not failed. */
export function getWithheldCaseComponentReason(side: DisplayedPlateSide, component: CaseComponentKey): string | null {
  const entry = withheld.get(componentSlot(side, component));
  return entry === undefined ? null : plainReason(entry.reason) ?? '';
}

/**
 * Records, or clears with `null`, a component of a side that failed its own checks and so is not bound, and
 * puts it in the bar.
 */
export function setWithheldCaseComponent(
  side: DisplayedPlateSide,
  component: CaseComponentKey,
  entry: WithheldComponent | null,
): void {
  const slot = componentSlot(side, component);
  const prev = withheld.get(slot);
  if (prev && entry && prev.stamp === entry.stamp && prev.reason === entry.reason) return;
  if (entry) withheld.set(slot, entry);
  else if (!withheld.delete(slot)) return;
  publishCaseFailures(side, [...withheld.entries()]
    .filter(([key]) => key.endsWith(`|${side}`) && !key.startsWith('bottom_plate|'))
    .map(([key, w]) => {
      const reason = plainReason(w.reason);
      const component = key.split('|')[0] as CaseComponentKey;
      return {
        kind: 'component_withheld' as const,
        message: `${component === 'wrist_rest' ? wristRestLabel(side) : component === 'tenting_wedge' ? halfComponentLabel(side, CASE_COMPONENT_NAME[component]) : `${halfName(side)}: ${CASE_COMPONENT_NAME[component]}`} failed its checks and is left out${reasonSuffix(reason)}`,
        keyIds: [],
      };
    }), 'withheld');
  notifyPlateGate();
}
