import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { useHalfSettings } from './useEnclosureGeometries.settings.hook';
import { useHalfPerimeter } from './useEnclosureGeometries.perimeter.hook';
import { useManifoldModule } from './useEnclosureGeometries.manifold.hook';
import { useHalfFlatOutline } from './useEnclosureGeometries.flatOutline.hook';
import { useHalfPlateDatums } from './useEnclosureGeometries.plateDatums.hook';
import { useHalfSocketBody } from './useEnclosureGeometries.socketBody.hook';
import { useHalfEnclosureInput } from './useEnclosureGeometries.halfInput.hook';
import { useHalfGrownOutline } from './useEnclosureGeometries.outlineGrowth.hook';
import { useHalfFastenerInputs } from './useEnclosureGeometries.fasteners.hook';
import { useHalfWalls } from './useEnclosureGeometries.walls.hook';
import { useHalfPlateSolid } from './useEnclosureGeometries.plate.hook';
import { useHalfBossChecks } from './useEnclosureGeometries.bossChecks.hook';
import { useHalfBaseplateStage } from './useEnclosureGeometries.baseplate.hook';
import { useHalfUnion } from './useEnclosureGeometries.union.hook';
import { useHalfDisposal } from './useEnclosureGeometries.disposal.hook';
import { useFlatStages } from './useEnclosureGeometries.stageKeys';
import { useHalfWallsJoin } from './useEnclosureGeometries.wallsJoin.hook';

/**
 * One flat half's case: the flat engine's build of it, stage by stage. Each stage is a sub-hook in its own
 * `useEnclosureGeometries.<stage>.hook.ts`, called in a fixed order. It is mounted for a flat half only
 * (`CaseMeshRenderer.flatHalf.tsx`). The stages that build are kept under the keys of what they read, in the half's
 * one stage cache (`useEnclosureGeometries.stageKeys.ts`).
 */
export function useEnclosureGeometries(props: UseEnclosureGeometriesProps) {
  // The half's stage cache, emptied when an export starts to wait.
  const stages = useFlatStages();
  // The store reads and the per-joint screw choices.
  const settings = useHalfSettings(props);
  // The PCB boundary and contour, the socket collar datum.
  const perimeter = useHalfPerimeter(props);
  // The WASM readiness flag the outline and the baseplate drilling are gated on.
  const mfModule = useManifoldModule();
  // The flat engine's key sockets and derived outline.
  const outline = useHalfFlatOutline(props, settings, perimeter, mfModule);
  // The plate's own Z extents and the wall's faceplate ring datums.
  const datums = useHalfPlateDatums(props, perimeter.socketMountZ);
  // The socket GLB, its parsed extents and the socket footprints in plan.
  const socketBody = useHalfSocketBody(props, settings, outline, mfModule);
  // The encoders' floor drop and what the walls, bosses and columns are built from.
  const input = useHalfEnclosureInput(props, settings, perimeter, outline, datums, socketBody, mfModule);
  // The halves key, the case stage pills, the outline grown for the screws and the user's dot edits on it.
  const grown = useHalfGrownOutline(props, settings, datums, outline, input, mfModule, stages);
  // The key the halves' checks are made under and the user's placements.
  const fasteners = useHalfFastenerInputs(props, grown);
  // The pre-build read and the side built once on it, held while the keys are dragged, and what they publish.
  const walls = useHalfWalls(props, input, grown, fasteners, stages);
  // The flat plate solid, its stamp and its failures.
  const plate = useHalfPlateSolid(props, { settings, perimeter, outline, datums, socketBody, grown, fasteners, walls, mfModule });
  // The boss lines of the read and the hardware step, published.
  useHalfBossChecks(props, walls);
  // The join of the sidewall and the bolsters, before the case stage's publish reads it.
  const wallsJoin = useHalfWallsJoin(props, walls, mfModule);
  // The baseplate and its feet, held with the walls, and the case stage's publish.
  const baseplate = useHalfBaseplateStage(props, {
    settings, perimeter, input, grown, fasteners, walls, plate, mfModule, wallsJoin, stages,
  });
  // The final Manifold union.
  const union = useHalfUnion(wallsJoin, baseplate, mfModule);
  // Each geometry disposed when a new one takes its place.
  useHalfDisposal(walls, plate, baseplate, union);

  return {
    // The plate solid: the mesh and the stamp of the inputs it was built from. `null` while the socket
    // GLB or WASM is still resolving, and while a key off the plane refuses the build. `flatPlateStamp` is the stamp of
    // the inputs as they are now -- the gate compares the two.
    flatPlate: plate.flatPlate,
    // The last full build of it (the slab stands in below Hardware): what the export gate binds.
    fullPlate: plate.fullPlate,
    flatPlateStamp: plate.flatPlateStamp,
    enclosure: union.manifoldEnclosure,
    // What the walls were built from, and the inputs they ask now: the export gate compares the two
    // (`shell/shellExport`).
    wallsStamp: walls.wallsStamp,
    currentWallsInputs: walls.currentWallsInputs,
    baseplate: baseplate.baseplate,
    // The feet the baseplate is built with (`null` with no baseplate) and the legs' built width: the tenting wedge's
    // floor and its cut round the legs read them.
    feet: baseplate.feet,
    legWidthMm: baseplate.legWidthMm,
  };
}
