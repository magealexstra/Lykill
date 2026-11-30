/**
 * Floating Viewport Visibility HUD.
 *
 * Provides instant top-right toggles for the keyboard's architectural layers, each backed by the keyboard store. Its
 * chips are the keyboard's of the HUD's one set (`ViewportVisibilityHUD.chips.ts`: the names, the icons and the rows'
 * order); a craft's HUD (`CraftVisibilityHUD`) draws its own of the same set, backed by the craft store.
 * Every row fills the HUD's full width (`HudRow`); the HUD is as wide as its widest row.
 * Top Row: [Keys] [Face] [Walls] [Base] [Parts] (the Front, Back, Left and Right chips are a craft's)
 * Middle Row: [Switches] [HAT] [SBC] [Hardware] (the part bodies by their catalog category; no solo but Switches and
 * Hardware)
 * Bottom Row: [PCB] (the PCB model and its marks; on a PCB board alone, hidden on any other) [Rest] [Tenting]
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { caseWallsShown, useGeometryStore } from '@/stores/geometryStore';
import { HudChip, HudFrame, HudRow } from './ViewportVisibilityHUD.chip';
import { HUD_CHIPS, HUD_ROWS, type HudChipId } from './ViewportVisibilityHUD.chips';
import { useShowsPcbBoard } from './pcb/pcbZones.hooks';
import { useBoardStore } from '@/stores/boardStore';
import { isSculptedEngineBoard } from './sculpted/sculptedShell/sculptedShell.engine';

/** The keyboard's chips of the one set. */
type LayerId = Exclude<HudChipId, 'front' | 'back' | 'left' | 'right'>;

interface LayerItem {
  id: LayerId;
  /** The pill's hover text, where the chip's name does not say enough on its own. */
  tooltip?: string;
  isActive: boolean;
  /** Not pressable (greyed): the layer has nothing to show. */
  isDisabled?: boolean;
}

