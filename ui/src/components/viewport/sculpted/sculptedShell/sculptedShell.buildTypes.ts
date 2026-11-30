/**
 * sculptedShell.buildTypes -- the shapes of the build the viewport runs on a sculpted half (`sculptedShell.build.ts`):
 * its input (the sockets, the flange or the baseplate mode, the edits, the parts, the stored height's read, the
 * Cutter's holes) and its result, the coarse shell (the real solid, the case as parts, the walls' report, the height,
 * the parts' reports, the times).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type SculptedFlangeParams, type WallBossPlan } from '../sculptedWalls';
import { type HoleCut } from '../../holes/holes.cut';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { type SculptedRealSolid } from './sculptedShell.realSolid';
import type { SculptedWallsOutline } from '@/stores/geometryStore';
import type { CautionFigure, LineFix } from '../../validation/types';
import { type SculptedBaseplate } from '../sculptedBaseplate';
import { type SculptedPlateResult } from '../sculptedPlate';
import type { HalfHoleFrames } from '../../holes/holes.frames';
import type { MountToWallInput, MountToWallReport, WallsMesh } from '../../mountToWall/mountToWall.types';
import type { ManifoldToplevel } from 'manifold-3d';
import type { SculptedSocketTemplate } from './sculptedShell.template';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { type SculptedShellBaseplateInput } from './sculptedShell.mounting';
import type { SwitchType } from '@/types/keyboardTypes';
import { type SculptedEditInputs, type SculptedStageCache } from '../sculptedEdits';
import { type HalfHeightRead } from './sculptedShell.storedHeight';
import type { LykillWelledHalfHeight } from '@/types/lykillBoard.welledLayout';

/** The flange fields the Desk Interaction card sets; the rest of the flange keeps its defaults. */
export type SculptedShellFlange = Pick<SculptedFlangeParams, 'enabled' | 'heightMm' | 'widthMm' | 'thicknessMm' | 'holeCount'>;

/** The Cutter's holes of the half (`types/keyboardTypes.holes.ts`) and its bored parts' bores (`HoleCut`), in its own frame. */
export interface SculptedShellHoles {
  records: HoleCut[];
}

/** The case as parts, in the half's own frame (see the header). */
export interface SculptedCaseParts {
  /** The plate alone with every socket's placeholder subtracted: a closed solid, its perimeter faces in (the walls
   * stand against them). Its holes are cut on the plate alone, so each runs clear under its socket's bottom but where
   * the plate's own web stands there; the real solid's cut also stops over a wall that stands under a socket. */
  plate: ShellMeshArrays;
  /** The walls' own triangles, apart from the plate's: the two skins and the floor, the flange or the lip, and from the
   * Hardware stage on each part's opening and its sleeve. An open surface whose two rims lie on the plate's edge, top
   * and bottom; `null` with no walls built. A part's arms are in the real solid only, its body at export only. */
  walls: ShellMeshArrays | null;
  /** One closed solid a boss, index for index with `bosses.bosses`: its column and its web, less its own insert
   * hole; empty without the mounting stage. */
  bosses: ShellMeshArrays[];
  /** The baseplate's mesh (`baseplate.mesh`, the same arrays); `null` without the mounting stage. */
  baseplate: ShellMeshArrays | null;
}

