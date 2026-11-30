export {
  type SideEnclosureResult,
  type SideEnclosureInput,
} from './useEnclosureGeometries.sideBuilder.types';

export {
  type HalfMeet, type HalfRead, type PlanKeepOutRaise,
  meetHalf, planKeepOutRaise, planMetHalf, readHalf, readLines, readLine,
} from './useEnclosureGeometries.sideBuilder.read';
export {
  buildSideEnclosure, buildSideHardware, buildSideWalls, emptySideEnclosure, sideEnclosureOf,
} from './useEnclosureGeometries.sideBuilder.build';
export { outlineGrowthNeedFor } from './useEnclosureGeometries.sideBuilder.fasteners';
