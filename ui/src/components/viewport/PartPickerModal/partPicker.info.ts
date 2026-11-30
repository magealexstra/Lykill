/**
 * partPicker.info -- what the picker's info panel says about the selected part and socket. Pure
 * facts, no React. Every figure is the catalog's (`peripheralCatalog.ts`, the entry's `dimensions`) or the
 * socket registry's (`resolveSocketFootprintMm`, `resolveSocketModelHeightMm`); a field the entry does not have is
 * not shown, and nothing is invented.
 *
 * Three groups: the key specs (travel, height above the plate, depth below it, the cutout; an encoder's detents and
 * push switch), the fit on this board (the standard and the cap it takes, a socket for the board's mode or not and
 * why, a cap of another standard than the board's), and the source (author, licence, datasheet).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { resolveSocketFootprintMm, resolveSocketModelHeightMm } from '@/data/socketVariants';
import { resolveKeyPart, type BoardPartSelection } from '@/components/viewport/keyModels/keyModels.keyPart';
import {
  PART_KIND_LABEL, STANDARD_LABEL, socketsForMode, unpickableReason,
  type PickerMode, type PickerPart, type PickerSocket,
} from './partPicker.parts';
import { ROTARY_SOCKETS } from '@/data/partCatalog';
import type { RotarySocketModel } from '@/data/partCatalog.sockets';
import type { LykillKeySocket } from '@/types/lykillBoard.keyPart';

/** One label and value of the panel; `why` is the description the row's info popover carries. */
export interface InfoRow {
  label: string;
  value: string;
  why?: string;
}

export interface SelectionInfo {
  partName: string;
  partThumb: string;
  socketName: string;
  /** The selected cap size's label (`1.5u wide`, `Mixed`); '' when the part has no cap. */
  capName: string;
  specs: InfoRow[];
  fit: InfoRow[];
  source: InfoRow[];
}

type Dims = Record<string, unknown>;

/** A catalog figure: its key, label and unit (the figure is shown only when the entry has a number or a flag for it). */
const PART_SPECS: readonly { key: string; label: string; unit?: string }[] = [
  { key: 'travel_distance_mm', label: 'Total travel', unit: 'mm' },
  { key: 'pre_travel_mm', label: 'Pre-travel', unit: 'mm' },
  { key: 'total_height_above_plate_mm', label: 'Height above the plate', unit: 'mm' },
  { key: 'mounting_depth_below_plate_mm', label: 'Depth below the plate', unit: 'mm' },
  { key: 'plate_thickness_nominal_mm', label: 'Plate thickness, nominal', unit: 'mm' },
  { key: 'bushing_hole_diameter_mm', label: 'Bushing hole diameter', unit: 'mm' },
  { key: 'shaft_diameter_mm', label: 'Shaft diameter', unit: 'mm' },
  { key: 'detents_per_revolution', label: 'Detents per turn' },
  { key: 'switch_actuation_force_gf', label: 'Push force', unit: 'gf' },
];

/** What an encoder's part and socket are. */
const ROTARY_SOCKETS_INFO =
  'The part this encoder key holds and the socket it sits in. Each part lists only the sockets it fits: the KY-040 '
  + 'breakout socket takes the KY-040 module, never a bare EC11. The plate places the socket, the part is drawn at its '
  + 'seat, and the case floor clears the lowest point of socket and part by 1 mm.';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The rows `PART_SPECS` gives for `dims`, with the square cutout and the push switch composed. */
function partSpecRows(dims: Dims): InfoRow[] {
  const rows: InfoRow[] = [];
  const w = dims.cutout_width_x_mm;
  const l = dims.cutout_length_y_mm;
  if (num(w) && num(l)) rows.push({ label: 'Plate cutout', value: `${w} x ${l} mm` });
  for (const spec of PART_SPECS) {
    const v = dims[spec.key];
    if (num(v)) rows.push({ label: spec.label, value: spec.unit ? `${v} ${spec.unit}` : String(v) });
  }
  if (typeof dims.integrated_push_switch === 'boolean') {
    rows.push({ label: 'Push switch', value: dims.integrated_push_switch ? 'Yes' : 'No' });
  }
  return rows;
}

