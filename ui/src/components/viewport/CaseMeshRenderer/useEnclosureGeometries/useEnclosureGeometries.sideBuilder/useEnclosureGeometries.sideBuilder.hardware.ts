/**
 * useEnclosureGeometries.sideBuilder.hardware.ts -- THE HARDWARE STEP of a flat half, callable on its own: on the
 * walls the walls step built and the holes the pre-build read placed, first each wall part's opening, sleeve and arms
 * (`flatWallsWithSleeves`), then the PCB's standoff columns, the baseplate bosses
 * and their webs, the faceplate bosses (or the hidden screws' stadiums), the bolsters' union, the loops the arms close
 * with the bosses filled into the walls, the ridge keyed for each
 * baseplate column, the magnet and head-pad pockets in the walls, and the PCB parts' cuts. Nothing here moves a hole
 * or the floor: the read answered both.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import { bufferGeometryToManifold, manifoldMeshToBufferGeometry, vertexCountOf } from '../../../manifold';
import {
  baseplateBossWebs, buildWallBossesGeometry, mergeNonIndexedGeometries, buildPcbStandoffColumnsGeometry, type CaseFastenerLocation,
  faceplateBossClipDepthMm, unionWallBosses, cutCaseMagnetPockets, buildHiddenScrewStadiums,
} from '../../../enclosure';
import { faceplateBossContact } from '../../../flat/flatEdits/flatEdits.bossFit';
import { resolveMagnetHardware } from '@/data/hardwareCatalog';
import { BOSS_BOX_MM } from '../../../shell/shellScrews';
import { hiddenStadiumTopZ } from '../../../flat/flatEdits/flatEdits.hiddenScrews';
import { flatInnerFootRing, keyFlatRidge } from '../useEnclosureGeometries.sidewallLoft';
import { cutHeadPadPockets } from '../../../flat/flatPlate/flatPlate.headPad';
import { wallsWithPcbCuts, type PcbCutFailure } from '../../../mountToWall/mountToWall.pcbCut';
import type { MountToWallInput, MountToWallReport } from '../../../mountToWall/mountToWall.types';
import { wallsWithArmLoopsFilled } from '../../../mountToWall/mountToWall.setIn';
import { flatWallsWithSleeves, type FlatSleevedWalls } from './useEnclosureGeometries.sideBuilder.mount';
import type { SideEnclosureInput } from './useEnclosureGeometries.sideBuilder.types';
import type { HalfPlan } from './useEnclosureGeometries.sideBuilder.read';
import { jointColumnFor } from '../../../../../data/baseplateStack';

/** What the hardware step builds. */
interface HalfHardware {
  /** The walls with the ridge keyed, the pockets and the PCB parts' cuts. */
  wallGeometry: THREE.BufferGeometry;
  /** The PCB's standoff columns. */
  columnsGeometry: THREE.BufferGeometry;
  /** The bosses and the webs, unioned where the WASM module is at hand. */
  bolsterGeometry: THREE.BufferGeometry;
  /** The exact centres the baseplate and faceplate bosses were built at. */
  baseplateFasteners: CaseFastenerLocation[];
  faceplateFasteners: CaseFastenerLocation[];
  /** A baseplate boss with no web, a faceplate boss clipped too short for its cavity, and a hidden screw left with no
   * stadium: one line each. */
  webWarnings: string[];
  clipDefects: string[];
  /** What the PCB's parts cut, and what they could not. */
  pcbCutLines: string[];
  pcbMisfits: PcbCutFailure[];
  /** The wall parts' reports, each with the sleeve the walls carry for it, or why none was built. */
  mounts: MountToWallReport[];
}

/** THE HARDWARE STEP on `walls` (the walls step's skirt, which it takes over) with the holes of `plan` and the wall
 * parts (`parts`: their inputs as seated and the walls step's reports, index for index). */
