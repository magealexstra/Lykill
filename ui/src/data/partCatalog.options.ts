/**
 * partCatalog.options -- THE OPTIONS AND THE KINDS OF WALL PART, MADE FROM CATALOG ENTRIES (a pure function of the
 * entries, so the Vite side can make them from `makeCatalog` as the app does from the virtual module). For every folder
 * whose `part` block names an `attach` (`peripheralCatalog.part.ts`) it makes the option the picker lists and the mount
 * rule seats (`WallPartOption`, `wallParts.ts`; `McuOption` for kind `mcu`): one per variant where the folder has
 * variants. A rotary part (kind `keyRotary`) is a part of the board too, set in the socket it is made for
 * and taking its other sockets as options (`rotaryWallOptionOf`). The kinds come from the folders too: one per distinct `kind` found, with the `kindName`
 * its folders agree on and its options (by label), in the order the parts are seated in.
 *
 * A part declared for an `attach` other than `wall`, `floor`, `plate` and `none` is refused, naming its folder, until that way of
 * mounting is built. A folder with a `socket` block (a key or encoder socket) names no `attach` and is not a wall part.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { WallFace, WallPartMountSpec, WallPartOption } from './wallParts';
import type { PeripheralCatalogEntry } from './peripheralCatalog';
import { bandCutCornerOf, isKeySocketDeclaration, resolvedPartsOf, type PartRotaryFit, type ResolvedPart, type PartBoxMm } from './peripheralCatalog.part';
import { categoriesOfPart } from './partCatalog.categories';
import type { LykillWallFit } from '../types/lykillBoard.partSeat';

export interface McuOption extends WallPartOption {
  architecture: string;
  connectivity: 'wired' | 'wireless';
  /** The port of its own a wired controller links a split board's halves through; absent where it links nothing. */
  halfLink?: 'usb';
  pinCount: number;
  /** The MCU's part folder in the peripheral catalog (`peripheralCatalog.ts` key), whose `dimensions.json` holds its
   * `pinHolesMm`; `pinHolesVariant` names the entry of its `variants` block that holds them (the lemon's two). */
  partFolder: string;
  pinHolesVariant?: string;
  /** The footprint names that name this MCU, as KiCad writes them (the board import matches a bay's hint by them). */
  footprintNames: readonly string[];
  /** The MCU's own board, width x length, mm; a PCB board's faceplate is cut over it. Absent: its folder gives none. */
  boardMm?: [number, number];
  /** How far its header holds the MCU's board off a PCB it is soldered to, mm: the gap between the board's face toward
   * the PCB and the PCB's face (`mcuBayFit`'s lift). */
  headerStandoffMm: number;
}

/** One kind of wall part the catalog declares: what the bar and the cards call it and its options in the catalog's order. */
export interface CatalogPartKind {
  kind: string;
  name: string;
  options: WallPartOption[];
}

const WEB_PERIPHERALS = '/assets/peripherals';

/** The kinds the parts are seated in first, in this order; any other kind follows by its id. */
const SEAT_FIRST: readonly string[] = ['mcu', 'trrs', 'powerSwitch'];

/** A wall mount registers its end face flush with the wall's outer face: it is set into the wall whole, its own
 * windows and bores open to the outside. A mount that declares `embedMm` is set into its wall from the inside instead,
 * merged and never cut through (`WallFace.embedMm`). */
const FLUSH_FACE: WallFace = { intoMm: 0 };

/** The cut a mount set into its wall makes: none, named wherever a cut is asked of it. */
const NO_CUT = (where: string): WallPartMountSpec['cutCorner'] => ({ missing: `${where} is set into its wall and merged (embedMm): it makes no cut` });

