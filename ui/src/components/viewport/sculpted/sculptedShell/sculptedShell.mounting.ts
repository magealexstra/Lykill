/**
 * sculptedShell.mounting.ts -- the baseplate mounting mode of a sculpted half.
 *
 * The flange and the baseplate are two mounting modes. Flange on: the walls carry the flange and nothing here runs.
 * Flange off (the default): the walls grow the plinth, the thickened foot and its ledge (`sculptedWalls.ridge.ts`),
 * the screw bosses are placed on the inner wall by the screw rule both engines share (`shell/shellScrews/`, the band
 * rule, run on the lip, the unedited loop the bosses stand against: a screw at every corner of its band, one for an
 * encoder on the band, and one at the centre of a long run), and the baseplate is the
 * flat engine's, built on the lip and drilled under the bosses (`sculptedBaseplate/`). The shell is one solid, one
 * file per half; the baseplate is its own solid and its own file.
 *
 * THE STAGE (`buildSculptedMounting`), in every complete build: where each boss stands and its solid, each boss apart
 * for the screen, and the baseplate. It joins nothing to the walls. The placement reads the walls' own skins and the
 * plate's mesh (`sculptedWalls.bosses.ts`), and the keys' keep-outs on the floor the walls stand on, the comparison the
 * height solved the floor by before the walls (`sculptedShell.storedHeight.ts`, from the places the rule gives,
 * `wallBossRuleOf`, the one rule both read).
 *
 * The bosses as parts: each boss is handed over apart (`bossParts`), its column and its web less its own insert hole.
 * Nothing of the walls is in one: the part of its hole that reaches into the ridge is cut in the real solid only, where
 * the bosses are fused onto the armed walls (`drillWallBosses`, from `bossMeshes`, `sculptedShell.realSolid.ts`).
 *
 * Everything kept is plain data, and no handle outlives the call that made it: the stage reads each boss's solid out
 * as the kernel's own mesh and frees it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { standingRoomKeepOuts, type PlanHoleCut } from '../../holes/holes.cut';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { resolveInsertHardware, type MagnetJoint } from '@/data/hardwareCatalog';
import { disposeAll } from '../../shell/outline2d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedPlateResult } from '../sculptedPlate';
import { magnetBossSpec } from '../../shell/shellCavity';
import { screwAnchorsOnLoop, type ScrewEncoder, type ScrewRuleResult } from '../../shell/shellScrews';
import { isRotaryFamily } from '../../keyModels/keyModels.rotaryParts';
import { boreSolid, planWallBosses, wallBossTakenSpans, type BossKeepOut, type HeadRuleBossPlace, type SculptedLipResult, type SculptedWallsResult, type WallBossPlan } from '../sculptedWalls';
import { buildSculptedBaseplate, type SculptedBaseplate, type SculptedBaseplateFeetInput } from '../sculptedBaseplate';
import { screwsOnLegs } from '../../enclosure/baseplateGenerator.legs';
import type { KeyKeepOutPlan } from '../../mountToWall/mountToWall.box';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { bossNeedOf, plateLowZ } from './sculptedShell.storedHeight';
import type { InsertBoreTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';

/** The baseplate mode's inputs: the flat board's store fields. Each half solves its own bosses from its own walls; the
 * count is the screw rule's, not an input. */
export interface SculptedShellBaseplateInput {
  /** `baseplateScrewSize` (the baseplate joint's): the screw, its boss and its baseplate hole. */
  screwSize: StandoffScrewSize;
  /** `baseplateThicknessMm`. */
  baseplateThicknessMm: number;
  /** `baseplateScrewHeadStyle`: every baseplate screw's head recess, and how far in the bosses stand so the recess
   * keeps its ring of baseplate. */
  headStyle: ScrewHeadStyle;
  /** The feet: the Desk Interaction card's fields, the half's placed feet and its mount leg's place, in the build
   * frame (`sculptedBaseplate`). */
  feet: SculptedBaseplateFeetInput;
  /** The least screws the user asks for (`fastenerMinCount`, 0 asks nothing): the screw rule adds past its own count,
   * each at the midpoint of the longest run. */
  askedScrewCount: number;
  /** The joint's magnet (`fastenerMode` magnets); `null`: screws. */
  magnet: MagnetJoint | null;
  /** The Export tab's insert bore tolerances, per screw size: the bosses' insert holes. */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
}

