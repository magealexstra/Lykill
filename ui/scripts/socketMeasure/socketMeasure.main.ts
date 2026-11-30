/**
 * socketMeasure.main.ts -- `npm run sockets:measure`, the socket measurements.
 *
 * The socket's opening is ours: there is no sheet for it. So for each switch standard this loads the standard's PARENT
 * socket GLB (`socketBandParent`: MX `mx`, Choc v2 and Choc V1 `direct_solder`) as a Manifold body, reads the
 * opening's numbers off the mesh (both engines read the scanned bands), and writes them into the standard's switch
 * folder (`part.key.cutoutMm` in its `dimensions.json`, `KEY_PARTS`) with the GLB's path, sha256 and the date
 * (`part.key.cutoutMeasured`). Every other field of the folder is left alone. No sheet figure is checked: the models
 * are the truth the engine builds around; a measured part that differs changes the model, and the script follows.
 *
 * How each field is read (everything is a cross-section of the body at a height z, the top face at z 0):
 * - the opening is the clockwise (hole) polygon of the section that contains the origin;
 * - `cutoutWidthXMm`, `cutoutLengthYMm`: the opening's bounding box just under the top face (z -0.05).
 *
 * `--bands` (`socketMeasure.bands.ts`): scans EVERY socket GLB for its band (the longest z range of
 * one constant rectangular outline), prints one table, and writes each socket folder's `band` list into its
 * `dimensions.json`; with `--check` it compares and exits 1 on a difference.
 * Options: `--check` reads and compares, writes nothing (exit 1 when the folders are not what the models give);
 * `--scan <MX|ChocV2|ChocV1>` prints that parent's opening extent every 0.1 mm of height.
 * Run by `socketMeasure.run.mjs`, which gives it the file system.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { getManifold } from '@/components/viewport/manifold';
import { parseSocketGlb, socketBandDepthMm, socketBandParent } from '@/components/viewport/shell/socketSolid';
import { insideLoop, signedArea } from '@/components/viewport/shell/outline2d';
import { resolveSocketModelPath } from '@/components/viewport/keyModels/keyModels.socketPaths';
import { keySwitchPartOf } from '@/data/partCatalog';

import { runBandScan } from './socketMeasure.bands';
import type { SwitchFamily } from '@/types/keyboardTypes.catalogEnums';

const FAMILIES: SwitchFamily[] = ['MX', 'ChocV2', 'ChocV1'];

/** Just under the top face, mm: where "at the top face" is read (the section there is clear of the top face's own triangles). */
const TOP_READ_MM = 0.05;
/** The opening must be symmetric about the socket's centre to this, mm. */
const SYMMETRY_MM = 0.005;

export interface SocketMeasureIo {
  /** Bytes of a file under the repository root, or `null` when there is none. */
  read: (relPath: string) => Uint8Array | null;
  write: (relPath: string, text: string) => void;
  /** The entries of a directory under the repository root, as paths relative to it (empty when there is none). */
  list: (relDir: string) => string[];
  sha256: (bytes: Uint8Array) => string;
  log: (line: string) => void;
}

type Vec2 = [number, number];

interface Extent { x0: number; x1: number; y0: number; y1: number; pts: Vec2[] }

interface Measured {
  openX: number;
  openY: number;
}

const round = (v: number, places: number): number => Math.round(v * 10 ** places) / 10 ** places;

const boxOf = (pts: Vec2[]): Extent => ({
  x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])), pts,
});

/** The part of a parent body that carries its top face: the body, or the one solid of it that reaches the top. */
function topSolidOf(body: { manifold: Manifold; components: number }, label: string): { solid: Manifold; owned: boolean } {
  if (body.components === 1) return { solid: body.manifold, owned: false };
  const top = body.manifold.boundingBox().max[2];
  const parts = body.manifold.decompose();
  const atTop = parts.filter((p) => p.boundingBox().max[2] >= top - 1e-3);
  parts.filter((p) => !atTop.includes(p)).forEach((p) => p.delete());
  if (atTop.length !== 1) {
    atTop.forEach((p) => p.delete());
    throw new Error(`${label}: ${atTop.length} of the model's ${body.components} solids reach its top face, expected 1`);
  }
  return { solid: atTop[0], owned: true };
}

