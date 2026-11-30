/**
 * lykillApi.craftPlacing -- the `craft` command (`CRAFT_COMMANDS`): the Craft tab's drill-down (top, panel, box), open
 * `<id>`, hardware on|off, importDxf `<path>`, param `<field> <json>`, export, hole ..., and the placing on the open
 * craft (select, addPart, movePart, corner: `craftPlacingCommand`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CommandOutcome } from './lykillApi.types';
import { useCraftStore } from '@/stores/craftStore';
import { facePanelsOf } from '@/components/studio/craft/craftPartEdits';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { done, jsonValueOf, oneOf } from './lykillApi.args';
import { craftHoleCommand } from './lykillApi.holes';
import { craftListingOf } from '@/data/smidLoader';
import { importCraftDxf } from '@/components/studio/craft/craftFile';
import { craftExportReadout } from '@/components/studio/craft/craftExport';
import { wallPickerPartOf } from '@/components/viewport/PartPickerModal/partPicker.wallParts';
import { takesFaceplate } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { addCraftPart, choiceOf, cornerSelectedCraftPart, placeSelectedCraftPart } from '@/components/studio/craft/craftPlacing';
import { SMID_CORNERS_OF, type LykillSmid } from '@/types/lykillSmid';

/** `craft select`, `craft addPart`, `craft movePart` and `craft corner`: the placing on the open craft, as its taps, its picker's Add
 * and its gizmo do it. */
export function craftPlacingCommand(args: string[]): CommandOutcome {
  const c = useCraftStore.getState();
  const file = c.open?.file;
  if (!file) return { error: `craft ${args[0]}: no craft file is loaded (craft open <id> first)` };
  if (args[0] === 'select') {
    const face = args.length === 2 ? facePanelsOf(file.panels).find((p) => p.face === args[1])?.face : undefined;
    if (!face) return { error: `craft select takes one of the craft's panels: ${facePanelsOf(file.panels).map((p) => p.face).join(', ')}` };
    c.choosePanel(face, null);
    useKeyboardStore.getState().openEditMenu();
    return done();
  }
  if (args[0] === 'addPart') {
    const picked = args.length === 2 || args.length === 3 ? wallPickerPartOf(args[1]) : undefined;
    if (!picked || !takesFaceplate(picked.option)) {
      return { error: 'craft addPart takes a catalog part a faceplate takes as <kind:type> (powerSwitch:rocker), and a socket of it' };
    }
    try {
      addCraftPart(choiceOf(picked, args[2]));
    } catch (err) {
      return { error: `craft addPart ${args[1]}: ${err instanceof Error ? err.message : String(err)}` };
    }
    return done();
  }
  if (args[0] === 'corner') {
    const faces = file.kind === 'box' && c.selectedPartId !== null ? SMID_CORNERS_OF[c.chosenPanel] : [];
    const corner = args[1] === 'none' ? null : faces.find((f) => f === args[1]);
    const face = args[2] ?? 'end';
    if ((args.length !== 2 && args.length !== 3) || corner === undefined || (face !== 'end' && face !== 'second')) {
      return { error: `craft corner takes a corner of the selected part's panel (${[...faces, 'none'].join(', ')}) and end or second` };
    }
    if (c.selectedPartId === null) return { error: 'craft corner: no part is selected (craft addPart, or a tap on a part)' };
    cornerSelectedCraftPart({ corner, face });
    return done();
  }
  const [x, y, yawDeg] = args.slice(1).map(Number);
  if (args.length !== 4 || ![x, y, yawDeg].every(Number.isFinite)) return { error: 'craft movePart takes x, y (mm) and yaw (degrees)' };
  if (c.selectedPartId === null) return { error: 'craft movePart: no part is selected (craft addPart, or a tap on a part)' };
  placeSelectedCraftPart({ x, y, yawDeg });
  return done();
}

/** The `craft` command: the Craft tab's drill-down, open, hardware, DXF import, param, export, and the placing and hole commands. */
export const CRAFT_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  craft: async (args) => {
    const c = useCraftStore.getState();
    if (args.length === 2 && args[0] === 'importDxf') {
      if (!args[1].startsWith('/')) return { error: 'craft importDxf takes the absolute path of a DXF inside the project' };
      // The dev server serves a file under the project root at `/@fs/<absolute path>`; the file is read as the picker's
      // file is, by name and text.
      const res = await fetch(`/@fs${args[1]}`);
      if (!res.ok) return { error: `craft importDxf: the dev server answered ${res.status} for ${args[1]}` };
      importCraftDxf(await res.text(), args[1].split('/').pop() ?? args[1]);
      return done();
    }
    if (args[0] === 'select' || args[0] === 'addPart' || args[0] === 'movePart' || args[0] === 'corner') return craftPlacingCommand(args);
    if (args[0] === 'hole') return craftHoleCommand(args.slice(1));
    if (args.length === 1 && args[0] === 'export') return { ok: true, ...craftExportReadout() };
    if (args[0] === 'param') {
      const value = jsonValueOf(args.slice(2));
      if (args.length < 3 || value === undefined) return { error: 'craft param takes a field of the open craft\'s file and its value as JSON' };
      if (!c.open?.file) return { error: 'craft param: no craft file is loaded (craft open <id> first)' };
      const field = args[1];
      if (!(field in c.open.file)) return { error: `craft param: the open craft's file has no field \`${field}\`` };
      c.editOpenFile((file) => ({ ...file, [field]: value } as LykillSmid));
      return done();
    }
    if (args[0] === 'hardware') {
      const on = args.length === 2 ? oneOf([args[1]], ['on', 'off'] as const) : null;
      if (!on) return { error: 'craft hardware takes on or off' };
      c.setStage(on === 'on' ? 'hardware' : 'plate');
      return done();
    }
    if (args.length === 2 && args[0] === 'open') {
      const listing = craftListingOf(args[1]);
      if (!listing) return { error: `craft open: no craft file has the id '${args[1]}'` };
      const kind = listing.kind ?? (c.level === 'top' ? null : c.level);
      if (!kind) return { error: `craft open ${args[1]}: its file names no kind it can be listed under (craft panel or craft box first)` };
      useKeyboardStore.getState().setActiveStudioTab('craft');
      await c.openCraft(listing.id, kind);
      return done();
    }
    const level = args.length === 1 ? oneOf(args, ['top', 'panel', 'box'] as const) : null;
    if (!level) return { error: 'craft takes top, panel or box, open <id>, hardware on|off, importDxf <path>, select, addPart or movePart' };
    c.enterCraftLevel(level);
    return done();
  },
};
