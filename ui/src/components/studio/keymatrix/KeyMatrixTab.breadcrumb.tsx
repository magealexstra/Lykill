/**
 * Matrix's breadcrumb, at the top of its panel like a file manager's: "matrix", then the levels down to the one shown
 * ("matrix - custom - welled"). A level crumb is a button that shows Matrix at its level (the Matrix tab, the
 * Edit menu closed, `enterMatrixLevel`). The well level's crumb reads the key well mode, so it names the board's mode
 * wherever the board was opened. While a craft is open the levels are the Craft tab's ("craft - box"), so the one Edit
 * menu reads "craft - box - edit" there. `trail` adds crumbs after the levels (the Edit menu's "edit", Assign's "edit - assign"): the last crumb of
 * all is the current one, and a trail crumb before it leads to its own `onSelect`. The row itself (`CrumbRow`) is the
 * Craft tab's too. The row's tokens: the waters group frame, the tab buttons' resting and active text.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectOpenCraftKind, useCraftStore, type CraftLevel } from '@/stores/craftStore';
import { isErgonomicMode } from '@/data/shapePresets';
import type { MatrixDestination } from '@/types/keyboardTypes';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';

/** A crumb after the levels: its label, and where it leads when a crumb follows it. */
interface TrailCrumb {
  label: string;
  onSelect?: () => void;
}

/** One crumb of a row: its id, its label, and where it leads. */
export interface Crumb extends TrailCrumb {
  id: string;
}

interface CrumbRowProps {
  /** The row's name for assistive technology ("Matrix level"). */
  label: string;
  /** Each crumb's test id is this, a hyphen and the crumb's id. */
  testIdPrefix: string;
  /** The crumbs, the last the current one. */
  crumbs: readonly Crumb[];
}

/** A breadcrumb row: the crumbs in the waters group frame, the last lit as the current one. */
export const CrumbRow: React.FC<CrumbRowProps> = ({ label, testIdPrefix, crumbs }) => (
  <nav
    aria-label={label}
    className="flex items-center gap-0.5 p-0.5 bg-card/40 border border-waters/45 rounded-lg shadow-inner font-mono text-sm"
  >
    {crumbs.map((crumb, index) => {
      const isCurrent = index === crumbs.length - 1;
      return (
        <React.Fragment key={crumb.id}>
          {index > 0 && <span aria-hidden="true" className="text-wool/40">-</span>}
          <button
            type="button"
            aria-current={isCurrent ? 'page' : undefined}
            data-testid={`${testIdPrefix}-${crumb.id}`}
            onClick={crumb.onSelect}
            className={`px-2.5 py-1.5 rounded-md transition cursor-pointer bg-void/30 ${
              isCurrent
                ? `${TONE_SELECTED.waters} ${TONE_TEXT.waters} font-black`
                : `${TONE_OPTION.waters} hover:bg-card/60 font-medium`
            }`}
          >
            {crumb.label}
          </button>
        </React.Fragment>
      );
    })}
  </nav>
);

interface MatrixBreadcrumbProps {
  trail?: readonly TrailCrumb[];
}

export const MatrixBreadcrumb: React.FC<MatrixBreadcrumbProps> = ({ trail = [] }) => {
  const level = useKeyboardStore((s) => s.matrixLevel);
  const welled = useKeyboardStore((s) => isErgonomicMode(s.ergonomicMode));
  const setActiveStudioTab = useKeyboardStore((s) => s.setActiveStudioTab);
  const enterMatrixLevel = useKeyboardStore((s) => s.enterMatrixLevel);
  const craftKind = useCraftStore(selectOpenCraftKind);
  const enterCraftLevel = useCraftStore((s) => s.enterCraftLevel);

  // While a craft is open the levels are the Craft tab's ("craft - box"), each showing that tab at its level.
  if (craftKind !== null) {
    const craftCrumb = (destination: CraftLevel): Crumb => ({
      id: destination,
      label: destination === 'top' ? 'craft' : destination,
      onSelect: () => {
        setActiveStudioTab('craft');
        enterCraftLevel(destination);
      },
    });
    const craftCrumbs = [craftCrumb('top'), craftCrumb(craftKind), ...trail.map((crumb) => ({ id: crumb.label, ...crumb }))];
    return <CrumbRow label="Craft level" testIdPrefix="craft-crumb" crumbs={craftCrumbs} />;
  }

  const levelCrumb = (label: string, destination: MatrixDestination): Crumb => ({
    id: destination,
    label,
    onSelect: () => {
      setActiveStudioTab('matrix');
      enterMatrixLevel(destination);
    },
  });
  const crumbs: Crumb[] = [levelCrumb('matrix', 'top')];
  if (level === 'pcb') crumbs.push(levelCrumb('pcb', 'pcb'));
  if (level === 'custom' || level === 'well') crumbs.push(levelCrumb('custom', 'custom'));
  if (level === 'well') crumbs.push(welled ? levelCrumb('welled', 'welled') : levelCrumb('flat', 'flat'));
  for (const crumb of trail) crumbs.push({ id: crumb.label, ...crumb });

  return <CrumbRow label="Matrix level" testIdPrefix="matrix-crumb" crumbs={crumbs} />;
};