/** The mount the option `part` of `entry` sits on; `null` with `attach: none`. */
function mountOf(entry: PeripheralCatalogEntry, part: ResolvedPart): WallPartMountSpec | null {
  if (part.attach === 'none') return null;
  const m = part.mount;
  if (!m) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} names attach ${part.attach} and no mount`);
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  const where = `${entry.relPath}/dimensions.json: part ${part.id}`;
  const embedded = m.embedMm !== undefined;
  const corner = embedded ? null : bandCutCornerOf(entry.dimensions, m.band);
  if (corner && 'refusal' in corner && !corner.missing) throw new Error(`${where} ${corner.refusal}`);
  const cutCorner: WallPartMountSpec['cutCorner'] = !corner ? NO_CUT(where) : 'refusal' in corner ? { missing: `${where} ${corner.refusal}` } : corner;
  return {
    glbPath: `${dir}/${m.file}`,
    ...(m.cap !== undefined ? { capGlbPath: `${dir}/${m.cap}` } : {}),
    dimensionsPath: `${dir}/dimensions.json`,
    ...(part.ownMount ? { variant: part.variant } : {}),
    boxMm: m.boxMm,
    boardSeatYMm: m.boardSeatYMm,
    ...(m.boardSeatXMm !== undefined ? { boardSeatXMm: m.boardSeatXMm } : {}),
    ...(m.boardSeatZMm !== undefined ? { boardSeatZMm: m.boardSeatZMm } : {}),
    ...(m.faceEnd === 'highZ' ? { faceEnd: 'highZ' as const } : {}),
    bodyBoxMm: m.bodyBoxMm,
    band: m.band,
    cutCorner,
    arms: m.arms,
    openings: m.openings ?? [],
    wallFace: embedded ? { ...FLUSH_FACE, embedMm: m.embedMm } : FLUSH_FACE,
    ...(m.faceName !== undefined ? { faceName: m.faceName } : {}),
    ...(m.secondFace !== undefined ? { secondFace: m.secondFace } : {}),
  };
}

/** The wall figures the folder of `entry` declares for the option `part` (`wall.fitMm`, the variant's own where it gives
 * one): only those it gives, none where it declares none (`wallFitMm`). */
function wallFitOf(entry: PeripheralCatalogEntry, part: ResolvedPart): Partial<LykillWallFit> | undefined {
  const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const dims = entry.dimensions;
  const variants = dims?.variants;
  const own = part.variant !== undefined && isRecord(variants) ? variants[part.variant] : undefined;
  const given = (holder: unknown): unknown => (isRecord(holder) && isRecord(holder.wall) ? holder.wall.fitMm : undefined);
  const fitMm = given(own) ?? given(dims);
  if (!isRecord(fitMm)) return undefined;
  const out: Partial<LykillWallFit> = {};
  for (const figure of ['landing', 'keepOutOver', 'blockOuterMargin'] as const) {
    const mm = fitMm[figure];
    if (typeof mm === 'number') out[figure] = mm;
  }
  return out;
}

/** The option the picker lists for the option `part` of `entry`. */
function wallOptionOf(entry: PeripheralCatalogEntry, part: ResolvedPart): WallPartOption {
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  const boardHeightMm = part.mcu?.boardHeightMm ?? part.boardHeightMm;
  const wallFitMm = wallFitOf(entry, part);
  if (part.modelFrame === 'socket' || part.modelFrame === 'key') {
    throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is a wall part and names modelFrame ${part.modelFrame}`);
  }
  return {
    value: part.id,
    label: part.label,
    desc: part.desc,
    glbPath: part.model === '' ? '' : `${dir}/${part.model}`,
    ...(part.thumb !== undefined ? { thumbPath: `${dir}/${part.thumb}` } : {}),
    modelFrame: part.modelFrame,
    partFolder: entry.relPath,
    categories: categoriesOfPart(part),
    ...(wallFitMm ? { wallFitMm } : {}),
    ...(part.faced !== undefined ? { faced: part.faced } : {}),
    ...(boardHeightMm !== undefined ? { boardHeightMm } : {}),
    ...(part.attach !== undefined ? { attach: part.attach } : {}),
    mount: mountOf(entry, part),
    ...(part.mounting !== undefined ? { mounting: part.mounting } : {}),
    ...(part.seatFaces !== undefined ? { seatFaces: part.seatFaces } : {}),
    ...(part.insert !== undefined ? { insertScrew: part.insert.screw } : {}),
    ...(part.insert?.lengthMm !== undefined ? { insertLengthMm: part.insert.lengthMm } : {}),
    ...(part.landing !== undefined ? { landing: part.landing } : {}),
    ...(part.variant !== undefined ? { group: { id: entry.relPath, name: entry.part?.label ?? entry.name, variantLabel: part.variantLabel ?? part.label, variantsAre: entry.part?.variantsAre ?? 'sizes' } } : {}),
  };
}

