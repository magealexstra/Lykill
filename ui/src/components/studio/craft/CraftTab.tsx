/**
 * The Craft tab: a drill-down in Matrix's shape, its breadcrumb at the top (`CrumbRow`, Matrix's row over the craft
 * store's level). The level shown is the craft store's `level`, kept across tab changes:
 * 1. Top ("craft"): two buttons, Panel and Box.
 * 2. Panel or Box ("craft - panel", "craft - box"): the saved crafts of that kind at the foot; choosing one opens it,
 *    the viewport shows the craft scene and the stages show the craft's cards.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React from 'react';
import { Box, Square } from 'lucide-react';
import { useCraftStore, type CraftLevel } from '@/stores/craftStore';
import type { LykillSmidKind } from '@/types/lykillSmid';
import { listCrafts } from '@/data/smidLoader';
import { CrumbRow, type Crumb } from '../keymatrix/KeyMatrixTab.breadcrumb';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';
import { LevelButton } from '@/components/common/LevelButton';
import { StudioCardColumn } from '../studioCards';

const KIND_CHOICES: ReadonlyArray<{ kind: LykillSmidKind; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { kind: 'panel', label: 'Panel', icon: Square },
  { kind: 'box', label: 'Box', icon: Box },
];

const SAVED_HEADING: Record<LykillSmidKind, string> = __LYKILL_SITE__
  ? { panel: 'Panels', box: 'Boxes' }
  : { panel: 'Saved panels', box: 'Saved boxes' };
const NONE_YET = __LYKILL_SITE__ ? 'None here yet. Load brings a craft file in.' : 'None saved yet.';

/** The saved crafts of one kind; the open one lit. */
const CraftPicker: React.FC<{ kind: LykillSmidKind }> = ({ kind }) => {
  const openId = useCraftStore((s) => s.open?.id ?? null);
  const openCraft = useCraftStore((s) => s.openCraft);
  const crafts = listCrafts(kind);

  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-waters/25 shadow-sm space-y-3">
      <div className="text-xs font-mono font-semibold uppercase tracking-wider text-waters">{SAVED_HEADING[kind]}</div>
      {crafts.length === 0 ? (
        <div className="text-wool font-mono text-xs">{NONE_YET}</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {crafts.map((craft) => {
            const isOpen = craft.id === openId;
            return (
              <button
                key={craft.id}
                type="button"
                data-testid={`craft-pick-${craft.id}`}
                aria-pressed={isOpen}
                onClick={() => void openCraft(craft.id, kind)}
                className={`w-full flex items-center justify-between gap-3 py-2 px-3 rounded-lg font-mono text-xs transition cursor-pointer bg-forest ${
                  isOpen ? `${TONE_SELECTED.waters} text-waters font-semibold shadow-sm` : TONE_OPTION.waters
                }`}
              >
                <span>{craft.name}</span>
                <span className="text-wool/60">{craft.id}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CraftTab: React.FC = () => {
  const level = useCraftStore((s) => s.level);
  const enterCraftLevel = useCraftStore((s) => s.enterCraftLevel);

  const crumb = (id: CraftLevel): Crumb => ({ id, label: id === 'top' ? 'craft' : id, onSelect: () => enterCraftLevel(id) });
  const crumbs = level === 'top' ? [crumb('top')] : [crumb('top'), crumb(level)];

  return (
    <StudioCardColumn>
      <CrumbRow label="Craft level" testIdPrefix="craft-crumb" crumbs={crumbs} />

      {level === 'top' ? (
        <div className="grid grid-cols-2 gap-3">
          {KIND_CHOICES.map(({ kind, label, icon }) => (
            <LevelButton
              key={kind}
              testId={`craft-level-${kind}`}
              label={label}
              icon={icon}
              onClick={() => enterCraftLevel(kind)}
            />
          ))}
        </div>
      ) : (
        <CraftPicker kind={level} />
      )}
    </StudioCardColumn>
  );
};