/** A solid as the kernel hands it out, every field of its mesh: the positions (the kernel's own 32-bit floats), the
 * triangles, and the runs and faces they came from. The kernel reads all of them back; it drops a vertex it does not
 * need as it does, so the solid made from one is the same shape, not always the same triangles. Plain data. */
interface KernelMesh {
  numProp: 3;
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  mergeFromVert: Uint32Array;
  mergeToVert: Uint32Array;
  runIndex: Uint32Array;
  runOriginalID: Uint32Array;
  runTransform: Float32Array;
  faceID: Uint32Array;
}

export interface SculptedMountingResult {
  /** The plan: where each boss stands and its web. Its `solids` list is empty: no solid is kept. */
  bosses: WallBossPlan;
  /** Each boss apart, index for index with `bosses.bosses`: its column and its web, less its own insert hole. A
   * closed solid each, standing into the wall it is fused to in the real solid. */
  bossParts: ShellMeshArrays[];
  /** Each boss's solid as the placement built it (column and web, no bore), index for index with `bosses.bosses`, as
   * the kernel handed it out: what the real solid fuses (`bossSolidsOf`). */
  bossMeshes: readonly KernelMesh[];
  baseplate: SculptedBaseplate;
  /** The stage's own times. */
  timings: { bossesMs: number; baseplateMs: number };
  log: string[];
}

/** The half's encoders as the screw rule reads them: each socket of a rotary part (a key that holds one, or a part set
 * in the faceplate whose own band is one's, `SocketCriticalPoints3D.ownBand`), its box in plan (its top collar), in the
 * frame of `sockets`. */
export function screwEncodersOf(sockets: readonly SocketCriticalPoints3D[]): ScrewEncoder[] {
  return sockets
    .filter((s) => isRotaryFamily(s.part) || isRotaryFamily(s.ownBand?.socket))
    .map((s) => ({ name: s.keyId, box: s.topCollar.map((v) => [v.x, v.y] as const) }));
}

/** The boss's own width the screw rule reads: its outer diameter, the screw's heat-set boss or with magnets the magnet
 * boss (`sculptedWalls.bosses.ts` builds the same spec). */
export function wallBossWidthMm(bp: Pick<SculptedShellBaseplateInput, 'screwSize' | 'insertBoreToleranceMm' | 'magnet'>): number {
  const screw = resolveInsertHardware(bp.screwSize, bp.insertBoreToleranceMm);
  return (bp.magnet ? magnetBossSpec(bp.magnet, screw) : screw).bossOuterDiameter;
}

/** The screw rule's result in one log line: its screws, the band's corners over the angle and the largest under it,
 * and each encoder on the band or off it. */
export function screwRuleLine(where: string, rule: ScrewRuleResult, takenCount: number): string {
  const over = rule.corners.filter((c) => c.fate !== 'under');
  const under = rule.corners.filter((c) => c.fate === 'under');
  const largestUnder = under.reduce((m, c) => Math.max(m, c.turnDeg), 0);
  const encoders = rule.encoders.map((e) => `${e.name} ${e.onBand ? 'on the band' : 'off the band, no screw'} (${e.wallGapMm.toFixed(1)} mm from its wall)`);
  return `screw rule on ${where} (${rule.perimeterMm.toFixed(1)} mm, ${takenCount} taken span(s)${rule.noFreeWall ? ', no free wall' : ''}): `
    + `${rule.anchors.length} screws, the rule's own ${rule.ownCount} (${rule.anchors.map((a) => a.label).join('; ')}); `
    + `band corners over the angle: ${over.map((c) => `${c.turnDeg.toFixed(1)} deg at (${c.x.toFixed(1)}, ${c.y.toFixed(1)})${c.fate === 'encoder' ? ' with the encoder' : ''}`).join('; ') || 'none'}; `
    + `${under.length} under it, the largest ${largestUnder.toFixed(1)} deg`
    + (encoders.length ? `; encoders: ${encoders.join('; ')}` : '');
}