/** The MCU option of `part` (kind `mcu`) over its wall option. */
function mcuOptionOf(entry: PeripheralCatalogEntry, part: ResolvedPart, option: WallPartOption): McuOption {
  const mcu = part.mcu;
  if (!mcu) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind mcu and has no mcu block`);
  // The folder's own `variants` figures (the lemon's), where it types them; the Pro Micro and the nice!nano read the folder's.
  const figures = entry.dimensions?.variants;
  const typed = part.variant !== undefined && typeof figures === 'object' && figures !== null && part.variant in figures;
  return {
    ...option,
    architecture: mcu.architecture,
    connectivity: mcu.connectivity,
    ...(mcu.halfLink ? { halfLink: mcu.halfLink } : {}),
    pinCount: mcu.pinCount,
    headerStandoffMm: mcu.headerStandoffMm,
    footprintNames: mcu.footprintNames,
    ...(mcu.boardMm ? { boardMm: mcu.boardMm } : {}),
    partFolder: entry.relPath,
    ...(typed ? { pinHolesVariant: part.variant } : {}),
  };
}

/** An encoder socket a socket folder declares (kind `encoderSocket`): what a rotary part of the board takes as its mount. */
interface EncoderSocketFolder {
  entry: PeripheralCatalogEntry;
  part: ResolvedPart;
}

/** The box two boxes make together. */
const hullOf = (a: PartBoxMm, b: PartBoxMm): PartBoxMm => ({
  min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])],
  max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])],
});

/**
 * A ROTARY PART AS A PART OF THE BOARD (kind `keyRotary`), set in `fit`'s socket as the socket is set in the faceplate or a
 * wall, the same way in both: the socket's top face on the plate's top or the wall's outside. The mount is that socket: its GLB, its band the socket's measured one (`socket.band`, its top the plate's top, the
 * socket's z 0), its box the band's prism with what stands above and below it, its body that and the part's model as
 * seated. The model stands in the socket's axes (as it stands in a key's), raised by the fit's faces (`seatFaces`).
 */
function rotaryOptionIn(
  entry: PeripheralCatalogEntry, part: ResolvedPart, fit: PartRotaryFit, sockets: ReadonlyMap<string, EncoderSocketFolder>,
): WallPartOption {
  const at = `${entry.relPath}/dimensions.json: part ${part.id}`;
  if (!part.rotary || !fit.faces) throw new Error(`${at} is kind keyRotary and its fit in ${fit.socket} has no faces`);
  const socket = sockets.get(fit.socket);
  if (!socket) throw new Error(`${at} rotary.fits names ${fit.socket}, which no encoder socket folder declares`);
  const block = socket.part.socket;
  if (!block || isKeySocketDeclaration(block)) throw new Error(`${socket.entry.relPath}/dimensions.json: part ${socket.part.id} is no encoder socket`);
  const scan = block.band[0];
  if (!scan) throw new Error(`${socket.entry.relPath}/dimensions.json: part ${socket.part.id} has no band (npm run sockets:measure -- --bands)`);
  const lift = fit.faces.socketZMm - fit.faces.partZMm;
  const [hx, hy] = [scan.widthXMm / 2, scan.lengthYMm / 2];
  const boxMm: PartBoxMm = {
    min: [scan.centreXMm - hx, scan.centreYMm - hy, scan.bandBottomZMm - scan.belowMm],
    max: [scan.centreXMm + hx, scan.centreYMm + hy, scan.bandTopZMm + scan.aboveMm],
  };
  const m = part.rotary.modelBoundsMm;
  const [cx, cy] = fit.centreMm ?? [0, 0];
  const seated = hullOf(boxMm, { min: [m.min[0] + cx, m.min[1] + cy, m.min[2] + lift], max: [m.max[0] + cx, m.max[1] + cy, m.max[2] + lift] });
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  const socketDir = `${WEB_PERIPHERALS}/${socket.entry.relPath}`;
  const wallFitMm = wallFitOf(entry, part);
  return {
    value: part.id,
    label: part.label,
    desc: part.desc,
    glbPath: part.model === '' ? '' : `${dir}/${part.model}`,
    ...(part.thumb !== undefined ? { thumbPath: `${dir}/${part.thumb}` } : {}),
    modelFrame: 'mount',
    seatFaces: fit.faces,
    ...(fit.centreMm ? { seatCentreMm: fit.centreMm } : {}),
    mounting: fit.mounting,
    partFolder: entry.relPath,
    categories: categoriesOfPart(part),
    ...(wallFitMm ? { wallFitMm } : {}),
    socket: fit.socket,
    ...(part.landing !== undefined ? { landing: part.landing } : {}),
    mount: {
      glbPath: `${socketDir}/${socket.part.model}`,
      dimensionsPath: `${socketDir}/dimensions.json`,
      boxMm,
      boardSeatYMm: 0,
      faceEnd: 'highZ',
      band: {
        widthMm: scan.widthXMm, heightMm: scan.lengthYMm, depthMm: scan.heightMm,
        centreMm: [scan.centreXMm, scan.centreYMm], faceZMm: scan.bandTopZMm,
      },
      cutCorner: typeof block.cutCornerMm === 'number'
        ? { cornerMm: block.cutCornerMm }
        : { missing: `${socket.entry.relPath}/dimensions.json: part ${socket.part.id} declares no rounding for its cut: socket.cutCornerMm (0 for a square cut)` },
      arms: [],
      bodyBoxMm: { min: seated.min, max: [seated.max[0], seated.max[1], scan.bandTopZMm] },
      openings: [],
      // On a wall the socket sits as it sits in the faceplate: its top face flush with the wall's outside, what stands
      // above that face (`aboveMm`) proud of it, the part's square body inside the case and its round end outside.
      wallFace: { intoMm: scan.aboveMm },
    },
  };
}

/**
 * A ROTARY PART AS A PART OF THE BOARD (kind `keyRotary`): the option the picker adds and the mount rule seats. It is set
 * in the socket the part is made for (`rotary.fits[0]`) and carries, as `socketOptions`, the part set in each of its other
 * fits that declare their faces (a fit with none, a PCB's socket, is not a socket of the board's parts).
 */
function rotaryWallOptionOf(entry: PeripheralCatalogEntry, part: ResolvedPart, sockets: ReadonlyMap<string, EncoderSocketFolder>): WallPartOption {
  const fits = part.rotary?.fits ?? [];
  if (!fits[0]?.faces) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind keyRotary and has no default fit with its faces`);
  const socketOptions = fits.filter((fit) => fit.faces).map((fit) => rotaryOptionIn(entry, part, fit, sockets));
  return { ...socketOptions[0], socketOptions };
}

