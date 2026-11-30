/**
 * sculptedShell.build.ts -- the build the viewport runs on a sculpted half: the coarse shell on every input
 * (`sculptedPlate` then `sculptedWalls`, then the mounting). Pure: no store, no React. The result is plain data but for
 * `real`, the real solid's two functions, which hold plain data too: no WASM handle outlives the call that made it,
 * a join's included.
 *
 * What a build makes is what the screen shows and what the build itself reads: the plate, the bare walls, the parts on
 * them seated and checked (`partsOnWalls`: their seats, whether each cut can be made, read off the walls with no boolean
 * on a part), from the Hardware stage on each part's opening cut, its sleeve and its arms unioned into the walls
 * (`sleevedWallsOf`, `mountToWall.sleeve.ts`: the parts stage, right after the walls and before the bosses, which stand
 * off the sleeved walls), where each boss stands and its solid, the baseplate, and the case as parts. It joins nothing
 * else into one solid.
 *
 * THE CUTTER'S HOLES and the bored parts' bores (`holes/holes.welled.ts`), from the Walls stage on: the wall holes and the
 * plate holes are cut from the walls' solid, the plate's remainder with it, in the holes stage, before the sleeves; the
 * plate part takes the plate holes before its placeholders are subtracted; the base holes go through the baseplate's
 * drill. The wall holes join what the bosses keep off, so the screw rule's taken spans carry them. A stage that reads
 * no hole of a surface keeps its key.
 *
 * THE HEIGHT, before the walls are built for good (`sculptedShell.storedHeight.ts`): the floor stands deep enough under
 * the plate that every boss and every part's room keeps clear of the keys, a standing part's room on the base among them
 * (its base hole's `room`). With the board's stored record usable the
 * plan gate and the height subtraction run on its places and seats and the walls are built once; with none, the places
 * and seats are read off walls built at the floor the half's last build stored (a pose-slider frame's last frame; the
 * depth asked where it stands deeper or none is stored), the subtraction runs on them, and the walls are built once
 * more only where that floor does not read, to 0.1 mm, as the floor those places ask (the mounting once); the result is
 * the record to store. THE DRAG'S MARGIN: a build asked while a live drag runs (`dragging`) keeps that floor while it
 * reads no shallower than its places ask and no more than `DRAG_FLOOR_MARGIN_MM` deeper; every other build (the drag's
 * release, a save, an open, an export, the plate check) holds a floor only where it reads as the least its places ask.
 * THE STORED DEPTH
 * FOLLOWS THE SETTINGS: the record holds the half's own floor (the depth asked, or deeper where its places ask it), and
 * a record whose floor reads deeper than its places ask (past the margin while a drag runs) is a deeper setting's or a
 * drag's, never a floor that only deepens: it is solved again. A half whose depth is more than `HALVES_MEET_MM` under
 * the other half's stored one builds at the other's. The build reads the record only through the half's read
 * (`halfHeightReadOf`): its own entry, and the other half's floor as the meet uses it, read against this half's stored
 * floor. A half that solves its floor under that stored floor is met on the next build: the record it stores moves the
 * read, and so the stamp, and that build reads the other half against the floor it stores.
 *
 * THE KEY WELL'S REACH, right after the plate stage on every build (`keyWell`): how far the lowest corner of the keys'
 * own keep-out tiers stands under the plate's lowest vertex (`keyWellReachOf`), the figure the least board height is
 * read from (`sculptedShell.reach.ts`, `sculptedShell.height.ts`). Corner reads alone, no kernel call.
 *
 * The real solid (`SculptedCoarseShell.real`, `sculptedShell.realSolid.ts`) is the case as one solid, the one that is
 * exported, made when first asked for and kept with what it is made from: the half's stage
 * cache's under the walls, the mounting and the sleeves it reads, the objects themselves. So a shell's real solid is
 * that shell's build's whenever it is asked, and a shell built after an edit has the edit's.
 *
 * The mounting mode: flange on, the walls carry the flange; flange off with the baseplate inputs given, the walls grow
 * the plinth and the lip, the bosses are placed and the baseplate is built (`sculptedShell.mounting.ts`); neither,
 * the reference walls (the plate check without `--walls`).
 *
 * The edit layer: the walls' sliders and the persisted thumb and notch maps come in as `edits`; with a stage cache the
 * build is incremental (`sculptedEdits/sculptedEdits.rebuild.ts`): a stage whose key and whose stage before are those
 * of its last run is not run again. The walls take no wall edits: the screws and the feet are chosen on the wall as
 * built.
 *
 * The screen's build (`screen`) also keeps a part by what it reads: the walls while what they read stands within
 * `SCREEN_KEEP_MM` of what they were built for (`sculptedShell.wallsRead.ts`), the bosses and the baseplate, one stage,
 * likewise (`sculptedShell.mountingRead.ts`), whatever plate or walls object carries it. The plate, with its sockets'
 * holes, is built on every change. So a key moved inside the board builds the plate, and the walls, the bosses and
 * the baseplate handed back are the very objects of the build before. Two rules keep that honest:
 *   - a part that is BUILT is built on parts made for exactly these inputs: walls the screen kept are built again
 *     before a mounting is built on them, and walls the height reads its places off are built for exactly their inputs;
 *   - a shell with a part kept that way is the screen's alone (`exact` false): it has no real solid (asking for it
 *     throws), so nothing kept within the tolerance is ever exported. The build without `screen`
 *     makes every part for exactly its inputs.
 *
 * A live frame: while a key moves, the build leaves the mounting stage out -- the bosses, their holes and the
 * baseplate -- and the parts' sleeves, and returns the walls alone, marked incomplete; the hook asks for the full build
 * when that frame lands and nothing newer waits for the half (`sculptedShell.hook.ts`). A live frame still takes the
 * mounting stage and the sleeves when the cache holds them for these walls (it costs nothing then). A frame that left
 * out a sleeve some part asks for is incomplete whatever its mounting, so every cut is made on the walls drawn.
 *
 * A right half is built in the build frame, its own reflected in x, by the left's construction, and reflected back
 * (`sculptedShell.mirror.ts`). So a right half whose inputs mirror the left's is the left's result reflected, walls,
 * bosses and baseplate alike.
 *
 * The case is built on its sockets' placeholders (each socket's own scanned band, `sculptedPlate.band.ts`, resolved
 * against the template's `board`), and the mounting keeps out the half's own switch. The walls and the mounting read
 * the plate whole (its placeholders in). The real solid has every placeholder subtracted back out (the slab,
 * `sculptedShell.composite.ts`), from the plate alone, the walls or the fused case, whichever the build stops at: the
 * webbing with a hole per socket.
 *
 * The case as parts (`SculptedCaseParts`): what the real solid is made of, each as its stage leaves it: the plate with
 * its sockets' holes (cut from the plate alone, in every build), the walls' own triangles, each boss, the baseplate. A
 * build that stops at the plate or at the walls gives the parts it has. Nothing is joined to make a part: laid over
 * one another they stand where the solid stands, overlapping where the solid is fused.
 *
 * The walls never throw. Walls built with a defect carry it as a named issue (`walls.issues`, the walls' own
 * `issues`), which the collisions bar and the plate check read. Walls that cannot be built at all (the
 * opening pinches, the boundary does not close, the constructor refuses the soup, the flange and the lip both on) are
 * caught at the walls stage: the half is the plate alone, `walls.built` false with the walls' own message as its
 * issue, never complete (no mounting, no export). Anything else fails: a board the plate cannot take (a
 * socket whose part has no band) throws with the builder's own message, and the caller renders keys and sockets only
 * and reports it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { solidFromArrays } from '../../manifold';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { buildSculptedPlate, type NotchMap, type SculptedPlateResult, type SquareTopOptions } from '../sculptedPlate';
import { bandFramedSockets, type SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import {
  buildSculptedWalls,
  DEFAULT_SCULPTED_FLANGE_PARAMS,
  DEFAULT_SCULPTED_WALLS_PARAMS,
  type SculptedFlangeParams,
  headRuleBossPlaces,
  type BossKeepOut,
  type SculptedWallsResult,
} from '../sculptedWalls';
import { DEFAULT_SCULPTED_LIP_PARAMS, type SculptedWallsParams } from '../sculptedWalls/sculptedWalls.types';
import {
  modesKey,
  SCREEN_KEEP_MM,
  socketPosesKey,
  usedModes,
  type SculptedStageCache,
  type StageRead,
  type StageRun,
} from '../sculptedEdits';
import { sculptedJointColumnOf } from '../sculptedBaseplate';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { subtractSocketPlaceholders } from './sculptedShell.composite';
import { buildSculptedMounting, wallBossRuleOf, type SculptedMountingResult } from './sculptedShell.mounting';
import {
  mirrorBaseplateX,
  mirrorMeshX,
  mirrorPointsX,
  mirrorSocketX,
  mirrorWallBossPlanX,
} from './sculptedShell.mirror';
import type { MountToWallReport } from '../../mountToWall/mountToWall.types';
import { baseplateInBoxLine, placedBodyOf } from '../../mountToWall/mountToWall.box';
import { partsOnWalls, type PartsOnWalls } from '../../mountToWall/mountToWall.rule';
import { setInPartsOf } from '../../mountToWall/mountToWall.setIn';
import { sleevedWallsOf, type SleevedWalls } from '../../mountToWall/mountToWall.sleeve';
import { faceplateRoomsOf, keyKeepOutPlans } from './sculptedShell.partRoom';
import {
  askedFloorOf, basisOf, ceilingCameLower, HALVES_MEET_MM, halfHeightReadOf, keyWellReachOf, outlineOf, plateLowZ, solveHeight, usableHalfOf, type HeightSolve,
} from './sculptedShell.storedHeight';
import { SCULPTED_ENGINE_VERSION } from './sculptedShell.engine';
import { wallsMovedMm, type WallsRead } from './sculptedShell.wallsRead';
import { mountingMovedMm, type MountingRead } from './sculptedShell.mountingRead';
import { reflectedRealSolid, realSolidOf, noRealSolid } from './sculptedShell.realSolid';
import { mirrorHoleCutX, planHoleCuts, standingRoomKeepOuts, type HoleCut } from '../../holes/holes.cut';
import { keyIdsOf } from '../../validation/keyNamedError';
import { clearanceReadsOff, clearanceReadsShort } from '../../validation/clearanceReading';
import {
  mirrorHoleFramesX, platePartLessHoles, welledHoleFrames, welledWallHoleKeepOuts, welledWallsLessHoles,
} from '../../holes/holes.welled';
import { type SculptedCoarseShellInput, type SculptedCoarseShell } from './sculptedShell.buildTypes';
import type { LykillWelledHalfHeight } from '@/types/lykillBoard.welledLayout';

/**
 * The socket datum on a sculpted board, mm along each key's own normal: 0, the board file's own heights. A sculpted board has no PCB, so the PCB flag's lift
 * (`resolveSwitchSocketSharedDatumZ`) never applies, nor the flat plate's Z offset: the collar top,
 * the plate top built from the socket bodies and the switch's seating flange all sit on the key node's
 * plane, where `keyModels.switchAndKeycap.tsx` draws the switch and the socket on a sculpted board.
 */