/**
 * THE SCREW RULE ON THE LIP, the bosses' anchors and their numbers: the rule reads the lip, the loop the bosses stand
 * against (the walls take no edits), with the taken spans out (a boss's box in a part's box or its sleeve, `avoid`), so
 * every screw lands in free wall, and the half's encoders (`screwEncodersOf`). The count is the rule's own, and the
 * count the user asks for adds past it. The mounting places the bosses from it, and the height solve reads the same
 * places.
 */
export function wallBossRuleOf(input: {
  sockets: readonly SocketCriticalPoints3D[];
  lip: SculptedLipResult;
  baseplate: SculptedShellBaseplateInput;
  avoid: readonly BossKeepOut[];
}) {
  const { lip, baseplate: bp } = input;
  const numbers = {
    screwSize: bp.screwSize, headStyle: bp.headStyle, baseplateThicknessMm: bp.baseplateThicknessMm, onLegs: screwsOnLegs(bp.feet.settings),
    magnet: bp.magnet, insertBoreToleranceMm: bp.insertBoreToleranceMm,
  };
  const taken = wallBossTakenSpans(lip, numbers, input.avoid);
  const bossWidthMm = wallBossWidthMm(bp);
  const rule = screwAnchorsOnLoop(lip.ridgeRing, { bossWidthMm, encoders: screwEncodersOf(input.sockets), askedCount: bp.askedScrewCount }, taken);
  const anchors = rule.anchors;
  const screwCount = { ownCount: rule.ownCount, perimeterMm: rule.perimeterMm, bossWidthMm };
  // The bosses the half should keep are every anchor the rule gave, the count asked included.
  return { params: { ...numbers, minCount: anchors.length, screwCount, anchors, noFreeWall: rule.noFreeWall }, line: screwRuleLine('the lip', rule, taken.length) };
}

/** A solid's mesh as plain arrays; `name` is the solid in the error when it carries more than its positions. */
function arraysOf(solid: Manifold, name: string): ShellMeshArrays {
  const out = solid.getMesh();
  if (out.numProp !== 3) throw new Error(`bosses: ${name} has ${out.numProp} properties per vertex, expected 3`);
  return { vertProperties: Float32Array.from(out.vertProperties), triVerts: Uint32Array.from(out.triVerts) };
}

/** A solid's whole mesh, every field copied; `name` as in `arraysOf`. */
function kernelMeshOf(solid: Manifold, name: string): KernelMesh {
  const out = solid.getMesh();
  if (out.numProp !== 3) throw new Error(`bosses: ${name} has ${out.numProp} properties per vertex, expected 3`);
  return {
    numProp: 3,
    vertProperties: Float32Array.from(out.vertProperties),
    triVerts: Uint32Array.from(out.triVerts),
    mergeFromVert: Uint32Array.from(out.mergeFromVert),
    mergeToVert: Uint32Array.from(out.mergeToVert),
    runIndex: Uint32Array.from(out.runIndex),
    runOriginalID: Uint32Array.from(out.runOriginalID),
    runTransform: Float32Array.from(out.runTransform),
    faceID: Uint32Array.from(out.faceID),
  };
}

/** Every boss of `mounting` as one solid, made from its kept meshes (column and web, no bore): what the real solid
 * fuses. The caller owns it. */
export function bossSolidsOf(mf: ManifoldToplevel, mounting: SculptedMountingResult): Manifold {
  const solids: Manifold[] = [];
  try {
    for (const mesh of mounting.bossMeshes) solids.push(new mf.Manifold(new mf.Mesh(mesh)));
    return mf.Manifold.union(solids);
  } finally {
    disposeAll(...solids);
  }
}

/** What a mounting's baseplate is built from, less the kernel's module: the walls' inner ring and floor, the joint,
 * a hole and a foot under each of `bosses`. Always in the build frame, a left half's (`sculptedShell.mirror.ts`). */
