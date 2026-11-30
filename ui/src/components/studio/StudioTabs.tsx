/**
 * StudioTabs Navigation Sidebar.
 *
 * The row is six tabs in the order of the work: Matrix and Craft (the two places a board or a craft is
 * chosen), Plate, Walls and Base (the solids), Export. The Edit menu has no tab: while the store's `editMenuOpen`
 * is set (a selection in the viewport, the edit bar's button) it shows in the panel in place of the active tab's,
 * with no tab lit; picking a tab closes it.
 *
 * A stage tab shows its gate line until a board or a craft is open. While a craft is open the stages show the craft's
 * cards (each tab switches at its top), Walls and Base are disabled for a Panel, and the Edit menu is the craft's
 * (`EditKeyTab` branches to it); tapping Matrix closes the craft.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import React from 'react';
import { 
  Grid, 
  Hammer,
  Square,
  Layers, 
  Shield, 
  PackageCheck,
} from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { StudioTabId } from '@/types/keyboardTypes';
import { usePaneContext, usePaneMode } from '@/components/shell';
import { useCraftStore, selectOpenCraftKind } from '@/stores/craftStore';
import { StudioCardBoundary } from './studioCards';
import { TONE_DISABLED,TONE_OPTION, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';

// Matrix is the tab the app opens on; every tab is its own chunk, fetched on its first open and kept. The
// fallback is the empty content panel below (its chrome is already on screen), never a spinner.
const KeyMatrixTab = React.lazy(() => import('./KeyMatrixTab').then((m) => ({ default: m.KeyMatrixTab })));
const CraftTab = React.lazy(() => import('./craft/CraftTab').then((m) => ({ default: m.CraftTab })));
const EditKeyTab = React.lazy(() => import('./EditKeyTab').then((m) => ({ default: m.EditKeyTab })));
const PlateTab = React.lazy(() => import('./PlateTab').then((m) => ({ default: m.PlateTab })));
const HullWallsTab = React.lazy(() => import('./HullWallsTab').then((m) => ({ default: m.HullWallsTab })));
const BasePlateTab = React.lazy(() => import('./BasePlateTab').then((m) => ({ default: m.BasePlateTab })));
const ProductionTab = React.lazy(() => import('./ProductionTab').then((m) => ({ default: m.ProductionTab })));

const NOTHING_OPEN_LINE = 'Pick a board in the Matrix tab or a craft in the Craft tab to start.';
/** The stages a Panel does not have: their tab buttons are disabled with the line. */
const PANEL_GATE_LINES: Partial<Record<StudioTabId, string>> = {
  case: 'A panel has no walls.',
  baseplate: 'A panel has no base.',
};

interface TabConfig {
  id: StudioTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: StepTone;
  /** The tab's own surface behind its label. */
  surface: string;
  iconActiveColor: string;
  iconInactiveColor: string;
  indicatorColor: string;
}

const PRIMARY_TABS: TabConfig[] = [
  {
    id: 'matrix',
    label: 'Matrix',
    icon: Grid,
    tone: 'waters',
    surface: 'bg-void/30',
    iconActiveColor: 'text-waters',
    iconInactiveColor: 'text-waters/60',
    indicatorColor: 'bg-waters',
  },
  {
    id: 'craft',
    label: 'Craft',
    icon: Hammer,
    tone: 'waters',
    surface: 'bg-void/30',
    iconActiveColor: 'text-waters',
    iconInactiveColor: 'text-waters/60',
    indicatorColor: 'bg-waters',
  },
];

const GEOMETRY_TABS: TabConfig[] = [
  {
    id: 'plate',
    label: 'Plate',
    icon: Square,
    tone: 'sage',
    surface: 'bg-void/30',
    iconActiveColor: 'text-sage',
    iconInactiveColor: 'text-sage/60',
    indicatorColor: 'bg-sage',
  },
  {
    id: 'case',
    label: 'Walls',
    icon: Layers,
    tone: 'sage',
    surface: 'bg-void/30',
    iconActiveColor: 'text-sage',
    iconInactiveColor: 'text-sage/60',
    indicatorColor: 'bg-sage',
  },
  {
    id: 'baseplate',
    label: 'Base',
    icon: Shield,
    tone: 'sage',
    surface: 'bg-void/30',
    iconActiveColor: 'text-sage',
    iconInactiveColor: 'text-sage/60',
    indicatorColor: 'bg-sage',
  },
];

const EXPORT_TAB: TabConfig = {
  id: 'production',
  label: 'Export',
  icon: PackageCheck,
  tone: 'rust',
  surface: 'bg-void/40',
  iconActiveColor: 'text-rust',
  iconInactiveColor: 'text-rust/60',
  indicatorColor: 'bg-rust',
};