export const SCULPTED_SOCKET_DATUM_Z = 0;

/** The plate stage as the cache keeps it: the poses, parts and board it was built from, and the notch map its entries asked
 * for. */
interface PlateStage {
  basis: string;
  asked: string;
  plate: SculptedPlateResult;
}

/** The notch map these persisted entries ask of a plate on `plate`'s poses (the rule's verdicts with the entries laid
 * over), as one string. */
const askedMapKey = (plate: SculptedPlateResult, notch: NotchMap): string =>
  modesKey(usedModes(plate.notches.verdictMap, notch));

/** How high the walls' outer skin stands over `floorZ` at the front-most point of the case (the lowest Y, toward the
 * user): the highest point of the front-most column. The wrist rest's back starts at it. */
function frontWallHeightMm(outer: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>, floorZ: number): number {
  let frontY = Infinity;
  let topZ = floorZ;
  for (const column of outer) {
    const columnFrontY = Math.min(...column.map((p) => p[1]));
    if (columnFrontY < frontY) { frontY = columnFrontY; topZ = Math.max(...column.map((p) => p[2])); }
  }
  return topZ - floorZ;
}

/**
 * The plate, from the cache when its poses, its sockets' parts, its board and the notch map the entries ask for are the
 * last build's (a map entry that only restates a verdict moves nothing). It is kept under what was ASKED, not under the
 * map the build used: a rule that cannot build an entry as asked uses another mode, and the same entries ask the same
 * again.
 */