/** The section at height `z` (negative, under the top face): its outer polygon and the opening (the hole round the origin). */
function sectionAt(solid: Manifold, z: number): { outer: Extent | null; hole: Extent | null } {
  const cs: CrossSection = solid.slice(z);
  try {
    // `toPolygons()` hands back `{x, y}` objects at runtime where the typings say tuples (`outline2d.clipper.ts`).
    const polys = (cs.toPolygons() as unknown as (Vec2 | { x: number; y: number })[][]).map((poly) =>
      poly.map((p): Vec2 => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.y])));
    let outer: Vec2[] | null = null;
    let hole: Vec2[] | null = null;
    for (const p of polys) {
      const area = signedArea(p);
      if (area > 0 && (!outer || area > signedArea(outer))) outer = p;
      if (area < 0 && insideLoop(p, 0, 0) && (!hole || -area < -signedArea(hole))) hole = p;
    }
    return { outer: outer ? boxOf(outer) : null, hole: hole ? boxOf(hole) : null };
  } finally {
    cs.delete();
  }
}

function requireSymmetric(e: Extent, label: string, where: string): void {
  if (Math.abs(e.x0 + e.x1) > SYMMETRY_MM || Math.abs(e.y0 + e.y1) > SYMMETRY_MM) {
    throw new Error(`${label}: the opening is not centred ${where}: x ${e.x0.toFixed(4)}..${e.x1.toFixed(4)}, y ${e.y0.toFixed(4)}..${e.y1.toFixed(4)}`);
  }
}

function measureParent(solid: Manifold, label: string): Measured {
  const bb = solid.boundingBox();
  if (Math.abs(bb.max[2]) > 1e-3) throw new Error(`${label}: the model's top face is at z ${bb.max[2].toFixed(4)}, expected 0`);
  const { outer, hole } = sectionAt(solid, -TOP_READ_MM);
  if (!outer || !hole) throw new Error(`${label}: no outline or no opening at the top face`);
  requireSymmetric(outer, label, 'in its outline');
  requireSymmetric(hole, label, 'at the top face');
  return { openX: round(hole.x1 - hole.x0, 2), openY: round(hole.y1 - hole.y0, 2) };
}

// ---- the switch folders' cutout ---------------------------------------------------------------------------------

interface Source { path: string; sha256: string; date: string }

interface KeyCutout {
  cutoutMm?: { x: number; y: number };
  cutoutMeasured?: { path: string; sha256: string; measured: string };
}

/** The `dimensions.json` of standard `family`'s switch folder (`KEY_PARTS`), under the repository root. */
const folderFileOf = (family: SwitchFamily): string => `assets/peripherals/${keySwitchPartOf(family).folder}/dimensions.json`;

/** The folder's `dimensions.json` text with its `part.key.cutoutMm` set to `m`, measured off `src`; `text` itself where
 * it already holds those figures from that file (a measurement that has not changed keeps the date it was made). */
function withCutout(file: string, text: string, m: Measured, src: Source): string {
  const json = JSON.parse(text) as { part?: { key?: KeyCutout } };
  const key = json.part?.key;
  if (!key) throw new Error(`${file} has no part.key block`);
  const had = key.cutoutMeasured;
  if (key.cutoutMm?.x === m.openX && key.cutoutMm.y === m.openY && had?.path === src.path && had.sha256 === src.sha256) return text;
  key.cutoutMm = { x: m.openX, y: m.openY };
  key.cutoutMeasured = { path: src.path, sha256: src.sha256, measured: src.date };
  return `${JSON.stringify(json, null, 2)}\n`;
}

// ---- the run ----------------------------------------------------------------------------------------------------

interface Options { check: boolean; scan: SwitchFamily | null; bands: boolean }

