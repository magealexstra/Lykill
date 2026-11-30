/**
 * useEnclosureGeometries.sideBuilder.build.ts -- `buildSideEnclosure`: one flat half's side, built ONCE on its
 * pre-build read (`readHalf`, `useEnclosureGeometries.sideBuilder.read.ts`): the walls step on the read's rings
 * (`buildSideWalls`), then, at the Hardware pill, the hardware step on those walls with the read's holes
 * (`buildSideHardware`). Nothing is built twice and nothing built is read back to build again. Each step is callable
 * on its own, so the hook keeps each under its own stage key; the side is assembled from them (`sideEnclosureOf`),
 * owning its own copy of the walls, so a walls step kept under its key is never handed to two sides.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { splitInLockstep } from '../../../flat/flatEdits/flatEdits.wallBottom';
import { fastenerSlideLoci } from '../../../flat/flatEdits/flatEdits.fastenerPlacement';
import type { BossLine, SideEnclosureResult } from './useEnclosureGeometries.sideBuilder.types';
import type { HalfRead } from './useEnclosureGeometries.sideBuilder.read';
import { buildHalfWallsStep } from './useEnclosureGeometries.sideBuilder.walls';
import { buildHalfHardware } from './useEnclosureGeometries.sideBuilder.hardware';

/** The walls step's skirt, profiles and parts' reports. */
type SideWalls = ReturnType<typeof buildHalfWallsStep>;
/** The hardware step's walls, bosses, columns and holes. */
type SideHardware = ReturnType<typeof buildHalfHardware>;

/** Lines that name no one part, as boss lines. */
const plainLines = (messages: readonly string[]): BossLine[] => messages.map((message) => ({ message }));

/** The side of a half that builds nothing: no outline, or a build that failed. */
export function emptySideEnclosure(): SideEnclosureResult {
  return {
    sidewallGeometry: new THREE.BufferGeometry(),
    screwBossesGeometry: new THREE.BufferGeometry(),
    bolsterGeometry: new THREE.BufferGeometry(),
    bottomOuterContour: [],
    fasteners: [],
    faceplateFasteners: [],
    fastenerLayout: null,
    plateOuter: null,
    wallSteps: [],
    bossFailures: [],
  };
}

/** THE WALLS STEP on the read's rings; `null` with no outline. The caller owns the geometry. */
export function buildSideWalls(read: HalfRead): SideWalls | null {
  return read.rings ? buildHalfWallsStep(read.input, read.rings, read.seats, read.seatWalls) : null;
}

/** THE HARDWARE STEP on a copy of `walls` with the read's holes; `null` below the Hardware pill or with no outline. */
export function buildSideHardware(read: HalfRead, walls: SideWalls | null): SideHardware | null {
  return read.plan && walls ? buildHalfHardware(read.input, read.plan, walls.geometry.clone(), { seats: read.seats, reports: walls.mounts }) : null;
}

/** One flat half's side on its read: the walls step, then the hardware step where the read placed holes. */
export function buildSideEnclosure(read: HalfRead): SideEnclosureResult {
  const walls = buildSideWalls(read);
  return sideEnclosureOf(read, walls, buildSideHardware(read, walls));
}

/** The side assembled from its read and its two steps (`buildSideWalls`, `buildSideHardware` on the same read). */
export function sideEnclosureOf(read: HalfRead, walls: SideWalls | null, hardware: SideHardware | null): SideEnclosureResult {
  const { rings: halfRings, plan } = read;
  if (!halfRings || !walls) return emptySideEnclosure();
  const { frame, floorDatumZ, rings } = halfRings;
  // The walls alone, below the Hardware pill.
  if (!plan || !hardware) {
    return {
      sidewallGeometry: walls.geometry.clone(), mounts: walls.mounts, mountWalls: read.seatWalls?.mesh, screwBossesGeometry: new THREE.BufferGeometry(), bolsterGeometry: new THREE.BufferGeometry(),
      bottomOuterContour: rings.bottom, wallTopZ: frame.topZ, fasteners: [], faceplateFasteners: [],
      fastenerLayout: null, plateOuter: null,
      wallSteps: [], bossFailures: plainLines(rings.failure ? [rings.failure] : []), capStrikes: walls.capStrikes, floorDatumZ, wallRaiseMm: read.raiseMm, hiddenScrews: null,
    };
  }
  const { hidden } = frame;

  // The baseplate is built by `buildBaseplateGeometry` (`enclosure/baseplateGenerator.ts`), not here.
  return {
    sidewallGeometry: hardware.wallGeometry,
    screwBossesGeometry: hardware.columnsGeometry,
    bolsterGeometry: hardware.bolsterGeometry,
    bottomOuterContour: rings.bottom,
    wallTopZ: frame.topZ,
    fasteners: hardware.baseplateFasteners,
    faceplateFasteners: hardware.faceplateFasteners,
    fastenerLayout: {
      anchors: plan.anchors.faceplate,
      screwCount: plan.screwCount,
      baseplate: plan.placed.baseplate,
      insetMm: frame.bossInsetMm,
      baseplateInsetMm: frame.baseplateInsetMm,
      bossDiameterMm: frame.bossSpec.bossOuterDiameter,
      bossRadiusMm: frame.bossRadiusMm,
      socketClearRadiusMm: frame.socketClearRadiusMm,
      // The wall the bosses are fitted to, its top ring paired with the published bottom loop the wall-bottom dots edit.
      bossWall: {
        wall: { ...plan.bossWall, top: rings.edited || rings.published.derived.length === rings.top.length ? rings.top : splitInLockstep(rings.top, rings.bottom).splitTop },
        base: frame.baseColumn,
        face: frame.faceColumn,
        twinSeparationMm: frame.twinSeparationMm,
        faceRun: hidden?.run ?? null,
      },
      baseplateDefaults: plan.baseDefaults,
      builtFaceplate: plan.faceHoles,
      placedBaseplate: plan.placedBase,
      placement: plan.placement,
      screwLine: plan.screwLine?.map((v) => ({ x: v.x, y: v.y })) ?? null,
      taken: plan.bossTaken,
      takenKeepOuts: plan.keepOuts,
      slideLoci: fastenerSlideLoci(plan.stepFreeOuter, plan.stepFreeBottom, frame.bossInsetMm, frame.baseplateInsetMm),
      // Only where the read skips a faceplate boss in the PCB: in Bump at Screws the wall steps for it.
      pcb: plan.growOutline ? plan.pcbKeepOut : null,
    },
    plateOuter: plan.steps.length ? halfRings.contour.map((p) => ({ x: p.x, y: p.y })) : null,
    wallSteps: plan.steps,
    // The plan's defects carry the part of the keep-out they were built from, and the PCB cuts' misfits the part of the
    // cut; the other lines name no one part.
    bossFailures: [
      ...plainLines([...(rings.failure ? [rings.failure] : []), ...plan.settleWarnings, ...plan.check.skipped, ...plan.check.stuck, ...hardware.webWarnings]),
      ...plan.defects,
      ...plainLines(hardware.clipDefects),
      ...hardware.pcbMisfits,
    ],
    capStrikes: walls.capStrikes,
    pcbCutLines: hardware.pcbCutLines,
    floorDatumZ, wallRaiseMm: read.raiseMm,
    hiddenScrews: hidden,
    mounts: hardware.mounts,
    mountWalls: read.seatWalls?.mesh,
  };
}
