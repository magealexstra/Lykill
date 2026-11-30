/**
 * plateCheck.holes.ts -- `--hole <surface>:<shape>:<size>[@<x>,<y>[,<h>]]` (repeatable, with `--flat`, or `--ergonomic --walls` on a welled half): the Cutter's
 * holes on the half, a `wall`, `plate` or `base` hole, a `circle` or a `square`, its size in mm, standing at the plan
 * point given (a wall hole at the wall's point nearest it, `h` mm over the case's floor) or where the chip starts a new hole's dot (`holes/holes.frames.ts`
 * `holeStartOf`: a wall hole on the nearest free span to the back wall's middle at half its height, the plate's or the base's centre). The half is read and built with them as the app builds it, and three lines say what they did:
 *   - `holes:` each hole, its surface, its size and its cut, and where it stands;
 *   - `stages:` the side's stages on one fresh cache, built first with no hole and then with the holes, each named kept
 *     or rerun, with the walls step's time at each: a stage that reads no hole of the asked surface is kept;
 *   - `walls piece:` the walls' own mesh as the export reads it, at no hole and with the holes: its bodies and genus
 *     (a wall hole adds one).
 * The plate's hole is read on the `full:` line (the export's tripwire) and the base's on the `baseplate:` line.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { HoleRecord, HoleShape, HoleSurface } from '@/types/keyboardTypes.holes';
import { holeStartOf, type HalfHoleFrames, type WallHoleFrameOf } from '@/components/viewport/holes/holes.frames';
import { exportTripwireOf } from '@/components/viewport/shell/shellExport';
import { createSculptedStageCache } from '@/components/viewport/sculpted/sculptedEdits';
import { answerStage, meetStage, readStage, sideStages } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.stageKeys';
import type { SideEnclosureInput, SideEnclosureResult } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder';

/** One `--hole` as asked, and the plan point it stands at where one is given. */
export interface AskedHole {
  surface: HoleSurface;
  shape: HoleShape;
  sizeMm: number;
  at?: { x: number; y: number; heightMm?: number };
}

const SURFACES: readonly HoleSurface[] = ['plate', 'wall', 'base'];
const SHAPES: readonly HoleShape[] = ['circle', 'square'];

/** `<surface>:<shape>:<size>` as a hole asked; throws on anything else. */
export function holeArgOf(arg: string): AskedHole {
  const [spec, place] = arg.split('@');
  const [surface, shape, size] = spec.split(':');
  const sizeMm = Number(size);
  const at = place ? place.split(',').map(Number) : null;
  if (!SURFACES.includes(surface as HoleSurface) || !SHAPES.includes(shape as HoleShape) || !(sizeMm >= 1 && sizeMm <= 30)
    || (at && (at.length < 2 || at.length > 3 || at.some((v) => !Number.isFinite(v))))) {
    throw new Error(`--hole ${arg}: give <plate|wall|base>:<circle|square>:<1 to 30 mm>[@<x>,<y>[,<height over the floor>]]`);
  }
  const height = at && at.length === 3 && surface === 'wall' ? { heightMm: at[2] } : {};
  return { surface: surface as HoleSurface, shape: shape as HoleShape, sizeMm, ...(at ? { at: { x: at[0], y: at[1], ...height } } : {}) };
}

type P = { x: number; y: number };

/** The asked holes as the half's records, each where the chip starts its dot: the plate and the base on the half's
 * plate outline `outline` (from `floorZ` to `topZ`), a wall hole on the walls as built (`wall`, `holes.flatFrame.ts`). */
export function askedHoleRecords(
  asked: readonly AskedHole[], side: 'left' | 'right', outline: readonly P[], floorZ: number, topZ: number, wall: WallHoleFrameOf | null,
): HoleRecord[] {
  const loop = outline.map((p) => ({ x: p.x, y: p.y }));
  // A start reads the surfaces' outlines alone: the base's inner face is not read here, so it is given at its underside.
  return holeRecordsOn(asked, side, { plate: { z: topZ, outline: loop }, wall, base: { z: floorZ, innerZ: floorZ, outline: loop } });
}

/** The asked holes as the half's records, each where the chip starts its dot on the half's surfaces `frames` (a welled
 * half's as its build hands them, `SculptedCoarseShell.holeFrames`). */
export function holeRecordsOn(asked: readonly AskedHole[], side: 'left' | 'right', frames: HalfHoleFrames): HoleRecord[] {
  return asked.flatMap((a, i) => {
    const at = holeStartOf(frames, a.surface, a);
    return at ? [{ id: `hole_${i + 1}`, surface: a.surface, side, ...at, ...a.at, shape: a.shape, sizeMm: a.sizeMm }] : [];
  });
}

/** The `holes:` line. */
export function holesLine(holes: readonly HoleRecord[]): string {
  return `holes: ${holes.map((h) => `${h.id} ${h.surface} ${h.shape} ${h.sizeMm} mm at (${h.x.toFixed(2)}, ${h.y.toFixed(2)}${h.heightMm !== undefined ? `, ${h.heightMm.toFixed(2)} over the floor` : ''})`).join('; ')}`;
}

/** The `stages:` and `walls piece:` lines: the side's stages on one fresh cache, `without` (the input with no hole) then
 * `withHoles`, and the walls' own mesh of each as the export reads it. The half is read alone: on its own floor, its
 * screws solved on its own outline against its own keep-outs, as every half is. */
export function holeStagesLines(mf: ManifoldToplevel, without: SideEnclosureInput, withHoles: SideEnclosureInput): string[] {
  const stages = { cache: createSculptedStageCache(), screen: false };
  const run = (input: SideEnclosureInput) => {
    const read = readStage(stages, input);
    const t0 = performance.now();
    const meet = meetStage(stages, read.value, null);
    const answer = answerStage(stages, meet.value);
    const side = sideStages(stages, answer.value);
    const runs = { meet: meet.reused, answer: answer.reused, ...side.runs };
    return { read: read.reused, runs, ms: performance.now() - t0, piece: piece(mf, side.enclosure) };
  };
  const before = run(without);
  const after = run(withHoles);
  const word = (kept: boolean): string => (kept ? 'kept' : 'rerun');
  return [
    `stages: no hole: the side built in ${before.ms.toFixed(0)} ms; with the holes: read ${word(after.read)}, `
      + `${Object.entries(after.runs).map(([name, kept]) => `${name} ${word(kept)}`).join(', ')}, the side in ${after.ms.toFixed(0)} ms`,
    `walls piece: no hole ${before.piece}; with the holes ${after.piece}`,
  ];
}

/** The walls' own mesh as the export reads it: its bodies and genus. */
function piece(mf: ManifoldToplevel, enclosure: SideEnclosureResult): string {
  const t = exportTripwireOf(mf, enclosure.sidewallGeometry, 0);
  return `${t.components} bod${t.components === 1 ? 'y' : 'ies'}, genus ${t.genus}`;
}