function parseArgs(argv: string[]): Options {
  const options: Options = { check: false, scan: null, bands: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--check') options.check = true;
    else if (argv[i] === '--bands') options.bands = true;
    else if (argv[i] === '--scan' && FAMILIES.includes(argv[i + 1] as SwitchFamily)) options.scan = argv[++i] as SwitchFamily;
    else throw new Error(`unknown argument '${argv[i]}' (use --check, --bands, --scan <${FAMILIES.join('|')}>)`);
  }
  return options;
}

const bufferOf = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

interface Row { family: SwitchFamily; field: string; had: string; measured: string }

function rowsOf(family: SwitchFamily, m: Measured): Row[] {
  const { cutoutMm } = keySwitchPartOf(family).key;
  const rows: Row[] = [];
  const add = (field: string, had: number | undefined, measured: number, places = 2): void => {
    rows.push({ family, field, had: had === undefined ? '-' : had.toFixed(places), measured: measured.toFixed(places) });
  };
  add('cutoutWidthXMm', cutoutMm.x, m.openX);
  add('cutoutLengthYMm', cutoutMm.y, m.openY);
  return rows;
}

export async function runSocketMeasure(argv: string[], io: SocketMeasureIo): Promise<number> {
  const options = parseArgs(argv);
  const mf: ManifoldToplevel = await getManifold();
  if (options.bands) return runBandScan(mf, options.check, io);
  const date = new Date().toISOString().slice(0, 10);
  const changed: { file: string; text: string }[] = [];
  const table: Row[] = [];

  for (const family of options.scan ? [options.scan] : FAMILIES) {
    const parent = socketBandParent(family);
    const glbUrl = resolveSocketModelPath(parent.socketVariant, parent.switchType);
    const glbPath = glbUrl.replace(/^\//, '');
    const bytes = io.read(glbPath);
    if (!bytes) throw new Error(`${family}: ${glbPath} not found`);
    const label = `${family} (${glbPath})`;
    const body = parseSocketGlb(bufferOf(bytes), mf, socketBandDepthMm(parent.switchType, parent.socketVariant), glbPath);
    const { solid, owned } = topSolidOf(body, label);
    try {
      if (options.scan) {
        io.log(`${label}: top solid ${(-solid.boundingBox().min[2]).toFixed(4)} mm deep; opening extent by depth under the top face`);
        for (let d = TOP_READ_MM; d < -solid.boundingBox().min[2]; d += 0.1) {
          const { hole } = sectionAt(solid, -d);
          io.log(`  ${d.toFixed(2)}  ${hole ? `x ${hole.x0.toFixed(4)}..${hole.x1.toFixed(4)}  y ${hole.y0.toFixed(4)}..${hole.y1.toFixed(4)}  (${hole.pts.length} vertices)` : 'no opening'}`);
        }
        continue;
      }
      const measured = measureParent(solid, label);
      const src: Source = { path: glbPath, sha256: io.sha256(bytes), date };
      table.push(...rowsOf(family, measured));
      const file = folderFileOf(family);
      const text = new TextDecoder().decode(io.read(file) ?? (() => { throw new Error(`${file} not found`); })());
      const next = withCutout(file, text, measured, src);
      if (next !== text) changed.push({ file, text: next });
    } finally {
      if (owned) solid.delete();
      body.manifold.delete();
    }
  }
  if (options.scan) return 0;

  const width = Math.max(...table.map((r) => r.field.length));
  io.log(`${'standard'.padEnd(8)}  ${'field'.padEnd(width)}  ${'folder'.padStart(8)}  ${'measured'.padStart(8)}`);
  for (const r of table) io.log(`${r.family.padEnd(8)}  ${r.field.padEnd(width)}  ${r.had.padStart(8)}  ${r.measured.padStart(8)}${r.had === r.measured ? '' : '  *'}`);

  if (options.check) {
    io.log(changed.length > 0 ? 'CHECK: the switch folders do not hold what the models give (run without --check to write)' : 'CHECK: the switch folders hold what the models give');
    return changed.length > 0 ? 1 : 0;
  }
  for (const c of changed) { io.write(c.file, c.text); io.log(`wrote ${c.file}`); }
  if (changed.length === 0) io.log('the switch folders unchanged');
  return 0;
}