export function buildHalfHardware(
  input: SideEnclosureInput, plan: HalfPlan, walls: THREE.BufferGeometry, parts: { seats: readonly MountToWallInput[]; reports: readonly MountToWallReport[] },
): HalfHardware {
  const { mf, draftAngleDeg, magnetJoint, pcbBoundary, pcbMountDestination, faceplateBottomZ } = input;
  const { frame, floorDatumZ } = plan.rings;
  const rings = plan.rings.rings;
  const {
    bossSpec, topZ, faceBossTopZ, wallThicknessMm: wThk, baseplateScrewColumn, baseplateThicknessMm, baseplateTopZ, baseplateBossAnchorZ,
    cavity, tanDraft, faceColumn, baseBossSpec, baseCavity, baseBossRadiusMm, baseColumnHeightMm, hidden,
  } = frame;
  const clipDefects: string[] = [];

  // The PCB's standoff columns, only where a PCB is rendered (`pcbColumnDatum`): they end at the rendered PCB's
  // underside on the baseplate mount; with the faceplate mount the plate carries them (`buildPcbStandoffColumnsGeometry`).
  const columnsGeometry = buildPcbStandoffColumnsGeometry({
    pcbDatum: input.pcbColumnDatum,
    holes: pcbBoundary?.mountingHoles,
    mountDestination: pcbMountDestination,
    floorZ: floorDatumZ,
    spec: frame.baseScrewSpec,
  });

  // THE SEAM: the walls the bosses stand against. Each wall part's opening is cut and its sleeve and its arms unioned in
  // here (`flatWallsWithSleeves`), so the webs read the sleeved walls and the bosses meet them.
  const sleeved = flatWallsWithSleeves(mf, walls, parts.seats, parts.reports, input.keepOutPrisms ?? [], topZ);
  const geo = sleeved.geometry;

  // A flat case prints top-down, so each baseplate boss, whole to its top, ends in a 45-degree cap clipped under the
  // plate; with a ledge it stands through the ridge with its web to the wall. With magnets the boss is the magnet boss,
  // the case pocket cut up into it from its bottom face.
  const baseBuilt = plan.baseHoles.filter((_, i) => !plan.check.skipBaseplate.includes(i));
  const { geometry: baseplateBossGeometry, shiftedFasteners: baseplateFasteners, parts: baseplateBossParts } = buildWallBossesGeometry(
    baseBuilt,
    'baseplate',
    baseplateBossAnchorZ,
    baseBossSpec,
    draftAngleDeg,
    topZ - BOSS_BOX_MM.side - baseplateBossAnchorZ,
    baseCavity,
  );
  const webs = mf ? baseplateBossWebs(mf, geo, baseplateFasteners, {
    baseplateTopZ, column: baseplateScrewColumn, columnHeightMm: baseColumnHeightMm, bossRadiusMm: baseBossRadiusMm, tanDraft,
    innerRing: flatInnerFootRing(rings.bottom, wThk),
  }) : null;

  const faceBuilt = plan.faceHoles.filter((_, i) => !plan.check.skipFaceplate.includes(i));
  // With hidden screws each faceplate hole is a stadium (built where the WASM module is at hand), the insert in the
  // plate's underside over it (`flat/flatPlate/flatPlate.insertColumns.ts`).
  const stadiums = hidden && mf
    ? buildHiddenScrewStadiums(mf, faceBuilt, { topOuter: rings.top, wallThicknessMm: wThk, flatZ: hiddenStadiumTopZ(hidden.flatZ), wallTopZ: topZ, baseplateTopZ, rule: hidden.rule })
    : null;
  // A screw whose stadium cannot stand is said, so its head's missing support is seen.
  for (const i of stadiums?.skipped ?? []) {
    clipDefects.push(`hidden screw ${i + 1} has no printed support under its head: the flat it bears on stands at or under the baseplate's top, so there is no room for a support there`);
  }
  const faceBosses = hidden
    ? {
      geometry: new THREE.BufferGeometry(),
      shiftedFasteners: faceBuilt.map((f) => ({ ...f })),
      parts: stadiums?.parts ?? [],
    }
    : (() => {
      // Each underside ramps at 45 degrees to the wall or is clipped flat at the floor plane, the boss's box
      // (`BOSS_BOX_MM.side`) over the baseplate's top, whichever comes first.
      const faceClipDepthMm = faceplateBossClipDepthMm(faceBossTopZ, baseplateTopZ + BOSS_BOX_MM.side,
        (message) => clipDefects.push(message), cavity);
      return buildWallBossesGeometry(
        faceBuilt,
        'faceplate',
        faceBossTopZ,
        bossSpec,
        draftAngleDeg,
        faceClipDepthMm,
        cavity,
        // Where each boss's 45-degree underside rests on the wall, or the floor plane first.
        faceBuilt.map((f) => faceplateBossContact(f, plan.bossWall, faceColumn, faceClipDepthMm))
      );
    })();
  const { geometry: faceplateBossGeometry, shiftedFasteners: faceplateFasteners, parts: faceplateBossParts } = faceBosses;

  // Unioned where the WASM module is at hand, since a faceplate boss reaching a pushed wall can meet its baseplate twin.
  const bolsterGeometry = mf
    ? unionWallBosses(mf, [...baseplateBossParts, ...(webs?.parts ?? []), ...faceplateBossParts])
    : mergeNonIndexedGeometries([baseplateBossGeometry, faceplateBossGeometry]);

  // THE FILL, now the bosses stand: every loop a part's arm closes with a boss and the wall filled into the walls
  // (`wallsWithArmLoopsFilled`), read on the walls with the bosses against the same walls without the arms.
  const fill = armLoopsFilled(mf, sleeved, bolsterGeometry);
  const filledGeo = fill.geometry ?? geo;
  if (filledGeo !== geo) geo.dispose();
  const mounts = fill.log.length ? sleeved.reports.map((r) => (r.arms.length ? { ...r, log: [...r.log, ...fill.log] } : r)) : sleeved.reports;

  // The ridge keyed for each baseplate column, where the WASM module is at hand. The joint's holes key by its column
  // (the screw's or, with magnets, the magnet's); a per-hole magnet by the magnet's.
  const holeMagnet = magnetJoint?.spec ?? resolveMagnetHardware();
  const magnetColumn = jointColumnFor({ kind: 'magnet', diameterMm: holeMagnet.diameterMm, thicknessMm: holeMagnet.thicknessMm, seatClearanceMm: magnetJoint?.seatClearanceMm }, baseplateThicknessMm, input.baseplateScrewsOnLegs);
  const screwKeyed = mf
    ? keyFlatRidge(mf, filledGeo, baseplateScrewColumn, baseplateFasteners.filter((f) => f.style === 'screw'), baseplateTopZ, baseBossRadiusMm)
    : filledGeo;
  const magnetKeyed = mf
    ? keyFlatRidge(mf, screwKeyed, magnetColumn, baseplateFasteners.filter((f) => f.style === 'magnet'), baseplateTopZ)
    : screwKeyed;
  // With magnets the case pocket is cut from the walls too (the seat reaches into the ridge at the ring rule's place);
  // the magnet bosses carry it in their own mesh.
  const pocketed = mf && magnetJoint ? cutCaseMagnetPockets(mf, magnetKeyed, baseplateFasteners, magnetJoint, baseplateBossAnchorZ) : magnetKeyed;
  if (screwKeyed !== filledGeo) filledGeo.dispose();
  if (magnetKeyed !== screwKeyed) screwKeyed.dispose();
  if (pocketed !== magnetKeyed) magnetKeyed.dispose();
  // Where the plate grows a pad under each faceplate screw, its pocket in the wall top (the boss opens under it).
  const headPad = hidden ? null : input.faceplateHeadPad ?? null;
  const padPocketed = mf && headPad ? cutHeadPadPockets(mf, pocketed, faceplateFasteners, headPad, topZ) : pocketed;
  if (padPocketed !== pocketed) pocketed.dispose();
  // The PCB's parts: the walls each reaches cut by its box and its ports' cutters (`mountToWall.pcbCut.ts`).
  const pcbCut = wallsWithPcbCuts(mf, padPocketed, input.pcbCuts, { datumZ: baseplateTopZ, ceilingZ: faceplateBottomZ });
  if (pcbCut.geometry !== padPocketed) padPocketed.dispose();

  return {
    wallGeometry: pcbCut.geometry, columnsGeometry, bolsterGeometry, baseplateFasteners, faceplateFasteners,
    webWarnings: webs?.warnings ?? [], clipDefects, pcbCutLines: pcbCut.lines, pcbMisfits: pcbCut.misfits, mounts,
  };
}