function plateStage(
  cache: SculptedStageCache | null | undefined,
  input: { mf: ManifoldToplevel; board: SocketPlaceholderBoard; sockets: SocketCriticalPoints3D[]; squareTop: SquareTopOptions | null },
  notchStored: NotchMap,
): { plate: SculptedPlateResult; reused: boolean } {
  // the poses, what each socket is (its place in the matrix and its part, which give its column and box) and the board
  // its placeholders are resolved against
  const basis = `${socketPosesKey(input.sockets)}|${input.sockets.map((s) => `${s.keyId}:${JSON.stringify([s.matrixCell ?? null, s.kind ?? null, s.part ?? null, s.socket ?? null])}`).join(';')}|${JSON.stringify(input.board)}|square ${input.squareTop ? JSON.stringify(input.squareTop) : false}`;
  const last = cache?.last<PlateStage>('plate');
  if (last && last.basis === basis && askedMapKey(last.plate, notchStored) === last.asked) {
    return { plate: last.plate, reused: true };
  }
  const plate = buildSculptedPlate({ ...input, notchMap: notchStored });
  const entry: PlateStage = { basis, asked: askedMapKey(plate, notchStored), plate };
  cache?.stage('plate', `${basis}|${entry.asked}`, [], () => entry);
  return { plate, reused: false };
}

/** Walls that could not be built: the engine's words, and the keys they name (`KeyNamedError.keyIds`; none if they name
 * none). */
interface WallsFailure {
  failure: string;
  keyIds: readonly string[];
}

/** A stage runner that caches nothing: a build without a cache runs every stage. */
const noCache: Pick<SculptedStageCache, 'stage' | 'holds'> = {
  stage: <T>(_name: string, _key: string, _deps: readonly unknown[], compute: () => T): StageRun<T> => ({ value: compute(), reused: false, exact: true, movedMm: 0 }),
  holds: () => false,
};

/** The coarse shell: plate, then walls (with the flange, or with the lip, the bosses and the
 * baseplate). With a stage cache, a stage whose inputs have not moved is not run again
 * (`sculptedEdits.rebuild.ts`). A right half is built in the build frame and reflected back
 * (`sculptedShell.mirror.ts`), its parts with it: each reflection is kept in the cache under the build frame's object it
 * reflects, so a part the build frame hands back again is handed back again here, the same object; its real solid is
 * reflected when asked for. Walls that cannot be built leave the plate alone, named (see the header); any other
 * failure throws. */
export function buildSculptedCoarseShell(input: SculptedCoarseShellInput): SculptedCoarseShell {
  const side = input.side ?? 'left';
  if (input.socket.side !== side) throw new Error(`sculpted shell: a ${input.socket.side} socket template for the ${side} half`);
  if (side === 'left') return buildInBuildFrame(input, side);
  const bp = input.baseplate;
  const built = buildInBuildFrame({
    ...input,
    sockets: input.sockets.map(mirrorSocketX),
    baseplate: bp ? {
      ...bp,
      feet: { ...bp.feet, placed: mirrorPointsX(bp.feet.placed), mountAt: bp.feet.mountAt && { x: -bp.feet.mountAt.x, y: bp.feet.mountAt.y } },
    } : bp,
    holes: input.holes && { ...input.holes, records: input.holes.records.map(mirrorHoleCutX) },
  }, side);
  const cache = input.cache ?? noCache;
  /** `source`, a build frame's, reflected: the cache's while `source` is the object it last reflected under `name`. */
  const reflected = <S, T>(name: string, source: S, reflect: (source: S) => T): T =>
    cache.stage(`${name} reflected`, 'in x', [source], () => reflect(source)).value;
  const baseplate = built.baseplate ? reflected('baseplate', built.baseplate, mirrorBaseplateX) : null;
  return {
    ...built,
    real: built.exact ? reflected('real solid', built.real, reflectedRealSolid) : built.real,
    walls: built.walls && { ...built.walls, outline: built.walls.outline && { ...built.walls.outline, points: mirrorPointsX(built.walls.outline.points) } },
    perimeter: built.perimeter.map((p) => ({ ...p, top: [-p.top[0], p.top[1], p.top[2]], bot: [-p.bot[0], p.bot[1], p.bot[2]] })),
    holeFrames: mirrorHoleFramesX(built.holeFrames),
    bosses: built.bosses ? reflected('bosses', built.bosses, mirrorWallBossPlanX) : null,
    baseplate,
    parts: {
      plate: reflected('plate part', built.parts.plate, mirrorMeshX),
      walls: built.parts.walls ? reflected('walls part', built.parts.walls, mirrorMeshX) : null,
      bosses: reflected('boss parts', built.parts.bosses, (parts) => parts.map(mirrorMeshX)),
      baseplate: baseplate ? baseplate.mesh : null,
    },
  };
}

/** While a live drag runs, a floor is kept while it stands up to this much deeper than its places ask, mm (read to
 * 0.1 mm): well inside the build tolerance, a cavity and a case a fraction taller, nothing a print can show. */
const DRAG_FLOOR_MARGIN_MM = 0.2;

/** Whether the floor `floorMm` holds for places that ask `askedMm`, read to 0.1 mm: it reads as `askedMm`; while a
 * drag runs, it reads no shallower and no more than `DRAG_FLOOR_MARGIN_MM` deeper. */
const floorHolds = (floorMm: number, askedMm: number, dragging: boolean): boolean => (dragging
  ? !clearanceReadsShort(floorMm, askedMm) && !floorTooDeep(floorMm, askedMm, true)
  : !clearanceReadsOff(floorMm, askedMm));