/** The socket's rows: the catalog's footprint and depth when the entry has them, else the registry's for a switch socket. */
function socketSpecRows(socket: PickerSocket, part: PickerPart): InfoRow[] {
  const dims = (socket.entry?.dimensions ?? {}) as Dims;
  const rows: InfoRow[] = [];
  const fx = dims.footprint_x_mm;
  const fy = dims.footprint_y_mm;
  const depth = dims.depth_below_origin_mm;
  if (part.standard) {
    const foot = resolveSocketFootprintMm(socket.id, part.standard);
    const height = resolveSocketModelHeightMm(socket.id, part.standard);
    if (foot) rows.push({ label: 'Socket footprint', value: `${foot.widthXMm} x ${foot.lengthYMm} mm` });
    rows.push({ label: 'Socket depth', value: `${height} mm` });
    return rows;
  }
  if (num(fx) && num(fy)) rows.push({ label: 'Socket footprint', value: `${fx} x ${fy} mm` });
  const own = ROTARY_SOCKETS[socket.id] as RotarySocketModel | undefined;
  const deep = num(depth) ? depth : own?.depthBelowPlateTopMm;
  if (deep !== undefined) rows.push({ label: 'Socket depth', value: `${deep} mm` });
  return rows;
}

/** How a socket is mounted, from the registry's `handWiredOnly` and `pcbOnly` (the picker's `pcbFirst`): a switch's socket is made for hand
 * wiring alone, for a PCB alone, or sits on either; a rotary socket sits on either unless it is made for hand wiring. */
function mounting(socket: PickerSocket, part: PickerPart): string {
  if (part.standard && socket.pcbFirst) return 'PCB';
  return socket.handWiredOnly ? 'Hand-wired' : 'Hand-wired or PCB';
}

/** The panel's facts for `part` in `socket` on this board. */
export function describeSelection(
  part: PickerPart, socket: PickerSocket | undefined, mode: PickerMode, board: BoardPartSelection, capName = '',
): SelectionInfo {
  const partDims = (part.entry?.dimensions ?? {}) as Dims;
  const specs = [...partSpecRows(partDims), ...(socket ? socketSpecRows(socket, part) : [])];

  const fit: InfoRow[] = [{ label: 'Standard', value: part.standard ? STANDARD_LABEL[part.standard] : PART_KIND_LABEL[part.kind] }];
  if (part.standard) {
    const held = resolveKeyPart({ part: part.id, socket: socket?.id }, board);
    if (held.kind === 'switch' && held.capRefusal !== null) {
      fit.push({ label: 'Cap it takes', value: 'None', why: held.capRefusal });
    } else if (held.kind === 'switch') {
      const other = held.keycapProfile !== board.keycapProfile;
      fit.push({
        label: 'Cap it takes',
        value: other ? `${held.keycapProfile}, not the board's ${board.keycapProfile}` : held.keycapProfile,
        why: other
          ? `${STANDARD_LABEL[part.standard]} is not the board's standard, so the key takes that standard's own cap, not the cap the rest of the board wears.`
          : undefined,
      });
    }
  }
  if (!part.standard) {
    fit.push({ label: 'Sockets it fits', value: part.sockets.map((s) => s.label).join(', '), why: ROTARY_SOCKETS_INFO });
  }
  if (socket) fit.push({ label: 'Mounting', value: mounting(socket, part) });
  const reason = unpickableReason(part, mode);
  const has = socketsForMode(part, mode).length > 0;
  fit.push({ label: 'Socket for this board', value: has ? 'Yes' : 'No', why: reason ?? undefined });

  const source: InfoRow[] = [];
  const add = (label: string, value: unknown) => {
    if (typeof value === 'string' && value.trim() !== '') source.push({ label, value });
  };
  add('Part author', part.entry?.author);
  add('Part licence', part.entry?.license);
  add('Datasheet', partDims.datasheet_reference);
  if (socket) {
    add('Socket author', socket.entry?.author);
    add('Socket licence', socket.entry?.license);
    add('Socket datasheet', (socket.entry?.dimensions as Dims | undefined)?.datasheet_reference);
  }

  const socketEntryName = socket?.entry?.name;
  return {
    partName: part.name,
    partThumb: part.thumbPath,
    socketName: socket ? (socketEntryName && socketEntryName !== socket.label ? `${socketEntryName} (${socket.label})` : socket.label) : '',
    capName,
    specs, fit, source,
  };
}

/** The socket of `part` named `id`. */
export function socketOfPart(part: PickerPart, id: LykillKeySocket | undefined): PickerSocket | undefined {
  return part.sockets.find((s) => s.id === id);
}