export const StudioTabs: React.FC = () => {
  const activeTab = useKeyboardStore((s) => s.activeStudioTab);
  const editShown = useKeyboardStore((s) => s.editMenuOpen);
  const setActiveTab = useKeyboardStore((s) => s.setActiveStudioTab);
  const enterMatrixLevel = useKeyboardStore((s) => s.enterMatrixLevel);
  const noBoardOpen = useBoardStore((s) => s.activeBoardId === null);
  const craftKind = useCraftStore(selectOpenCraftKind);
  const closeCraft = useCraftStore((s) => s.closeCraft);
  const isPaneMode = usePaneMode();
  const { studioScrollRef } = usePaneContext();
  const nothingOpen = noBoardOpen && craftKind === null;

  // The tab buttons a Panel disables, with the line why.
  const tabGateLineOf = (tab: StudioTabId): string | null =>
    craftKind === 'panel' ? PANEL_GATE_LINES[tab] ?? null : null;

  // The line a gated panel shows in place of its content: Matrix and Craft are never gated, a stage a Panel does not
  // have shows its line, and every other panel and the Edit menu wait until a board or a craft is open.
  const gateLineOf = (tab: StudioTabId): string | null => {
    if (tab === 'matrix' || tab === 'craft') return null;
    return tabGateLineOf(tab) ?? (nothingOpen ? NOTHING_OPEN_LINE : null);
  };

  const panelGateLine = editShown ? (nothingOpen ? NOTHING_OPEN_LINE : null) : gateLineOf(activeTab);

  // Tapping Matrix closes the craft: the keyboard scene comes back with the board as it was. Tapped while it is the
  // tab shown, it returns the drill-down to its top (the board and the mode stay as they are).
  const selectTab = (tab: StudioTabId) => {
    if (tab === 'matrix') {
      closeCraft();
      if (!editShown && activeTab === 'matrix') enterMatrixLevel('top');
    }
    setActiveTab(tab);
  };

  const renderTabButton = (tab: TabConfig) => {
    const Icon = tab.icon;
    const isActive = !editShown && activeTab === tab.id;
    const gateLine = tabGateLineOf(tab.id);

    return (
      <button
        key={tab.id}
        type="button"
        aria-label={tab.label}
        data-testid={`studio-tab-${tab.id}`}
        disabled={gateLine !== null}
        title={gateLine ?? undefined}
        onClick={() => selectTab(tab.id)}
        className={`group relative flex-1 min-w-0 flex flex-col items-center justify-center py-2 px-1 rounded-md text-xs transition-all duration-150 ${tab.surface} ${TONE_DISABLED} ${
          isActive
            ? `${TONE_SELECTED[tab.tone]} ${TONE_TEXT[tab.tone]} font-black scale-[1.02]`
            : `${TONE_OPTION[tab.tone]} hover:bg-card/60 active:scale-[0.97]`
        }`}
      >
        <Icon
          className={`w-4 h-4 mb-1 transition-transform ${
            isActive
              ? tab.iconActiveColor
              : `${tab.iconInactiveColor} group-hover:scale-110`
          }`}
        />
        <span className={`whitespace-nowrap ${isActive ? 'font-black' : 'font-medium'}`}>
          {tab.label}
        </span>
        {isActive && (
          <span
            className={`absolute -bottom-[1px] left-2 right-2 h-[2px] rounded-full ${tab.indicatorColor} shadow-sm`}
          />
        )}
      </button>
    );
  };

  return (
    <aside
      className={`${isPaneMode ? 'w-full min-w-0 max-w-none' : 'w-1/3 min-w-[460px] max-w-[560px]'} flex-shrink-0 h-full bg-card border-r border-glacier/20 flex flex-col z-10 shadow-xl`}
    >
      {/* Tab Navigation Header with Explicit Chromatic Stage Outlines */}
      <div className="flex items-center border-b border-glacier/20 bg-forest p-1 gap-1 min-w-0">
        {/* Primaries: where a board or a craft is chosen (Matrix + Craft) */}
        <div 
          className="flex-[2] min-w-0 flex items-center p-0.5 bg-card/40 border border-waters/45 rounded-lg gap-0.5 shadow-inner"
          title="Board and Craft Choice Group"
        >
          {PRIMARY_TABS.map(renderTabButton)}
        </div>

        {/* Solid CAD Geometry Grouped Box (Plate + Walls + Base) */}
        <div 
          className="flex-[3] min-w-0 flex items-center p-0.5 bg-card/40 border border-sage/45 rounded-lg gap-0.5 shadow-inner"
          title="Solid Hull & Enclosure CAD Generation Group"
        >
          {GEOMETRY_TABS.map(renderTabButton)}
        </div>

        {/* CAM & Production Output */}
        {renderTabButton(EXPORT_TAB)}
      </div>

      {/* Tab Content Panel -- ref lets the mobile D-pad navigator scroll it.
          Vertical stays native touch scroll; horizontal is JS-only (`overflow-x-hidden`, panned by the
          D-pad's left/right) for any tab content wider than the screen. */}
      <div
        ref={studioScrollRef}
        className={`flex-1 overflow-y-auto overflow-x-hidden p-3 pb-[calc(0.75rem+var(--mobile-dpad-inset,0px))] space-y-3 ${editShown || activeTab !== 'production' ? 'bg-void' : ''}`}
      >
        {panelGateLine !== null ? (
          <p className="text-wool font-mono text-xs">{panelGateLine}</p>
        ) : (
          // A tab's own cards are each inside their own boundary (`StudioCardColumn`); this one names the tab itself when it
          // throws outside any card (the Craft tab's cards, a tab's own body), and starts clean on each tab change.
          <StudioCardBoundary key={editShown ? 'edit' : activeTab} name={editShown ? 'Edit menu' : `${activeTab} tab`}>
            <React.Suspense fallback={null}>
              {editShown && <EditKeyTab />}
              {!editShown && activeTab === 'matrix' && <KeyMatrixTab />}
              {!editShown && activeTab === 'craft' && <CraftTab />}
              {!editShown && activeTab === 'plate' && <PlateTab />}
              {!editShown && activeTab === 'case' && <HullWallsTab />}
              {!editShown && activeTab === 'baseplate' && <BasePlateTab />}
              {!editShown && activeTab === 'production' && <ProductionTab />}
            </React.Suspense>
          </StudioCardBoundary>
        )}
      </div>
    </aside>
  );
};