/** Every encoder socket `entries` declare, by id. */
function encoderSocketsOf(entries: readonly PeripheralCatalogEntry[]): Map<string, EncoderSocketFolder> {
  const out = new Map<string, EncoderSocketFolder>();
  for (const entry of entries) {
    for (const part of entry.part ? resolvedPartsOf(entry.part) : []) if (part.kind === 'encoderSocket') out.set(part.id, { entry, part });
  }
  return out;
}

const seatRank = (kind: string): number => {
  const first = SEAT_FIRST.indexOf(kind);
  return first === -1 ? SEAT_FIRST.length : first;
};

/** Options by label, case aside and numbers by value ("4-pin" before "12-pin"): the picker's order within a kind, so
 * the folders' order never shows. */
const byLabel = (a: WallPartOption, b: WallPartOption): number =>
  a.label.localeCompare(b.label, 'en', { numeric: true, sensitivity: 'base' });

/** The variants of one folder stay together in the order the folder declares them (never sorted by their labels, so
 * "10-pin" does not come before "2-pin"); a folder, and a part that stands alone, sort by their name, numbers by value. */
const byGroupName = (a: WallPartOption, b: WallPartOption): number => {
  const byName = (a.group?.name ?? a.label).localeCompare(b.group?.name ?? b.label, 'en', { numeric: true, sensitivity: 'base' });
  return byName !== 0 ? byName : a.group !== undefined && a.group.id === b.group?.id ? 0 : byLabel(a, b);
};

/** Every wall part kind `entries` declare, in the order the parts are seated in, each with its options (by label); and the MCUs. */
export function catalogPartKindsOf(entries: readonly PeripheralCatalogEntry[]): { kinds: CatalogPartKind[]; mcus: McuOption[] } {
  const byKind = new Map<string, CatalogPartKind>();
  const mcus: McuOption[] = [];
  const sockets = encoderSocketsOf(entries);
  const add = (part: ResolvedPart, option: WallPartOption): void => {
    const kind = byKind.get(part.kind) ?? { kind: part.kind, name: part.kindName, options: [] };
    kind.options.push(option);
    byKind.set(part.kind, kind);
  };
  for (const entry of entries) {
    if (!entry.part) continue;
    for (const part of resolvedPartsOf(entry.part)) {
      if (part.kind === 'keyRotary') {
        add(part, rotaryWallOptionOf(entry, part, sockets));
        continue;
      }
      if (part.attach === undefined) continue;
      if (part.attach !== 'wall' && part.attach !== 'none' && part.attach !== 'floor' && part.attach !== 'plate') {
        throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} names attach ${part.attach}, which is not built yet`);
      }
      const wall = wallOptionOf(entry, part);
      let option: WallPartOption = wall;
      if (part.kind === 'mcu') {
        const mcu = mcuOptionOf(entry, part, wall);
        mcus.push(mcu);
        option = mcu;
      }
      add(part, option);
    }
  }
  for (const kind of byKind.values()) kind.options.sort(byGroupName);
  mcus.sort(byLabel);
  const kinds = [...byKind.values()].sort((a, b) => seatRank(a.kind) - seatRank(b.kind) || a.kind.localeCompare(b.kind));
  return { kinds, mcus };
}
