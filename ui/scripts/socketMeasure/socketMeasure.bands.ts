/**
 * socketMeasure.bands.ts -- `npm run sockets:measure -- --bands` (the band scan).
 *
 * A socket's BAND is the longest z range over which the outer section of its body (the one solid that carries the top
 * face) is one constant rectangle: its bounding box moves by no more than `BAND_TOLERANCE_MM` in any of the four
 * extents, and the outer polygon IS that rectangle (every vertex on the box's sides, no notch, no chamfer). Sections
 * are taken every `BAND_STEP_MM` through the body in its own file frame; the band's ends are bisected between the
 * last section inside it and the first outside. The scan reports the rectangle, its centre, the band's z range, its
 * height, the datum shift that puts the band's TOP at z 0, what stands above the band and what hangs below it.
 *
 * Every socket GLB under `assets/peripherals/sockets/` is scanned: the models each socket folder declares (its
 * `part.model` or `ledSides`, through the catalog), and any file no folder declares, reported as
 * unmapped; an unmapped file with no band is reported as such, and only a declared model without one fails the run. Each
 * folder's `band` list (`part.socket.band` in its `dimensions.json`) is written by this script; nothing else in the file
 * is touched.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { parseSocketGlb } from '@/components/viewport/shell/socketSolid';
import { SOCKET_VARIANT_OPTIONS } from '@/data/socketVariants';
import type { SocketBandScan, SocketModelEntry } from '@/types/keyboardTypes.catalogEnums';
import type { SocketMeasureIo } from './socketMeasure.main';
import { ROTARY_SOCKETS } from '@/data/partCatalog';

const PERIPHERALS_DIR = 'assets/peripherals';
const SOCKETS_DIR = `${PERIPHERALS_DIR}/sockets`;

const BAND_STEP_MM = 0.05;
const BAND_TOLERANCE_MM = 0.02;
/** The outer polygon is the rectangle when it is short of its box's area by less than this, mm squared. */
const RECT_AREA_SLACK_MM2 = 0.05;
/** The band's ends are found against the run's middle section to this, mm: a gentle taper above the band (EC11) is
 * inside the run's own tolerance, and this puts the end where the sides stop being vertical, not 0.02 mm of drift later. */
const EDGE_TOLERANCE_MM = 0.0005;
const BISECT_ROUNDS = 30;

type Vec2 = [number, number];
interface Box { x0: number; x1: number; y0: number; y1: number }
interface Section { box: Box; rect: boolean }

const round2 = (v: number): number => Math.round(v * 100) / 100;
const fixed2 = (v: number): string => (Object.is(round2(v), -0) ? 0 : round2(v)).toFixed(2);

function polyArea(poly: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** The outer polygon of the solid's section at z, as a box and whether the polygon is that rectangle; null when empty. */
function sectionOf(solid: Manifold, z: number): Section | null {
  const cs = solid.slice(z);
  try {
    // `toPolygons()` hands back `{x, y}` objects at runtime where the typings say tuples.
    const polys = (cs.toPolygons() as unknown as (Vec2 | { x: number; y: number })[][]).map((poly) =>
      poly.map((p): Vec2 => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.y])));
    let outer: Vec2[] | null = null;
    for (const p of polys) if (polyArea(p) > 0 && (!outer || polyArea(p) > polyArea(outer))) outer = p;
    if (!outer) return null;
    const box: Box = {
      x0: Math.min(...outer.map((p) => p[0])), x1: Math.max(...outer.map((p) => p[0])),
      y0: Math.min(...outer.map((p) => p[1])), y1: Math.max(...outer.map((p) => p[1])),
    };
    const onSide = (p: Vec2): boolean =>
      Math.abs(p[0] - box.x0) < BAND_TOLERANCE_MM || Math.abs(p[0] - box.x1) < BAND_TOLERANCE_MM
      || Math.abs(p[1] - box.y0) < BAND_TOLERANCE_MM || Math.abs(p[1] - box.y1) < BAND_TOLERANCE_MM;
    const deficit = (box.x1 - box.x0) * (box.y1 - box.y0) - polyArea(outer);
    return { box, rect: outer.every(onSide) && deficit < RECT_AREA_SLACK_MM2 };
  } finally {
    cs.delete();
  }
}