/** The fill of `sleeved`'s arms' loops (see `wallsWithArmLoopsFilled`) with the bosses of `bolsters`: the walls with
 * the fill in, a new geometry (`null`: no arm, or no loop to fill), and the fill's lines. Frees `sleeved`'s solids. */
function armLoopsFilled(
  mf: ManifoldToplevel | null | undefined, sleeved: FlatSleevedWalls, bolsters: THREE.BufferGeometry,
): { geometry: THREE.BufferGeometry | null; log: string[] } {
  const { solids } = sleeved;
  if (!solids) return { geometry: null, log: [] };
  try {
    if (!mf || vertexCountOf(bolsters) === 0) return { geometry: null, log: [] };
    const bosses = bufferGeometryToManifold(bolsters, mf);
    try {
      const fill = wallsWithArmLoopsFilled(mf, solids.armed, solids.bare, bosses, sleeved.arms.sets);
      if (!fill.solid) return { geometry: null, log: fill.log };
      try {
        const indexed = manifoldMeshToBufferGeometry(fill.solid.getMesh());
        const geometry = indexed.index ? indexed.toNonIndexed() : indexed;
        if (geometry !== indexed) indexed.dispose();
        geometry.computeVertexNormals();
        return { geometry, log: fill.log };
      } finally {
        fill.solid.delete();
      }
    } finally {
      bosses.delete();
    }
  } finally {
    solids.armed.delete();
    solids.bare.delete();
  }
}
