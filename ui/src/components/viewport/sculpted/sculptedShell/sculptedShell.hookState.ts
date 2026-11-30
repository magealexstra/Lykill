/**
 * sculptedShell.hookState -- what the viewport's sculpted hook (`sculptedShell.hook.ts`) holds of a half's builds: the
 * coarse shell's parts as drawn geometries, the export's solid bound for the export gate, the case drawn, and the
 * hook's state; the coarse shell made from a build (a part whose arrays did not change keeps its geometry) and the
 * geometries a coarse shell and an export solid hold between them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import { type SculptedShellOnScreen } from './sculptedShell.workerProtocol';
import { type SculptedFootprintLoop } from '@/stores/geometryStore';
import { flatShadedGeometry, type ShellMeshArrays } from './sculptedShell.geometry';
import type { ExportShellChecks, TopologyCheckResult } from '../../shell/shellChecks';
import type { SculptedBaseplateVerdict } from '../sculptedBaseplate';

/** A coarse shell's case parts as drawn (`SculptedCaseParts`), a flat-shaded geometry each. */
interface SculptedPartGeometries {
  /** The plate with its sockets' holes. */
  plate: THREE.BufferGeometry;
  /** The walls' own triangles (with a part mounted, from the Hardware stage on: its blocks in, its openings cut);
   * `null` with no walls built. */
  walls: THREE.BufferGeometry | null;
  /** One a boss; empty without the mounting stage. */
  bosses: THREE.BufferGeometry[];
}

/** The coarse shell on screen: what the steps below read of a build's result, and its parts as drawn. */
export interface SculptedCoarseState extends Pick<SculptedShellOnScreen, 'complete' | 'walls' | 'mounts' | 'partsWalls' | 'holeFrames' | 'perimeter' | 'log'> {
  stamp: string;
  /** The template it was built with (`SculptedTemplateMade.key`): the mounting and the export wait for a frame of
   * the current one. */
  templateKey: string;
  /** Built with the walls (a frame of the plate alone has none; nor one whose walls could not be built). */
  withWalls: boolean;
  parts: SculptedPartGeometries;
  /** The arrays each of `parts` was made from, as the build sent them: a later build that sends the very same arrays
   * for a part (one it did not build again) keeps that part's geometry. */
  source: Pick<SculptedShellOnScreen['parts'], 'plate' | 'walls' | 'bosses'>;
  /** The parts' plan footprint, as the worker walked it. */
  footprint: SculptedFootprintLoop[];
  /** The baseplate part, in the baseplate mode; `null` with the flange on. On an incomplete
   * (live) frame asked with Hardware it is the last complete build's, drawn until the mounting lands; never
   * bound to the export gate (only the export solid's is). */
  baseplateGeometry: THREE.BufferGeometry | null;
  /** The arrays `baseplateGeometry` was made from. */
  baseplateSource: ShellMeshArrays | null;
}

/** The export's solid drawn, and what was read of it: what the export gate binds. */
export interface SculptedBoundBuild {
  stamp: string;
  /** The very geometry drawn. */
  geometry: THREE.BufferGeometry;
  /** The solid's plan footprint, as the worker walked it. */
  footprint: SculptedFootprintLoop[];
  /** The tripwire's reading of the solid: its components and genus against the expected count. */
  tripwire: TopologyCheckResult;
  /** The baseplate's fit against this solid; `null` with the flange on. */
  baseplateVerdict: SculptedBaseplateVerdict | null;
  /** The thin wall and the cap strikes read on this solid. */
  checks: ExportShellChecks;
}

/** The case as the viewport draws it: the export's solid alone, or the coarse shell's parts. */
export type SculptedDrawnCase =
  | { finished: THREE.BufferGeometry; parts: null }
  | { finished: null; parts: SculptedPartGeometries };

export interface SculptedShellState {
  /** The current state version. */
  stamp: string | null;
  /** What the viewport draws: the export's solid while Hardware is asked and its stamp is current, else the coarse
   * shell's parts (its bosses with Hardware only); `null` with nothing to draw. */
  displayed: SculptedDrawnCase | null;
  /** The drawn export solid, for the export gate; `null` while the parts are drawn. */
  bound: SculptedBoundBuild | null;
  /** The baseplate drawn, with the stamp of the shell it was built with. */
  baseplate: { geometry: THREE.BufferGeometry; stamp: string } | null;
  /** What is drawn is a full case, the sockets' whole GLBs in it: the key models hide theirs. */
  holdsSocketBodies: boolean;
}

/** A coarse shell as the viewport holds it: a geometry made from each part's arrays. A part whose arrays are the very
 * ones `prev` (the coarse shell held) made its geometry from was not built again, and keeps that geometry: it is not
 * made, uploaded or drawn anew. */
export function coarseState(built: SculptedShellOnScreen, stamp: string, templateKey: string, prev: SculptedCoarseState | null): SculptedCoarseState {
  const { parts } = built;
  const walls = parts.walls;
  return {
    stamp, templateKey, complete: built.complete, walls: built.walls, mounts: built.mounts, partsWalls: built.partsWalls, holeFrames: built.holeFrames, perimeter: built.perimeter, log: built.log, withWalls: built.walls?.built === true,
    parts: {
      plate: prev && prev.source.plate === parts.plate ? prev.parts.plate : flatShadedGeometry(parts.plate),
      walls: walls ? (prev && prev.parts.walls && prev.source.walls === walls ? prev.parts.walls : flatShadedGeometry(walls)) : null,
      bosses: parts.bosses.map((boss, i) => (prev && prev.source.bosses[i] === boss ? prev.parts.bosses[i] : flatShadedGeometry(boss))),
    },
    source: { plate: parts.plate, walls, bosses: parts.bosses },
    footprint: built.footprint,
    baseplateGeometry: parts.baseplate
      ? (prev && prev.baseplateGeometry && prev.baseplateSource === parts.baseplate ? prev.baseplateGeometry : flatShadedGeometry(parts.baseplate))
      : null,
    baseplateSource: parts.baseplate,
  };
}

/** The geometries a coarse shell and an export solid hold between them. */
export function geometriesHeld(coarse: SculptedCoarseState | null, finished: SculptedBoundBuild | null): Set<THREE.BufferGeometry> {
  const held = new Set<THREE.BufferGeometry>();
  if (coarse) {
    held.add(coarse.parts.plate);
    if (coarse.parts.walls) held.add(coarse.parts.walls);
    coarse.parts.bosses.forEach((boss) => held.add(boss));
    if (coarse.baseplateGeometry) held.add(coarse.baseplateGeometry);
  }
  if (finished) held.add(finished.geometry);
  return held;
}
