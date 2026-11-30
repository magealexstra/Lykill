/**
 * ViewportVisibilityHUD.chips -- THE ONE SET OF CHIPS the HUD has in every mode: each chip's name and icon, and the one
 * order the rows show them in. The keyboard's HUD (`ViewportVisibilityHUD.tsx`) and a craft's
 * (`ViewportVisibilityHUD.craft.tsx`) each draw the chips they have from it, so a chip has one name, one icon and one
 * place in a keyboard and a craft, and does the same thing in both:
 *
 * - the bodies: Keys, Face (the faceplate: a keyboard's plate, a Panel, a box's top alone), a box's Front, Back, Left
 *   and Right (each its own panel, the front and back with the blocks they carry), Walls, Base (the baseplate), Parts
 *   (the parts' bodies);
 * - the parts: Switches (the key switches alone), HAT and SBC (each the bodies of the parts of its catalog
 *   categories, `partLayerOf`: the mounts, the sockets and the plate's socket cuts stay drawn), Hardware (the fasteners
 *   and screws);
 * - the rest: PCB (the board's PCB model and its marks; shown on a PCB board alone), Rest, Tenting.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type React from 'react';
import {
  Box, CircleDot, CircuitBoard, Compass, Cpu, Hand, KeyRound, Layers, MemoryStick, PanelBottom,
  PanelLeft, PanelRight, PanelTop, Sliders, Square, Wrench,
} from 'lucide-react';

/** Every chip of the HUD. */
export type HudChipId =
  | 'keys' | 'face' | 'front' | 'back' | 'left' | 'right' | 'walls' | 'base' | 'parts'
  | 'switches' | 'hat' | 'sbc' | 'hardware'
  | 'pcb' | 'wrist_rest' | 'tenting';

/** The rows, top to bottom, each in its order: a HUD draws the chips it has where they stand here. */
export const HUD_ROWS: ReadonlyArray<readonly HudChipId[]> = [
  ['keys', 'face', 'front', 'back', 'left', 'right', 'walls', 'base', 'parts'],
  ['switches', 'hat', 'sbc', 'hardware'],
  ['pcb', 'wrist_rest', 'tenting'],
];

/** Each chip's name and icon. */
export const HUD_CHIPS: Readonly<Record<HudChipId, { label: string; icon: React.ComponentType<{ className?: string }> }>> = {
  keys: { label: 'Keys', icon: KeyRound },
  face: { label: 'Face', icon: Square },
  front: { label: 'Front', icon: PanelBottom },
  back: { label: 'Back', icon: PanelTop },
  left: { label: 'Left', icon: PanelLeft },
  right: { label: 'Right', icon: PanelRight },
  walls: { label: 'Walls', icon: Box },
  base: { label: 'Base', icon: Layers },
  switches: { label: 'Switches', icon: Sliders },
  parts: { label: 'Parts', icon: CircleDot },
  hat: { label: 'HAT', icon: CircuitBoard },
  sbc: { label: 'SBC', icon: MemoryStick },
  hardware: { label: 'Hardware', icon: Wrench },
  pcb: { label: 'PCB', icon: Cpu },
  wrist_rest: { label: 'Rest', icon: Hand },
  tenting: { label: 'Tenting', icon: Compass },
};