/** Whether the floor `floorMm` reads deeper than places that ask `askedMm` allow: deeper at all, read to 0.1 mm;
 * while a drag runs, by more than `DRAG_FLOOR_MARGIN_MM`. */
const floorTooDeep = (floorMm: number, askedMm: number, dragging: boolean): boolean =>
  clearanceReadsShort(askedMm + (dragging ? DRAG_FLOOR_MARGIN_MM : 0), floorMm);

/** The half's floor: how deep it stands under the plate's lowest vertex, how that was decided, the record to store
 * (`null`: nothing new) and the walls run at that depth. */
interface HeightDecided {
  depthMm: number;
  record: LykillWelledHalfHeight | null;
  lines: string[];
}

/** The coarse shell in the build frame: the left's construction on `input` as given. */
function buildInBuildFrame(input: SculptedCoarseShellInput, side: 'left' | 'right'): SculptedCoarseShell {
  const t0 = performance.now();
  const { mf, cache } = input;
  // Each socket in its band's own frame (an off-centre body, the WH148's, is read at its band's centre).
  const sockets = bandFramedSockets(input.sockets, input.socket.board);
  // Plate, walls and mounting see each socket's placeholder, and the mounting keeps out the half's own switch; the
  // placeholders are subtracted from the plate part here, and from the whole case in the real solid.
  const { switchType } = input;
  const ed = input.edits;
  // Square the Top: the bar is the wall thickness deep; its easing, pitch and pocket slope the card's
  const squareTop: SquareTopOptions | null = ed.squareTop ? {
    depthMm: ed.thicknessMm,
    ease: ed.squareEase,
    pitchDeg: ed.squareBarPitchDeg,
    pocketSlopeDeg: ed.squarePocketSlopeDeg,
    fine: ed.squareFine,
  } : null;
  const { plate, reused: plateReused } = plateStage(cache, { mf, board: input.socket.board, sockets, squareTop }, ed.notchMap);
  const plateMs = performance.now() - t0;
  // The plate's lowest vertex: the floor's depth is read under it, and the parts' region is sliced under it.
  const low = plateLowZ(plate);
  // THE KEY WELL'S REACH: the keys' own keep-out tiers under the plate's lowest vertex, which the least height reads.
  const keyWell = keyWellReachOf(keyKeepOutPlans(sockets.filter((s) => !s.ownBand), input.socket.board), low);
  // The Cutter's holes by surface; each stage that reads one names it in its key.
  const holeRecords = input.holes?.records ?? [];
  const plateHoles = holeRecords.filter((h) => h.surface === 'plate');
  const wallHoles = holeRecords.filter((h) => h.surface === 'wall');
  const baseHoles = holeRecords.filter((h) => h.surface === 'base');
  const holesKeyOf = (holes: readonly HoleCut[]): string => (holes.length ? JSON.stringify(holes) : 'none');
  // The plate as a part: the plate alone less the plate holes, every placeholder subtracted, from the cache while the
  // plate and its holes are the last one's.
  const platePart = (): ShellMeshArrays =>
    (cache ?? noCache).stage('plate part', `holes ${holesKeyOf(plateHoles)}`, [plate.mesh], () => subtractSocketPlaceholders(mf, platePartLessHoles(mf, plate.mesh, plateHoles), sockets, input.socket.board)).value;
  // The plate alone: the stage pills' first stage, or walls that could not be built. Never complete: no walls, no
  // genus, never exported. Its real solid is the plate, and with the holes the plate part: both made.
  const plateAlone = (walls: SculptedCoarseShell['walls'], wallsMs: number, log: string[]): SculptedCoarseShell => {
    const part = platePart();
    return {
      side, real: { solid: () => plate.mesh, holed: () => part, printed: () => ({ mesh: part, genusAdded: 0 }), genusAdded: () => 0, cuts: () => [], log: [] }, complete: false, exact: true, walls, expectedGenus: sockets.length,
      bosses: null, baseplate: null, parts: { plate: part, walls: null, bosses: [], baseplate: null },
      barSkins: plate.skins, perimeter: plate.perimeter, holeFrames: welledHoleFrames(plate, null, ed.thicknessMm), height: null, keyWell, mounts: [], partsWalls: null,
      timings: {
        plateMs, wallsMs, bossesMs: 0, baseplateMs: 0, mountingMs: 0, totalMs: performance.now() - t0,
        reused: { plate: plateReused, walls: false, mounting: false },
      },
      log,
    };
  };
  if (input.stopAfter === 'plate') return plateAlone(null, 0, [...plate.log]);
  const flange: SculptedFlangeParams = { ...DEFAULT_SCULPTED_FLANGE_PARAMS, ...input.flange };
  const baseplateMode = !flange.enabled && !!input.baseplate;
  // The parameters the edit layer sets. The floor's depth under the plate's lowest vertex is the height's own (below).
  const wallBase = {
    thicknessMm: ed.thicknessMm,
    shoulderRadiusMm: ed.shoulderRadiusMm,
    glideDeg: ed.glideDeg,
    departureDisparity: ed.departureDisparity,
    relaxPasses: ed.relaxPasses,
    footerSmoothingMm: ed.footerSmoothingMm,
    flange,
    ...(baseplateMode ? { lip: { enabled: true, baseplateThicknessMm: input.baseplate!.baseplateThicknessMm, jointColumn: sculptedJointColumnOf(input.baseplate!) } } : {}),
  };
  // The sockets carry the board height; the floor stays where it is at height 0: the Cavity Depth under the plate's
  // lowest vertex plus the board height is the depth asked.
  // THE SLIDER OVER ITS DEFAULT STANDS OVER THE PARTS' AND THE BOSSES' NEED, as the flat half's Cavity Depth stands
  // over its minimum: the height is decided for the slider at its default (`baseAskedMm`), and the slider's depth over
  // the default (`overMm`) is added to the floor decided. At or under the default, or with nothing to solve, the floor
  // is the one asked; over it with a need above the floor asked, the slider moves the floor from the need up.
  const { askedDepthMm, overMm, baseAskedMm } = askedFloorOf(ed);
  const tw = performance.now();
  const mountsKey = (input.mounts ?? []).map((m) => m.key).join('||') || 'no part';
  const screen = input.screen === true;
  /** Why a stage the screen holds was built and not kept, for the log. */
  const builtWhy: { walls: string | null; mounting: string | null } = { walls: null, mounting: null };
  // Square the Top's bar is a box of the plate the walls stand on, read after the sockets.
  const wallSockets = plate.blanks.length ? [...sockets, ...plate.blanks] : sockets;
  /** THE WALLS STAGE READS NO PART: its key, and what it reads, are the plate's, the sockets' and the sliders' alone,
   * the floor at `depthMm`; with `keep`, kept by what it reads too. Walls that cannot be built throw with the place and
   * the number: their message is handed back, the stage names it and the half is the plate. */
  const wallsAt = (depthMm: number, keep: boolean): StageRun<SculptedWallsResult> | WallsFailure => {
    const params: SculptedWallsParams = { ...DEFAULT_SCULPTED_WALLS_PARAMS, lip: DEFAULT_SCULPTED_LIP_PARAMS, ...wallBase, floorRaiseMm: depthMm };
    const reads: WallsRead = { plate, sockets: wallSockets, params };
    try {
      return (cache ?? noCache).stage('walls', [JSON.stringify(params), side].join('#'), [plate], () => buildSculptedWalls({
        mf, plate, sockets: wallSockets, params,
      }), { reads, movedMm: keep ? (builtFor) => wallsMovedMm(builtFor, reads, (why) => { builtWhy.walls = why; }) : undefined });
    } catch (err) {
      return { failure: err instanceof Error ? err.message : String(err), keyIds: keyIdsOf(err) };
    }
  };
  const wallsNotBuilt = ({ failure: issue, keyIds }: WallsFailure): SculptedCoarseShell =>
    plateAlone({
      built: false, issues: [...plate.issues, issue], issuePartIds: [...plate.issues.map(() => null), null], issueKeyIds: [...plate.issueKeyIds, [...keyIds]],
      issueFigures: [...plate.issueFigures, null], issueFixes: [...plate.issueFixes, null], outline: null,
    }, performance.now() - tw, [...plate.log, `walls: not built: ${issue}`]);
  const partInputs = input.mounts ?? [];
  /** THE PARTS ON THE BARE WALLS (`partsOnWalls`, `mountToWall.rule.ts`): each seat resolved and each part's cut checked
   * with the walls' slices and rays, no boolean on a part; kept while the walls are the same object, in the cache and
   * within this build. */
  const partsSeen = new Map<SculptedWallsResult, PartsOnWalls>();
  const partsRunOn = (on: SculptedWallsResult): PartsOnWalls | null => {
    if (partInputs.length === 0) return null;
    const seen = partsSeen.get(on);
    if (seen) return seen;
    const run = (cache ?? noCache).stage('parts', [side, mountsKey].join('#'), [on], () => {
      const walls = solidFromArrays(mf, on.mesh);
      try {
        return partsOnWalls(walls, partInputs, { datumZ: on.lip ? on.lip.baseplateTopZ : on.floorZ, mirrored: side === 'right' }, low, wallSockets);
      } finally {
        walls.delete();
      }
    }).value;
    partsSeen.set(on, run);
    return run;
  };
  const partsOn = (on: SculptedWallsResult): MountToWallReport[] => partsRunOn(on)?.reports ?? [];
  /** The wall holes' boxes on `on`, as the bosses keep off them: the screw rule's taken spans carry them. */
  const wallHoleBoxesOn = (on: SculptedWallsResult): BossKeepOut[] => welledWallHoleKeepOuts(on.skins, on.floorZ, wallHoles);
  /** Each seated part's parent box at the seat the parts stage resolved, as the bosses keep their boxes off it. */
  const partBoxesOn = (reports: readonly MountToWallReport[]): BossKeepOut[] => reports.flatMap((report, i) => {
    const part = partInputs[i];
    if (!part?.keepOut || !report.seat) return [];
    return [{ name: `${part.partName}'s box`, partId: part.id, ...placedBodyOf(part.keepOut, part.box, report.seat, report.datumZ, side === 'right') }];
  });

  // ---- THE HEIGHT (`sculptedShell.storedHeight.ts`): the floor's depth, decided before the walls are built for good
  // The parts set in the faceplate ask the room under them (`faceplateRoomsOf`); a standing part on the base its room
  // (its bore's, laid on the baseplate's top at 0).
  const faceplate = faceplateRoomsOf(sockets);
  const standing = baseplateMode
    ? standingRoomKeepOuts(planHoleCuts(baseHoles), 0).map((r) => ({ name: r.name, polygon: r.polygon, overMm: r.zMax }))
    : [];
  const solves = baseplateMode || partInputs.length > 0 || faceplate.length > 0;
  const outline = outlineOf(plate, low);
  const bp = input.baseplate;
  const basis = basisOf([wallBase, side, switchType, mountsKey, bp ?? null]);
  const keys = keyKeepOutPlans(sockets, input.socket.board);
  const datumOverFloorMm = baseplateMode ? input.baseplate!.baseplateThicknessMm : 0;
  /** The subtraction on walls built at their depth: the bosses where the rule starts them, the seats as reported. */
  const solveOn = (on: SculptedWallsResult): HeightSolve => {
    const reports = partsOn(on);
    const bosses = baseplateMode && on.lip
      ? headRuleBossPlaces(on.lip, wallBossRuleOf({ sockets, lip: on.lip, baseplate: bp!, avoid: [...partBoxesOn(reports), ...wallHoleBoxesOn(on)] }).params)
      : [];
    const parts = reports.flatMap((r, i) => (r.seat ? [{ mount: partInputs[i], seat: r.seat }] : []));
    return solveHeight({ bosses, floorZ: on.floorZ, parts, datumOverFloorMm, mirrored: side === 'right', keys, faceplate, standing, plate, low });
  };
  const heightRead = input.heightRead ?? halfHeightReadOf(null, side, ed);
  const { other } = heightRead;
  const dragging = input.dragging === true;
  /** The other half's depth where it stands over `own` by more than the meeting distance. A floor solved under this
   * half's stored one, against an other read only as `'within'`, is met on the next build, which reads it against the
   * record this build stores (see the header). */
  const met = (own: number, lines: string[]): number => {
    if (typeof other !== 'number' || other - own <= HALVES_MEET_MM) return own;
    lines.push(`height: the other half's stored floor ${other.toFixed(2)} mm, over this half's ${own.toFixed(2)} by more than ${HALVES_MEET_MM} mm: built at it`);
    return other;
  };
  /** The subtraction on a stored record's places, against the keys now. */
  const solveStored = (stored: LykillWelledHalfHeight): HeightSolve => solveHeight({
    bosses: stored.bosses, floorZ: null, datumOverFloorMm, mirrored: side === 'right', keys, faceplate, standing, plate, low,
    parts: stored.parts.flatMap((p) => { const mount = partInputs.find((m) => m.id === p.id); return mount ? [{ mount, seat: p.seat }] : []; }),
  });
  // THE STORED DEPTH FOLLOWS THE SETTINGS: a record whose floor stands under the floor asked is read; one whose floor
  // stands over it is read only where that floor holds as its places' own need (`floorTooDeep`: read to 0.1 mm, with
  // the drag's margin while a drag runs), never where it was a deeper setting's or a drag's margin, which is solved
  // again from that floor as if nothing were stored. So a drag's release solves the least floor again.
  const read = solves ? usableHalfOf(heightRead.own, basis, outline) : null;
  const storedSolve = read && 'half' in read ? solveStored(read.half) : null;
  const storedAskMm = storedSolve ? Math.max(baseAskedMm, storedSolve.depthMm) : 0;
  const deeperSetting = read && 'half' in read && storedSolve && baseAskedMm < read.half.floorDepthMm - 1e-6 && floorTooDeep(read.half.floorDepthMm, storedAskMm, dragging)
    ? `the stored floor ${read.half.floorDepthMm.toFixed(2)} mm stands deeper than the ${storedAskMm.toFixed(2)} its places ask${dragging ? ` by more than the drag's ${DRAG_FLOOR_MARGIN_MM} mm` : ''}, read to 0.1 mm`
    : null;
  const usable = deeperSetting ? { why: deeperSetting } : read;
  let height: HeightDecided | null = null;
  let wallsRun: StageRun<SculptedWallsResult> | WallsFailure;
  if (!solves) {
    wallsRun = wallsAt(askedDepthMm, screen);
  } else if (usable && 'half' in usable && storedSolve) {
    // A usable record: the gate and the subtraction on the stored places, before the walls; the walls once.
    const stored = usable.half;
    const now = storedSolve;
    const lowered = ceilingCameLower(stored, now);
    const lines = [`height: the stored record (engine ${SCULPTED_ENGINE_VERSION}) holds: (1) the floor asked ${baseAskedMm.toFixed(2)} mm, ${baseAskedMm >= stored.floorDepthMm - 1e-6 ? 'at or over' : 'under'} the stored ${stored.floorDepthMm.toFixed(2)}, its places asking ${now.depthMm.toFixed(2)}; (2) ${lowered ?? 'no ceiling came lower'}; (3) the outline within ${SCREEN_KEEP_MM} mm`];
    // The room under a part set in the faceplate and a standing part's room are read on the keys now, never stored.
    lines.push(...(lowered ? now.lines : now.readNow.lines));
    const own = Math.max(baseAskedMm, stored.floorDepthMm, lowered ? now.depthMm : now.readNow.depthMm);
    const depthMm = met(own, lines) + overMm;
    lines.push(`height: the walls built once, the floor ${depthMm.toFixed(2)} mm under the plate's lowest vertex${overMm > 0 ? ` (the slider's ${overMm.toFixed(2)} mm over its default on the floor decided)` : ''}`);
    height = { depthMm, lines, record: lowered ? { ...stored, floorDepthMm: own, bosses: now.bosses, parts: now.parts } : null };
    wallsRun = wallsAt(depthMm, screen);
    // The stored places are judged on the walls as built: the seats and bosses these walls place against the floor
    // decided, as the unsaved path judges them. A record that does not hold (a stored seat off, an engine change
    // that moved the walls without a new engine number) is named in the bar and replaced for the next build.
    if (!('failure' in wallsRun)) {
      const final = solveOn(wallsRun.value);
      if (clearanceReadsShort(depthMm, final.depthMm)) {
        lines.push(`height: SHORT: on the walls at ${depthMm.toFixed(2)} the places ask ${final.depthMm.toFixed(2)}; stored for the next build`, ...final.lines);
        height = { depthMm, lines, record: { basis, outline, floorDepthMm: Math.max(own, final.depthMm - overMm), bosses: final.bosses, parts: final.parts } };
      }
    }
  } else {
    // None usable: THE FLOOR STARTS FROM THE LAST BUILD'S. The half's floor is the least at which its places ask no
    // more floor. The walls are built at the floor the half's last build stored (a pose-slider frame's last frame), or
    // at the floor asked where none is stored or it stands under that, and the places are read off them. Where that floor
    // holds for its places (`floorHolds`: it reads as the floor they ask, to 0.1 mm; while a drag runs, no shallower and
    // at most `DRAG_FLOOR_MARGIN_MM` deeper), they are the walls; otherwise they are built once more, at the floor the
    // places read off them ask. What the final walls place is stored, with the half's own floor (the other half's met is
    // not this half's answer).
    const lastMm = 'half' in heightRead.own ? heightRead.own.half.floorDepthMm : null;
    const fromMm = lastMm !== null && lastMm > baseAskedMm ? lastMm : baseAskedMm;
    const lines = [`height: no stored record to read (${usable && 'why' in usable ? usable.why : 'nothing stored'}): the places read off walls at ${fromMm === baseAskedMm ? 'the floor asked' : 'the last build\'s floor'}, ${fromMm.toFixed(2)} mm`];
    const fromLines: string[] = [];
    const fromDepthMm = met(fromMm, fromLines) + overMm;
    const first = wallsAt(fromDepthMm, false);
    if ('failure' in first) return wallsNotBuilt(first);
    const probe = solveOn(first.value);
    lines.push(...probe.lines);
    const askedMm = Math.max(baseAskedMm, probe.depthMm);
    const holds = floorHolds(fromMm, askedMm, dragging);
    const own = holds ? fromMm : askedMm;
    if (holds) lines.push(...fromLines);
    const depthMm = holds ? fromDepthMm : met(own, lines) + overMm;
    wallsRun = Math.abs(depthMm - fromDepthMm) > 1e-6 ? wallsAt(depthMm, false) : first;
    if (!('failure' in wallsRun)) {
      const final = wallsRun === first ? probe : solveOn(wallsRun.value);
      lines.push(wallsRun === first
        ? `height: the walls built once, the floor ${depthMm.toFixed(2)} mm under the plate's lowest vertex${dragging && clearanceReadsOff(fromMm, askedMm) ? ` (a drag runs: kept within ${DRAG_FLOOR_MARGIN_MM} mm over the ${askedMm.toFixed(2)} its places ask)` : ''}`
        : `height: the part's room and the bosses ask ${Math.abs(own - fromMm).toFixed(2)} mm ${own >= fromMm ? 'more' : 'less'} floor than ${fromMm.toFixed(2)}${overMm > 0 ? `, the slider's ${overMm.toFixed(2)} mm over its default on top` : ''}: the walls built once more, the floor ${depthMm.toFixed(2)} mm under the plate's lowest vertex`);
      if (clearanceReadsShort(depthMm, final.depthMm)) lines.push(`height: SHORT: on the walls at ${depthMm.toFixed(2)} the places ask ${final.depthMm.toFixed(2)}; stored for the next build`, ...final.lines);
      height = { depthMm, lines, record: { basis, outline, floorDepthMm: Math.max(own, final.depthMm - overMm), bosses: final.bosses, parts: final.parts } };
    }
  }
  if ('failure' in wallsRun) return wallsNotBuilt(wallsRun);
  const depthMm = height?.depthMm ?? askedDepthMm;

  /** The mounting stage on `run`'s walls: its key, whether there is one, and what it reads. Its measure is taken once
   * a build. */
  const mountingOn = (run: StageRun<SculptedWallsResult>): { key: string; has: boolean; read: StageRead<SculptedMountingResult | null, MountingRead> | undefined } => {
    const on = run.value;
    const key = baseplateMode ? [JSON.stringify(input.baseplate), side, switchType, mountsKey, JSON.stringify(partsOn(on).map((m) => m.seat)), `wall holes ${holesKeyOf(wallHoles)}`, `base holes ${holesKeyOf(baseHoles)}`].join('#') : 'none';
    if (!baseplateMode || !on.lip) return { key, has: false, read: undefined };
    const reads: MountingRead = { key, plate, sockets, board: input.socket.board, walls: on };
    let moved: number | null = null;
    return {
      key,
      has: true,
      read: {
        reads,
        movedMm: screen
          ? (builtFor, kept) => (moved ??= mountingMovedMm(builtFor, reads, kept, run.movedMm, (why) => { builtWhy.mounting = why; }))
          : undefined,
      },
    };
  };
  let mount = mountingOn(wallsRun);
  // A part that is built is built on parts made for exactly these inputs: walls the screen kept by what they read are
  // built again before a mounting is built on them. A live frame and a build stopped at the walls build no mounting.
  if (!wallsRun.exact && mount.has && input.stopAfter !== 'walls' && !input.live && !cache?.holds('mounting', mount.key, [wallsRun.value, plate], mount.read)) {
    const again = wallsAt(depthMm, false);
    if ('failure' in again) return wallsNotBuilt(again);
    builtWhy.walls = 'the bosses are built on them';
    wallsRun = again;
    mount = mountingOn(again);
  }
  const { value: walls, reused: wallsReused } = wallsRun;
  const reports = partsOn(walls);
  const wallsMs = performance.now() - tw;
  // THE HOLES, from the Walls stage on: the wall holes and the plate holes cut from the walls' solid, the plate's
  // remainder with it, before the sleeves are cut and joined and the bosses are placed (`holes/holes.welled.ts`). Kept
  // while the walls and the plate are the same objects and the holes the same; with none, the walls themselves.
  const holedRun = wallHoles.length || plateHoles.length
    ? (cache ?? noCache).stage('holes', `${side}#${holesKeyOf(wallHoles)}#${holesKeyOf(plateHoles)}`, [walls, plate], () => welledWallsLessHoles({
        mf, walls, plateMesh: plate.mesh, holes: [...wallHoles, ...plateHoles],
      })).value
    : null;
  const holed: { mesh: ShellMeshArrays; ownMesh: ShellMeshArrays } = holedRun ?? walls;
  const tm = performance.now();
  // THE SLEEVES, from the Hardware stage on: each part the live check said can be cut has its opening cut in the walls
  // and its sleeve and its arms unioned in, before the bosses, which stand off the sleeved walls. Kept while the walls are the same
  // object and the seats the same; a live frame takes them only when the cache holds them.
  const sleevesKey = [side, mountsKey, JSON.stringify(reports.map((r) => [r.seat, r.canCut]))].join('#');
  // A live frame that leaves out sleeves a part asks for: its walls are drawn uncut, so the frame is not complete.
  const sleevesLeftOut = input.stopAfter !== 'walls' && reports.some((r) => r.canCut)
    && !!input.live && !cache?.holds('sleeves', sleevesKey, [holed]);
  const sleevesOff = input.stopAfter === 'walls' || reports.every((r) => !r.canCut) || sleevesLeftOut;
  const sleeved: SleevedWalls | null = sleevesOff
    ? null
    : (cache ?? noCache).stage('sleeves', sleevesKey, [holed], () => sleevedWallsOf(mf, holed, partInputs, reports, side === 'right', keys)).value;
  const mountReports = sleeved?.reports ?? reports;
  const wallsMesh = sleeved?.mesh ?? holed.mesh;
  // THE PARTS AS DATA to the mounting: what the bosses keep their boxes off, each seated part's parent box at the seat
  // the parts stage resolved and each sleeve's outer outline (a span no screw takes); a mount's arms are not kept off, a
  // boss may merge with one.
  const partBodies = [...partBoxesOn(reports), ...(sleeved?.bodies ?? []), ...wallHoleBoxesOn(walls)];
  // The baseplate in a part's box: a collision line (the baseplate is never cut).
  const baseplateInBoxes = reports.flatMap((report, i) => {
    const part = partInputs[i];
    if (!part?.keepOut || !report.seat) return [];
    const line = baseplateInBoxLine(`${part.partName}'s box`, placedBodyOf(part.keepOut, part.box, report.seat, report.datumZ, side === 'right'), report.datumZ);
    return line ? [{ message: line, partId: part.id }] : [];
  });
  const hasMounting = mount.has;
  // The mounting reads the walls and, past them, the plate and its sockets (the plate's gap, the feet): it is kept
  // exactly on the same two.
  const leaveOut = hasMounting && (input.stopAfter === 'walls' || (!!input.live && !cache?.holds('mounting', mount.key, [walls, plate], mount.read)));
  const mountingRun = leaveOut
    ? null
    : (cache ?? noCache).stage<SculptedMountingResult | null, MountingRead>('mounting', mount.key, [walls, plate], () => (hasMounting
      ? buildSculptedMounting({
          mf, sockets, plate,
          walls: { floorZ: walls.floorZ, lip: walls.lip!, skins: walls.skins },
          baseplate: input.baseplate!,
          keys,
          avoid: partBodies,
          baseHoles: planHoleCuts(baseHoles),
        })
      : null), mount.read);
  const mounting = mountingRun?.value ?? null;
  const mountingReused = mountingRun?.reused ?? false;
  const mountingMs = performance.now() - tm;
  // The real solid of these walls, this mounting and these sleeves: the cache's while the three are the last ones' (the
  // objects themselves), so a build on the same three is handed the same one, with whatever of it is made. The parts
  // in their sleeves are set in. A shell with a part the screen kept by what it reads has none at all.
  const exact = wallsRun.exact && (mountingRun?.exact ?? true);
  const setIn = sleeved ? setInPartsOf(partInputs, sleeved.reports) : [];
  const real = exact
    ? (cache ?? noCache).stage('real solid', setIn.length ? 'the walls with the parts set in' : 'the walls bare', [holed, mounting, sleeved], () => realSolidOf({
        mf, walls: wallsMesh, bare: sleeved?.bareMesh ?? wallsMesh, arms: sleeved?.arms ?? null, mounting, parts: setIn, mirrored: side === 'right', sockets, board: input.socket.board,
        cuts: [...(holedRun?.cuts ?? []), ...(sleeved?.cuts ?? [])],
      })).value
    : noRealSolid();
  const movedLine = (run: StageRun<unknown>): string => `what they read moved ${run.movedMm.toFixed(2)} mm from what they were built for`;
  const keptLines = [
    ...(wallsReused && !wallsRun.exact ? [`walls kept: ${movedLine(wallsRun)}`] : []),
    ...(!wallsReused && builtWhy.walls ? [`walls built: ${builtWhy.walls}`] : []),
    ...(mountingRun?.reused && !mountingRun.exact ? [`bosses and baseplate kept: ${movedLine(mountingRun)}`] : []),
    ...(mountingRun && !mountingRun.reused && builtWhy.mounting ? [`bosses and baseplate built: ${builtWhy.mounting}`] : []),
  ];
  // A floor short of its places' ask: a line in the bar.
  const heightIssues = (height?.lines ?? []).filter((l) => l.startsWith('height: SHORT')).map((l) => l.slice('height: '.length));
  return {
    side,
    real,
    complete: !leaveOut && !sleevesLeftOut,
    exact,
    walls: {
      built: true,
      issues: [...plate.issues, ...walls.issues, ...baseplateInBoxes.map((line) => line.message), ...heightIssues],
      issuePartIds: [...[...plate.issues, ...walls.issues].map(() => null), ...baseplateInBoxes.map((line) => line.partId), ...heightIssues.map(() => null)],
      issueKeyIds: [...plate.issueKeyIds, ...walls.issueKeyIds, ...baseplateInBoxes.map(() => []), ...heightIssues.map(() => [])],
      issueErrors: [...plate.issues.map(() => false), ...walls.issueErrors, ...baseplateInBoxes.map(() => false), ...heightIssues.map(() => false)],
      issueFigures: [...plate.issueFigures, ...walls.issues.map(() => null), ...baseplateInBoxes.map(() => null), ...heightIssues.map(() => null)],
      issueFixes: [...plate.issueFixes, ...walls.issues.map(() => null), ...baseplateInBoxes.map(() => null), ...heightIssues.map(() => null)],
      outline: { floorZ: walls.floorZ, frontHeightMm: frontWallHeightMm(walls.skins.outer, walls.floorZ), points: walls.outline.map(([x, y]) => ({ x, y })) },
    },
    expectedGenus: walls.expectedGenus + sockets.length + (sleeved?.count ?? 0) + (holedRun?.genusAdded ?? 0),
    bosses: mounting?.bosses ?? null,
    baseplate: mounting?.baseplate ?? null,
    parts: {
      plate: platePart(),
      walls: sleeved?.ownMesh ?? holed.ownMesh,
      bosses: mounting?.bossParts ?? [],
      baseplate: mounting?.baseplate.mesh ?? null,
    },
    barSkins: plate.skins,
    perimeter: plate.perimeter,
    holeFrames: welledHoleFrames(plate, { outline: walls.outline, floorZ: walls.floorZ, skins: walls.skins, lip: walls.lip ?? null, keepOuts: partBodies }, ed.thicknessMm),
    height,
    keyWell,
    mounts: mountReports,
    partsWalls: partsRunOn(walls)?.walls ?? null,
    timings: {
      plateMs, wallsMs,
      bossesMs: mountingReused ? 0 : mounting?.timings.bossesMs ?? 0,
      baseplateMs: mountingReused ? 0 : mounting?.timings.baseplateMs ?? 0,
      mountingMs,
      totalMs: performance.now() - t0,
      reused: { plate: plateReused, walls: wallsReused, mounting: mountingReused },
    },
    log: [...plate.log, ...walls.log, ...reports.flatMap((r) => r.log), ...(height?.lines ?? []), ...(holedRun?.log ?? []), ...(sleeved?.log ?? []), ...(mounting?.log ?? []), ...keptLines],
  };
}
