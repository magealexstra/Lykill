/**
 * keyboardStore.visibilityActions -- the layer visibility toggles and the solo action of the keyboard store, which
 * part chip shows a part's body (`partLayerShown`), and the markup tool's view: Markup, which shows the PCB alone and
 * puts back the layers it found, its Show Clean toggle and its working face (`keyboardTypes.markup.ts`). Markup ends on
 * its toggle, on a board change and on leaving PCB mode (both through `markupEnded`, written by the store). It does not
 * import the store (`index.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { caseWallsShown, useGeometryStore } from '@/stores/geometryStore';
import type { PartLayer } from '@/data/partCatalog.categories';
import type { MarkupLayerFlag, MarkupLayers } from '@/types/keyboardTypes.markup';
import { KeyboardState } from './types';
import { isPcbRef } from './selectionActions/selectionActions.pcb';

type VisibilityActions = Pick<KeyboardState,
  | 'toggleWristRestEnabled' | 'toggleWristRestVisibility' | 'toggleTentingWedge'
  | 'toggleParts' | 'toggleHat' | 'toggleSbc' | 'toggleLayerVisibility' | 'soloLayerVisibility'
  | 'toggleMarkup' | 'setMarkupShowClean' | 'setMarkupFace'>;

/** Every layer flag Markup keeps, in one order. */
const MARKUP_LAYER_FLAGS: readonly MarkupLayerFlag[] = [
  'showKeycaps', 'showPlate', 'showWalls', 'showBase', 'showSwitches', 'showPCB', 'showHardware',
  'showParts', 'showHat', 'showSbc', 'showWristRest', 'showTentingWedge',
];

/** The layers of `s` as Markup keeps them. */
function markupLayersOf(s: Pick<KeyboardState, MarkupLayerFlag>): MarkupLayers {
  return Object.fromEntries(MARKUP_LAYER_FLAGS.map((flag) => [flag, s[flag]])) as Record<MarkupLayerFlag, boolean>;
}

/** The layers Markup shows: the PCB alone. */
const PCB_ALONE = Object.fromEntries(MARKUP_LAYER_FLAGS.map((flag) => [flag, flag === 'showPCB'])) as MarkupLayers;

/** Markup ended: the layers it found put back (the walls only while a half still shows them) and the items taken out of
 * the selection (they are drawn in Markup alone). Empty while Markup is off. A board change and leaving PCB mode write
 * it too, so neither leaves the layers hidden. */
export function markupEnded(s: Pick<KeyboardState, 'markupLayers' | 'selectedMembers'>): Partial<KeyboardState> {
  if (!s.markupLayers) return {};
  return {
    ...s.markupLayers, showWalls: wallsFlag(s.markupLayers.showWalls), markupLayers: null,
    selectedMembers: s.selectedMembers.filter((m) => !isPcbRef(m) || m.pcb !== 'item'),
  };
}

/** Whether the HUD shows the bodies of the parts of chip `layer` (`partLayerOf`). */
export function partLayerShown(s: Pick<KeyboardState, 'showParts' | 'showHat' | 'showSbc'>, layer: PartLayer): boolean {
  switch (layer) {
    case 'parts': return s.showParts;
    case 'hat': return s.showHat;
    case 'sbc': return s.showSbc;
  }
}

/** The HUD's Walls flag hides and shows the walls in the viewport and nothing else (the HUD is for hiding only; the
 * header's pills are the build stages). It can only be turned on while a half shows walls (the viewport sets it on
 * when the header builds them). */
function wallsFlag(want: boolean): boolean {
  return want ? caseWallsShown(useGeometryStore.getState()) : false;
}

/** The layer visibility toggles and the solo action: plain writes of the `show*` flags, never a history step. */
export function createVisibilityActions(
  set: (partial: Partial<KeyboardState> | ((state: KeyboardState) => Partial<KeyboardState>)) => void,
  get: () => KeyboardState,
): VisibilityActions {
  return {
    // Enabling the rest also shows it; disabling leaves no rest anywhere (the build reads the enable).
    toggleWristRestEnabled: () => set((s) => (s.wristRestEnabled
      ? { wristRestEnabled: false }
      : { wristRestEnabled: true, showWristRest: true })),
    toggleWristRestVisibility: () => set((s) => (s.wristRestEnabled ? { showWristRest: !s.showWristRest } : {})),
    toggleTentingWedge: () => set((s) => ({ showTentingWedge: !s.showTentingWedge })),
    toggleParts: () => set((s) => ({ showParts: !s.showParts })),
    toggleHat: () => set((s) => ({ showHat: !s.showHat })),
    toggleSbc: () => set((s) => ({ showSbc: !s.showSbc })),

    toggleLayerVisibility: (layer: 'keys' | 'face' | 'walls' | 'base' | 'switches' | 'pcb' | 'hardware') => {
      set((s) => {
        switch (layer) {
          case 'keys': return { showKeycaps: !s.showKeycaps };
          case 'face': return { showPlate: !s.showPlate };
          case 'walls': return { showWalls: wallsFlag(!s.showWalls) };
          case 'base': return { showBase: !s.showBase };
          case 'switches': return { showSwitches: !s.showSwitches };
          case 'pcb': return { showPCB: !s.showPCB };
          case 'hardware': return { showHardware: !s.showHardware };
          default: return {};
        }
      });
    },

    soloLayerVisibility: (layer: 'keys' | 'face' | 'walls' | 'base' | 'switches' | 'pcb' | 'hardware' | 'wrist_rest' | 'tenting') => {
      // The Rest layer is soloed only while the rest is enabled; this writes visibility, never the enable.
      if (layer === 'wrist_rest' && !get().wristRestEnabled) return;
      set((s) => {
        const map = {
          keys: s.showKeycaps,
          face: s.showPlate,
          walls: s.showWalls,
          base: s.showBase,
          switches: s.showSwitches,
          pcb: s.showPCB,
          hardware: s.showHardware,
          wrist_rest: s.wristRestEnabled && s.showWristRest,
          tenting: s.showTentingWedge,
        };
        const isTargetSoloed = map[layer] && Object.values(map).filter(Boolean).length === 1;
        const allVisible = isTargetSoloed;
        return {
          showKeycaps: allVisible || layer === 'keys',
          showPlate: allVisible || layer === 'face',
          showWalls: wallsFlag(allVisible || layer === 'walls'),
          showBase: allVisible || layer === 'base',
          showSwitches: allVisible || layer === 'switches',
          showPCB: allVisible || layer === 'pcb',
          showHardware: allVisible || layer === 'hardware',
          showWristRest: allVisible || layer === 'wrist_rest',
          showTentingWedge: allVisible || layer === 'tenting',
        };
      });
    },

    // On: the layers found are kept and every one but the PCB turned off; off: they are put back. The HUD's chips work
    // as ever in between, and what they changed gives way to what Markup found.
    toggleMarkup: () => set((s) => (s.markupLayers ? markupEnded(s) : { ...PCB_ALONE, markupLayers: markupLayersOf(s) })),
    setMarkupShowClean: (on) => set({ markupShowClean: on }),
    setMarkupFace: (face) => set({ markupFace: face }),
  };
}