const within = (a: Box, b: Box, tol = BAND_TOLERANCE_MM): boolean =>
  Math.abs(a.x0 - b.x0) <= tol && Math.abs(a.x1 - b.x1) <= tol && Math.abs(a.y0 - b.y0) <= tol && Math.abs(a.y1 - b.y1) <= tol;

/** The body's top solid: of its solids, the one reaching highest (the larger when several reach as high). */
function topSolidOf(body: Manifold): { solid: Manifold; solids: number; owned: boolean } {
  const parts = body.decompose();
  if (parts.length === 1) { parts[0].delete(); return { solid: body, solids: 1, owned: false }; }
  const ranked = [...parts].sort((a, b) => {
    const dz = b.boundingBox().max[2] - a.boundingBox().max[2];
    return Math.abs(dz) > 1e-3 ? dz : b.getProperties().volume - a.getProperties().volume;
  });
  parts.filter((p) => p !== ranked[0]).forEach((p) => p.delete());
  return { solid: ranked[0], solids: parts.length, owned: true };
}

interface ScanResult extends Omit<SocketBandScan, 'path' | 'sha256' | 'measured'> { note: string }

/** The band of one solid: the longest run of sections that are one constant rectangle. */
function scanBand(solid: Manifold, solids: number): ScanResult {
  const bb = solid.boundingBox();
  const zMin = bb.min[2], zMax = bb.max[2];
  const count = Math.floor((zMax - zMin) / BAND_STEP_MM);
  const zs: number[] = [];
  for (let i = 0; i < count; i++) zs.push(zMin + BAND_STEP_MM / 2 + i * BAND_STEP_MM);
  const secs = zs.map((z) => sectionOf(solid, z));

  let best: { from: number; to: number; box: Box } | null = null;
  for (let i = 0; i < zs.length; i++) {
    const first = secs[i];
    if (!first || !first.rect) continue;
    let lo = { ...first.box }, hi = { ...first.box };
    let to = i;
    for (let j = i + 1; j < zs.length; j++) {
      const s = secs[j];
      if (!s || !s.rect) break;
      const nlo = { x0: Math.min(lo.x0, s.box.x0), x1: Math.min(lo.x1, s.box.x1), y0: Math.min(lo.y0, s.box.y0), y1: Math.min(lo.y1, s.box.y1) };
      const nhi = { x0: Math.max(hi.x0, s.box.x0), x1: Math.max(hi.x1, s.box.x1), y0: Math.max(hi.y0, s.box.y0), y1: Math.max(hi.y1, s.box.y1) };
      if (!within(nlo, nhi)) break;
      lo = nlo; hi = nhi; to = j;
    }
    // Longest run wins; on a tie the higher one (the band nearest the top face).
    if (!best || to - i >= best.to - best.from) best = { from: i, to, box: first.box };
  }
  if (!best) throw new Error('no band: no z range holds a constant rectangle outline');

  const ref = secs[Math.floor((best.from + best.to) / 2)]!.box;
  const holds = (z: number): boolean => {
    const s = sectionOf(solid, z);
    return !!s && s.rect && within(s.box, ref, EDGE_TOLERANCE_MM);
  };
  /** The band's end past sample `k` going `dir` (+1 up, -1 down): back off to the last sample that holds the tight
   * tolerance (the run's own loose edge may sit on a taper), then bisect up to the next sample. */
  const edge = (k: number, dir: 1 | -1): number => {
    let i = k;
    while (i !== Math.floor((best.from + best.to) / 2) && !holds(zs[i])) i -= dir;
    let lo = zs[i], hi = zs[i + dir];
    for (let r = 0; r < BISECT_ROUNDS; r++) { const m = (lo + hi) / 2; if (holds(m)) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const bottom = best.from === 0 ? zMin : edge(best.from, -1);
  const top = best.to === zs.length - 1 ? zMax : edge(best.to, 1);
  const mid = ref;
  const w = mid.x1 - mid.x0, l = mid.y1 - mid.y0;
  return {
    widthXMm: round2(w), lengthYMm: round2(l),
    centreXMm: round2((mid.x0 + mid.x1) / 2), centreYMm: round2((mid.y0 + mid.y1) / 2),
    bandBottomZMm: round2(bottom), bandTopZMm: round2(top), heightMm: round2(top - bottom),
    datumShiftMm: round2(-top), aboveMm: round2(zMax - top), belowMm: round2(bottom - zMin),
    solids,
    note: `body z ${fixed2(zMin)} to ${fixed2(zMax)}`,
  };
}

// ---- which GLBs, which folders -------------------------------------------------------------------------------------

interface Target { path: string; owners: string[]; declared: string[] }

/** The GLBs of a key socket folder's model, in the order its band rows are written: the single model, or the north and
 * south LED sides. */
function pathsOfModel(m: SocketModelEntry): string[] {
  if (m.ledSides) return [m.ledSides.north, m.ledSides.south];
  return m.path === '' ? [] : [m.path];
}

/** The folder under `assets/peripherals/` that holds the web path `webPath`. */
function folderOf(webPath: string): string {
  return webPath.replace(`/${PERIPHERALS_DIR}/`, '').split('/').slice(0, -1).join('/');
}

function targets(io: SocketMeasureIo): { list: Target[]; byFolder: Map<string, string[]> } {
  const byPath = new Map<string, Target>();
  const byFolder = new Map<string, string[]>();
  const add = (webPath: string, folder: string, owner: string, declared: string): void => {
    const p = webPath.replace(/^\//, '');
    let t = byPath.get(p);
    if (!t) { t = { path: p, owners: [], declared: [] }; byPath.set(p, t); }
    if (!t.owners.includes(owner)) t.owners.push(owner);
    if (declared && !t.declared.includes(declared)) t.declared.push(declared);
    const paths = byFolder.get(folder) ?? [];
    if (!paths.includes(p)) paths.push(p);
    byFolder.set(folder, paths);
  };
  for (const opt of SOCKET_VARIANT_OPTIONS) for (const m of opt.models) for (const path of pathsOfModel(m)) add(path, m.folder, opt.id, '');
  for (const s of Object.values(ROTARY_SOCKETS)) add(s.path, folderOf(s.path), s.id, `${s.id} depthBelowPlateTopMm ${s.depthBelowPlateTopMm.toFixed(2)}`);
  const walk = (dir: string): string[] => io.list(dir).flatMap((e) => (e.endsWith('.glb') ? [e] : e.includes('.') ? [] : walk(e)));
  for (const f of walk(SOCKETS_DIR)) if (!byPath.has(f)) byPath.set(f, { path: f, owners: [], declared: [] });
  return { list: [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path)), byFolder };
}

// ---- the folders' band lists ------------------------------------------------------------------------------------

/** A band row as the folder's JSON holds it, its fields in the order the type lists them and its numbers to 0.01. */
function rowOf(s: SocketBandScan): SocketBandScan {
  const n = (v: number): number => Number(fixed2(v));
  return {
    path: s.path, widthXMm: n(s.widthXMm), lengthYMm: n(s.lengthYMm), centreXMm: n(s.centreXMm), centreYMm: n(s.centreYMm),
    bandBottomZMm: n(s.bandBottomZMm), bandTopZMm: n(s.bandTopZMm), heightMm: n(s.heightMm), datumShiftMm: n(s.datumShiftMm),
    aboveMm: n(s.aboveMm), belowMm: n(s.belowMm), solids: s.solids, sha256: s.sha256, measured: s.measured,
  };
}

const noDates = (rows: readonly SocketBandScan[]): string => JSON.stringify(rows.map((r) => ({ ...r, measured: '' })));

/** The folder's `dimensions.json` text with its band list set to `scans`; `text` itself where the rows differ at most in
 * their date (a measurement that has not changed keeps the date it was made). */
function withBand(folder: string, text: string, scans: SocketBandScan[]): string {
  const file = JSON.parse(text) as { part?: { socket?: { band?: SocketBandScan[] } } };
  const socket = file.part?.socket;
  if (!socket) throw new Error(`${PERIPHERALS_DIR}/${folder}/dimensions.json has no part.socket block`);
  const rows = scans.map(rowOf);
  if (noDates(socket.band ?? []) === noDates(rows)) return text;
  socket.band = rows;
  return `${JSON.stringify(file, null, 2)}\n`;
}

// ---- the run ----------------------------------------------------------------------------------------------------

export async function runBandScan(mf: ManifoldToplevel, check: boolean, io: SocketMeasureIo): Promise<number> {
  const date = new Date().toISOString().slice(0, 10);
  const { list, byFolder } = targets(io);
  const scans = new Map<string, SocketBandScan>();
  const rows: string[][] = [['socket GLB', 'entry', 'rect XxY', 'centre', 'band z (file)', 'height', 'datum', 'above', 'below', 'solids', 'declared vs scan']];

  for (const t of list) {
    const bytes = io.read(t.path);
    if (!bytes) throw new Error(`${t.path} not found`);
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const body = parseSocketGlb(buf, mf, 0, t.path);
    const top = topSolidOf(body.manifold);
    try {
      let r: ScanResult;
      try {
        r = scanBand(top.solid, body.components);
      } catch (err) {
        if (t.owners.length > 0) throw new Error(`${t.path}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
        rows.push([t.path.replace(`${SOCKETS_DIR}/`, ''), 'unmapped', 'no band', '-', '-', '-', '-', '-', '-', String(body.components), '-']);
        continue;
      }
      scans.set(t.path, { ...r, path: t.path, sha256: io.sha256(bytes), measured: date });
      const diffs = t.declared.map((d) => {
        const n = Number(d.split(' ').pop());
        return Math.abs(n - r.heightMm) > 0.005 ? `${d} (band ${fixed2(r.heightMm)})` : '';
      }).filter(Boolean);
      rows.push([
        t.path.replace(`${SOCKETS_DIR}/`, ''), t.owners.join(',') || 'unmapped',
        `${fixed2(r.widthXMm)} x ${fixed2(r.lengthYMm)}`, `${fixed2(r.centreXMm)},${fixed2(r.centreYMm)}`,
        `${fixed2(r.bandBottomZMm)}..${fixed2(r.bandTopZMm)}`, fixed2(r.heightMm), fixed2(r.datumShiftMm), fixed2(r.aboveMm), fixed2(r.belowMm),
        body.components === 1 ? '1' : `${body.components} (top body)`, diffs.join('; ') || '-',
      ]);
    } finally {
      if (top.owned) top.solid.delete();
      body.manifold.delete();
    }
  }

  const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
  for (const r of rows) io.log(r.map((cell, c) => (c === r.length - 1 ? cell : c <= 1 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join('  '));

  const scansOf = (folder: string): SocketBandScan[] => (byFolder.get(folder) ?? []).flatMap((p) => scans.get(p) ?? []);
  const changed: { file: string; text: string }[] = [];
  for (const folder of byFolder.keys()) {
    const file = `${PERIPHERALS_DIR}/${folder}/dimensions.json`;
    const bytes = io.read(file);
    if (!bytes) throw new Error(`${file} not found`);
    const before = new TextDecoder().decode(bytes);
    const after = withBand(folder, before, scansOf(folder));
    if (after !== before) changed.push({ file, text: after });
  }
  if (check) {
    for (const c of changed) io.log(`differs: ${c.file}`);
    io.log(changed.length > 0 ? 'CHECK: the folders do not hold what the models give (run --bands without --check to write)' : 'CHECK: the folders hold what the models give');
    return changed.length > 0 ? 1 : 0;
  }
  for (const c of changed) { io.write(c.file, c.text); io.log(`wrote ${c.file}`); }
  if (changed.length === 0) io.log('folders unchanged');
  return 0;
}
