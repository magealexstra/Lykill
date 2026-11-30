/**
 * ViewportVisibilityHUD.craft -- the HUD of a craft: the craft's chips of the HUD's one set
 * (`ViewportVisibilityHUD.chips.ts`), in its rows and order, every row filling the HUD's width (`HudRow`), with its names and icons, each backed by the craft store, so
 * a toggle made here never reaches the keyboard's. A Box leads with the swap between its two views, [Box Flat] (the net)
 * and [Box] (assembled). Both kinds have [Face] (the faceplate: a Panel's one panel, a box's top alone) and the part
 * chips [Parts] [HAT] [SBC] (each the bodies of its parts; the panel keeps the cuts it makes for their sockets); a Box
 * also has a chip per side, [Front] [Back] [Left] [Right] (the front and back with the blocks they carry), and [Base]
 * (its baseplate) once the header's Hardware pill has brought it into being. A craft draws no keys, switches, walls,
 * fasteners, PCB or zones, so it has none of their chips.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { LayoutGrid, Package } from 'lucide-react';
import { useCraftStore, type BoxView, type CraftLayer } from '@/stores/craftStore';
import type { LykillSmidKind } from '@/types/lykillSmid';
import { HudChip, HudFrame, HudRow } from './ViewportVisibilityHUD.chip';
import { HUD_CHIPS, HUD_ROWS, type HudChipId } from './ViewportVisibilityHUD.chips';

/** A box's two views, the swap's chips. */
const BOX_VIEWS: ReadonlyArray<{ view: BoxView; label: string; tooltip: string; icon: typeof Package }> = [
  { view: 'flat', label: 'Box Flat', tooltip: 'The box\'s panels laid out flat as its net', icon: LayoutGrid },
  { view: 'assembled', label: 'Box', tooltip: 'The box assembled', icon: Package },
];

/** Each chip a craft has: what it hides, and whether a Panel has it too. */
const CRAFT_CHIPS: Readonly<Record<CraftLayer, { tooltip: string; isBoxOnly: boolean }>> = {
  face: { tooltip: 'Click to show or hide the faceplate (a box\'s top)', isBoxOnly: false },
  front: { tooltip: 'Click to show or hide the front panel and its blocks', isBoxOnly: true },
  back: { tooltip: 'Click to show or hide the back panel and its blocks', isBoxOnly: true },
  left: { tooltip: 'Click to show or hide the left panel', isBoxOnly: true },
  right: { tooltip: 'Click to show or hide the right panel', isBoxOnly: true },
  base: { tooltip: 'Click to show or hide the baseplate', isBoxOnly: true },
  parts: { tooltip: 'Click to show or hide the parts\' bodies (buttons, encoders, joysticks); the sockets stay', isBoxOnly: false },
  hat: { tooltip: 'Click to show or hide the PCB add-ons\' bodies (microcontrollers, TRRS, USB-C); the sockets stay', isBoxOnly: false },
  sbc: { tooltip: 'Click to show or hide the single-board computers\' bodies; the sockets stay', isBoxOnly: false },
};

/** Whether chip `id` is one a craft has. */
const isCraftLayer = (id: HudChipId): id is CraftLayer => id in CRAFT_CHIPS;

export const CraftVisibilityHUD: React.FC<{ kind: LykillSmidKind }> = ({ kind }) => {
  const boxView = useCraftStore((s) => s.boxView);
  const setBoxView = useCraftStore((s) => s.setBoxView);
  const shown = useCraftStore((s) => s.shown);
  const toggleLayer = useCraftStore((s) => s.toggleLayer);
  const hardware = useCraftStore((s) => s.stage === 'hardware');
  // A Panel has no box's chip, and the baseplate exists only at the Hardware stage.
  const has = (id: HudChipId): id is CraftLayer => isCraftLayer(id)
    && (!CRAFT_CHIPS[id].isBoxOnly || kind === 'box') && (id !== 'base' || hardware);
  const rows = HUD_ROWS.map((row) => row.filter(has));
  return (
    <HudFrame>
      {kind === 'box' && (
        <HudRow label="Box view">
          {BOX_VIEWS.map(({ view, label, tooltip, icon }) => (
            <HudChip
              key={view}
              label={label}
              tooltip={tooltip}
              icon={icon}
              isActive={boxView === view}
              onToggle={() => setBoxView(view)}
            />
          ))}
        </HudRow>
      )}
      {rows.map((row, i) => row.length > 0 && (
        <HudRow key={i}>
          {row.map((layer) => (
            <HudChip
              key={layer}
              label={HUD_CHIPS[layer].label}
              tooltip={CRAFT_CHIPS[layer].tooltip}
              icon={HUD_CHIPS[layer].icon}
              isActive={shown[layer]}
              onToggle={() => toggleLayer(layer)}
            />
          ))}
        </HudRow>
      ))}
    </HudFrame>
  );
};