function mountingBaseplateInput(input: {
  walls: { floorZ: number; lip: SculptedLipResult };
  baseplate: SculptedShellBaseplateInput;
  bosses: readonly { x: number; y: number }[];
  baseHoles: readonly PlanHoleCut[];
}) {
  const { walls, baseplate: bp } = input;
  return {
    innerRing: walls.lip.innerRing.map((p) => [p[0], p[1]] as [number, number]),
    floorZ: walls.floorZ,
    baseplateThicknessMm: bp.baseplateThicknessMm,
    screwSize: bp.screwSize,
    headStyle: bp.headStyle,
    magnet: bp.magnet,
    holes: input.bosses.map((b) => ({ x: b.x, y: b.y })),
    feet: bp.feet,
    insertBoreToleranceMm: bp.insertBoreToleranceMm,
    cutterHoles: input.baseHoles,
  };
}

/** The mounting stage: the bosses placed, each boss apart and the baseplate under them. Nothing is joined to the walls
 * here. `keys` are the half's keys' keep-outs in plan (`keyKeepOutPlans`), read on the floor the walls stand on.
 * Throws on any failure. */
export function buildSculptedMounting(input: {
  mf: ManifoldToplevel;
  sockets: SocketCriticalPoints3D[];
  plate: SculptedPlateResult;
  walls: { floorZ: number; lip: SculptedLipResult; skins: SculptedWallsResult['skins'] };
  baseplate: SculptedShellBaseplateInput;
  keys: readonly KeyKeepOutPlan[];
  /** What the bosses keep their boxes off (each part's parent box and its sleeve, each wall hole), in the build frame. */
  avoid: readonly BossKeepOut[];
  /** The Cutter's base holes' cut loops, in the build frame, cut through the baseplate's slab alone. */
  baseHoles?: readonly PlanHoleCut[];
}): SculptedMountingResult {
  const t0 = performance.now();
  const { mf, walls, baseplate: bp } = input;
  const handles: Array<Manifold | null> = [];
  try {
    // The bosses plan round each standing part's room on the base as round a part's box (`standingRoomKeepOuts`).
    const avoid = [...input.avoid, ...standingRoomKeepOuts(input.baseHoles ?? [], walls.lip.baseplateTopZ)];
    const rule = wallBossRuleOf({ sockets: input.sockets, lip: walls.lip, baseplate: bp, avoid });
    // THE KEYS: a boss on these walls asks no more floor than they stand on.
    const low = plateLowZ(input.plate);
    const depthMm = low - walls.floorZ;
    const keysClear = (place: HeadRuleBossPlace): string => {
      const need = bossNeedOf({ ...place, topOverFloorMm: place.topZ - walls.floorZ }, input.keys, low);
      return need.depthMm !== null && need.depthMm > depthMm + 1e-6
        ? `under ${need.keyIds.join(', ')}: it asks a floor ${need.depthMm.toFixed(2)} mm under the plate's lowest vertex, the walls stand at ${depthMm.toFixed(2)}`
        : '';
    };
    const plan = planWallBosses({ mf, lip: walls.lip, skins: walls.skins, plate: input.plate.mesh, avoid, params: rule.params, keysClear });
    // The plan's boss solids are taken from it and freed with this call: the plan handed on holds none.
    const solids = plan.solids.splice(0);
    handles.push(...solids);
    // Each boss apart: the plan's solid less its own hole.
    const bossParts = solids.map((solid, i) => {
      const bore = boreSolid(mf, plan.cavity, plan.bosses[i].x, plan.bosses[i].y, plan.seatZ);
      handles.push(bore);
      const bored = solid.subtract(bore);
      handles.push(bored);
      return arraysOf(bored, 'a boss');
    });
    const bossMeshes = solids.map((solid) => kernelMeshOf(solid, 'a boss'));
    const bossesMs = performance.now() - t0;
    const baseplate = buildSculptedBaseplate({ mf, ...mountingBaseplateInput({ walls, baseplate: bp, bosses: plan.bosses, baseHoles: input.baseHoles ?? [] }) });
    return {
      bosses: plan,
      bossParts,
      bossMeshes,
      baseplate,
      timings: { bossesMs, baseplateMs: baseplate.ms },
      log: [rule.line, ...plan.log, `bosses placed: ${plan.bosses.length}, each handed over apart and not fused here (the real solid's join); bosses in all ${bossesMs.toFixed(1)} ms`, ...baseplate.log],
    };
  } finally {
    disposeAll(...handles);
  }
}