export const ViewportVisibilityHUD: React.FC = () => {
  const {
    showKeycaps,
    showPlate,
    showWalls,
    showBase,
    showSwitches,
    showPCB,
    showHardware,
    showParts,
    showSbc,
    wristRestEnabled,
    showWristRest,
    showTentingWedge,
    showHat,
    ergonomicMode,
    useStandardPcb,
    assignmentEditsByBoard,
    toggleWristRestVisibility,
    toggleTentingWedge,
    toggleHat,
    toggleParts,
    toggleSbc,
    toggleLayerVisibility,
    soloLayerVisibility,
  } = useKeyboardStore(
    useShallow((s) => ({
      showKeycaps: s.showKeycaps,
      showPlate: s.showPlate,
      showWalls: s.showWalls,
      showBase: s.showBase,
      showSwitches: s.showSwitches,
      showPCB: s.showPCB,
      showHardware: s.showHardware,
      showParts: s.showParts,
      showSbc: s.showSbc,
      wristRestEnabled: s.wristRestEnabled,
      showWristRest: s.showWristRest,
      showTentingWedge: s.showTentingWedge,
      showHat: s.showHat,
      ergonomicMode: s.ergonomicMode,
      useStandardPcb: s.useStandardPcb,
      assignmentEditsByBoard: s.assignmentEditsByBoard,
      toggleWristRestVisibility: s.toggleWristRestVisibility,
      toggleTentingWedge: s.toggleTentingWedge,
      toggleHat: s.toggleHat,
      toggleParts: s.toggleParts,
      toggleSbc: s.toggleSbc,
      toggleLayerVisibility: s.toggleLayerVisibility,
      soloLayerVisibility: s.soloLayerVisibility,
    }))
  );
  // Walls hides and shows only; it is greyed while no half has walls to show.
  const wallsBuilt = useGeometryStore(caseWallsShown);
  const channelUp = useGeometryStore((s) => s.devChannelUp);
  // The PCB chip is the PCB board's: a board with no PCB has no chip for it (hidden, never greyed).
  const pcbBoard = useShowsPcbBoard();
  const activeBoard = useBoardStore((b) => b.activeBoard);
  const sculpted = isSculptedEngineBoard({ ergonomicMode, useStandardPcb, assignmentEditsByBoard }, activeBoard);

  const handleToggle = (layer: LayerItem) => {
    if (layer.id === 'wrist_rest') {
      toggleWristRestVisibility();
    } else if (layer.id === 'tenting') {
      toggleTentingWedge();
    } else if (layer.id === 'parts') {
      toggleParts();
    } else if (layer.id === 'hat') {
      toggleHat();
    } else if (layer.id === 'sbc') {
      toggleSbc();
    } else {
      toggleLayerVisibility(layer.id);
    }
  };

  const handleSolo = (layer: LayerItem) => {
    const { id } = layer;
    // The part chips are no model layers: they have no solo.
    if (id === 'parts' || id === 'hat' || id === 'sbc') return;
    soloLayerVisibility(id);
  };

  const layerItems: LayerItem[] = [
    { id: 'keys', tooltip: 'Click to toggle, double-click to solo Keys (Keycaps) layer', isActive: showKeycaps },
    { id: 'face', tooltip: 'Click to toggle, double-click to solo Face (Switch Plate) layer', isActive: showPlate },
    {
      id: 'walls',
      tooltip: wallsBuilt
        ? 'Click to hide the walls, double-click to solo Walls (Case Shell) layer'
        : 'No walls built: build them with Walls or Hardware in the header',
      isActive: showWalls && wallsBuilt,
      isDisabled: !wallsBuilt,
    },
    { id: 'base', tooltip: 'Click to toggle, double-click to solo Base (Baseplate) layer', isActive: showBase },
    { id: 'switches', tooltip: 'Click to toggle, double-click to solo Switches (Switch Housings) layer', isActive: showSwitches },
    { id: 'parts', isActive: showParts },
    { id: 'hat', isActive: showHat },
    { id: 'sbc', isActive: showSbc },
    { id: 'hardware', tooltip: 'Click to toggle, double-click to solo Hardware (the bumpons and the tripod boss) layer', isActive: showHardware },
    ...(pcbBoard ? [{ id: 'pcb' as const, tooltip: 'Click to toggle, double-click to solo the PCB layer (the board and its marks)', isActive: showPCB }] : []),
    {
      id: 'wrist_rest',
      tooltip: wristRestEnabled
        ? 'Click to toggle Wrist Rest layer visibility'
        : 'Enable the wrist rest in the Plate tab (Wrist Rest) to use this layer',
      isActive: wristRestEnabled && showWristRest,
      isDisabled: !wristRestEnabled,
    },
    // The tenting wedge is the flat engine's print; a welled case carries its tent in its own walls and has no wedge to
    // show or hide, so the chip is not offered there.
    ...(sculpted ? [] : [{ id: 'tenting' as const, tooltip: 'Click to toggle Tenting Wedge layer visibility', isActive: showTentingWedge }]),
  ];

  const renderLayerButton = (layer: LayerItem) => (
    <HudChip
      key={layer.id}
      label={HUD_CHIPS[layer.id].label}
      tooltip={layer.tooltip}
      icon={HUD_CHIPS[layer.id].icon}
      isActive={layer.isActive}
      isDisabled={layer.isDisabled}
      onToggle={() => handleToggle(layer)}
      onSolo={() => handleSolo(layer)}
    />
  );

  const layerById = new Map<HudChipId, LayerItem>(layerItems.map((layer) => [layer.id, layer]));
  const rows = HUD_ROWS.map((row) => row.flatMap((id) => layerById.get(id) ?? []));

  return (
    <HudFrame>
      {rows.map((row, i) => (
        <HudRow key={i}>
          {row.map(renderLayerButton)}
          {/* The dev channel's light: on while the app is polling the dev server. */}
          {i === rows.length - 1 && import.meta.env.DEV && (
            <span
              title={channelUp ? 'Dev channel: polling' : 'Dev channel: down'}
              className={`mr-1 h-1.5 w-1.5 shrink-0 rounded-full ${channelUp ? 'bg-sage' : 'bg-wool/30'}`}
            />
          )}
        </HudRow>
      ))}
    </HudFrame>
  );
};