export interface SculptedCoarseShell {
  /** The half; every field below is in its own frame. */
  side: 'left' | 'right';
  /** The case as one solid, made when asked for; on a shell that is not `exact` it throws when asked. */
  real: SculptedRealSolid;
  /** False on a live frame that left the mounting stage out (the walls alone, no bosses, no
   * baseplate) or left out the sleeves a part's cut asks for (its walls drawn uncut), on a build stopped before the
   * mounting (`stopAfter`) and on walls not built; only a complete shell is exported. Otherwise true with the flange on
   * and on the reference walls, which have no mounting stage. */
  complete: boolean;
  /** Every part is made for exactly this build's inputs. False where the screen's build kept the walls, or the bosses
   * and the baseplate, by what they read (within `SCREEN_KEEP_MM` of what they were built for): such a shell is drawn
   * and never exported. */
  exact: boolean;
  /** The walls stage's report: `built` false when the walls could not be built at all (the real solid is then the
   * plate alone), and the issues named: the plate's (`plate.issues`, the plan's mends), then the defects the walls were
   * built with, or why they were not built. `null` when the build stopped after the plate. With the walls not built the
   * plate's issues keep their keys, so the one `walls_failed` line that joins them carries them. `outline` is the
   * walls' bottom outer loop in plan with the floor it stands on, in the half's own frame, `null` with no walls built: the wrist rest is built from it. `issuePartIds` is `issues`
   * line for line: the part instance (its id) an issue is about, `null` for one that names no part, so a click on the
   * bar's line selects it (`wallsIssueFailure`); `issueKeyIds` likewise the keys an issue names (empty for one that
   * names none); `issueFigures` the figure an issue measures (a short web's thickness, null for one that measures none),
   * which an acceptance of its line holds it at; `issueFixes` what fixes an issue (null for one with none), which its
   * card draws as a button; `issueErrors` true for an issue that is an error, the walls drawn but no solid there, its
   * line stopping an export (`wallsReportFailures`). */
  walls: {
    built: boolean; issues: string[]; issuePartIds?: (string | null)[]; issueKeyIds?: string[][]; issueFigures?: (CautionFigure | null)[]; issueFixes?: (LineFix | null)[]; issueErrors?: boolean[];
    outline: SculptedWallsOutline | null;
  } | null;
  /** The real solid's genus: one per socket (its placeholder's hole), plus one per flange screw hole and one per
   * part's sleeve (its bore through the wall); the bosses' insert holes are blind and no boss adds a loop. */
  expectedGenus: number;
  /** The bosses and the baseplate of the baseplate mode (flange off). */
  bosses: WallBossPlan | null;
  baseplate: SculptedBaseplate | null;
  /** The case as parts, each as its stage leaves it: what the screen draws. */
  parts: SculptedCaseParts;
  /** Each Square the Top bar's skin and each step's as the plate built them, read whole (`SculptedPlateResult.skins`):
   * the reading the bar is told of, which the plate check prints. */
  barSkins: SculptedPlateResult['skins'];
  /** The plate's perimeter as built (`SculptedPlateResult.perimeter`), in the half's own frame: each point's top, bottom
   * and the socket it stands on, for the dev API's perimeter read. */
  perimeter: SculptedPlateResult['perimeter'];
  /** The half's surfaces as built, for the Cutter's dots (`holes/holes.welled.ts` `welledHoleFrames`). */
  holeFrames: HalfHoleFrames;
  /** THE HEIGHT (`sculptedShell.storedHeight.ts`): the floor's depth under the plate's lowest vertex this shell was
   * built at, the lines that say how it was decided, and the half's record to store (`null`: nothing new). `null` with
   * nothing to solve (no boss and no part) and on a shell without walls. */
  height: { depthMm: number; record: LykillWelledHalfHeight | null; lines: string[] } | null;
  /** THE KEY WELL'S REACH (`keyWellReachOf`): how far the lowest corner of the keys' keep-out stands under the plate's
   * lowest vertex, mm, and its key, read after the plate stage on every build; `null` with no key. The least height is
   * read from it (`sculptedShell.reach.ts`). */
  keyWell: { reachMm: number; keyId: string } | null;
  /** What the mount rule found for each part on the bare walls (its seat, whether its cut can be made) and the sleeve
   * it stands in from the Hardware stage on, one report per part (empty: no part, or no walls). */
  mounts: MountToWallReport[];
  /** The bare walls those seats were read on, in the half's own frame, once (`PartsOnWalls.walls`); `null` with no part. */
  partsWalls: WallsMesh | null;
  /** The build's own times: the real solid's joins are not in them (`real.log` has theirs). `mountingMs` is the
   * sleeves' and the mounting's; `bossesMs` and `baseplateMs` are 0 when the mounting stage was reused; `reused` names
   * the stages the cache served. */
  timings: {
    plateMs: number; wallsMs: number; bossesMs: number; baseplateMs: number; mountingMs: number; totalMs: number;
    reused: { plate: boolean; walls: boolean; mounting: boolean };
  };
  log: string[];
}

export interface SculptedCoarseShellInput {
  mf: ManifoldToplevel;
  /** The half's socket template (`sculptedSocketTemplate`), made for `side`. */
  socket: SculptedSocketTemplate;
  /** The half's sockets, in its own frame. */
  sockets: SocketCriticalPoints3D[];
  flange: SculptedShellFlange;
  /** The baseplate mode's inputs, used when the flange is off; `null`: the reference walls. */
  baseplate?: SculptedShellBaseplateInput | null;
  side?: 'left' | 'right';
  /** The half's switch standard: the mounting keeps out its switch (the band is the template's). */
  switchType: SwitchType;
  /** The walls' parameters and the maps. */
  edits: SculptedEditInputs;
  /** The half's stage cache (`createSculptedStageCache`). */
  cache?: SculptedStageCache | null;
  /** A live frame: the mounting stage runs only when the cache already holds it. */
  live?: boolean;
  /** A build asked while a live drag runs (a slider or a gizmo drag): the floor it starts from is kept while it stands
   * no shallower than its places ask and no more than `DRAG_FLOOR_MARGIN_MM` deeper (`sculptedShell.build.ts`). Unset,
   * the floor is the least its places ask, read to 0.1 mm: every build that is saved, opened, exported or checked. */
  dragging?: boolean;
  /** The screen's build: with a cache, the walls and the mounting are also kept by what they read (see the header).
   * Unset, every part is made for exactly these inputs: the build of the real solid. */
  screen?: boolean;
  /** The stage pills: the build stops after the plate, or after the walls (no mounting stage, even a cached one);
   * unset, it runs through the mounting stage as above. Either way the shell is incomplete. */
  stopAfter?: 'plate' | 'walls';
  /** The parts on the walls (the MCU, the TRRS), in the half's own frame: seated and checked on the bare walls after
   * the walls stage, sleeved in the walls from the Hardware stage on, read as data by the mounting, their arms built by
   * the real solid; empty or none: no part. */
  mounts?: MountToWallInput[];
  /** What the half reads of the board's stored height (`halfHeightReadOf`): its own entry decides the floor before the
   * walls when it can be read, the other half's floor is met. Unset: none stored. */
  heightRead?: HalfHeightRead | null;
  /** The Cutter's holes of the half: the plate and the walls cut by the holes stage, the baseplate by its drill. Unset or
   * none: no hole. */
  holes?: SculptedShellHoles | null;
}
