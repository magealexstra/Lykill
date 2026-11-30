import { LykillBoard } from '@/types/lykillBoard';
import type { FastenerMode, KeyNode, PcbMountDestination, SwitchType } from '@/types/keyboardTypes';
import type { FastenerStyle } from '@/types/keyboardTypes.flatEdits';
import type { FeetState } from '@/types/keyboardTypes.feet';
import type { InsertBoreTolerances, MagnetHardwareSize, MagnetSeatTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';

/**
 * The inputs of one flat half's geometry build. The half is mounted for the flat engine by the user's mode
 * (`selectHalfEngine`): the nodes never decide it.
 */
export interface UseEnclosureGeometriesProps {
  nodes: KeyNode[];
  side: 'left' | 'right';
  /** Whether this half generates. A left half built only for the right's screw carry is out: its outline and
   * screws are solved, its plate is not built. Absent = in play. */
  inPlay?: boolean;
  useStandardPcb: boolean;
  /** `selectIsPcbRendered(state)`. PCB standoff columns and PCB screw holes exist only when true. */
  isPcbRendered: boolean;
  floorDatumZ: number;
  activeBoardId: string;
  boardMetadata?: LykillBoard | null;
  effectiveWallThickness: number;
  effectivePcbMargin: number;
  draftAngle: number;
  switchType: SwitchType;
  hasRubberFeet: boolean;
  hasTripodMount: boolean;
  minCavityHeightMm?: number;
  underPcbClearanceMm?: number;
  baseplateThicknessMm: number;
  /** Each joint's screw and head style. The faceplate's: its holes and recesses, its bosses and the PCB's columns
   * in the plate; the baseplate's: its holes, recesses and placement, its bosses, and the PCB's columns on it. */
  faceplateScrewSize: StandoffScrewSize;
  faceplateScrewHeadStyle: ScrewHeadStyle;
  baseplateScrewSize: StandoffScrewSize;
  baseplateScrewHeadStyle: ScrewHeadStyle;
  plateZDelta?: number; // Additive adjustment to the canonical socket collar Z, mm; absent = 0.
  socketVariant: string;
  /** The faceplate's one placement (`fastenerPositions`), in the left half's frame on both halves. */
  fastenerPositions?: Array<{ id?: string; x: number; y: number; style: FastenerStyle }> | null;
  /** The baseplate's own placement (`baseplateFastenerPositions{Side}`). */
  baseplateFastenerPositions?: Array<{ id?: string; x: number; y: number; style: FastenerStyle }> | null;
  /** The baseplate joint (`fastenerMode`) and its magnet. */
  fastenerMode?: FastenerMode;
  magnetSize?: MagnetHardwareSize;
  /** The Export tab's hardware tolerances: each insert bore's and each magnet seat's, per size. */
  insertBoreToleranceMm?: InsertBoreTolerances;
  magnetSeatToleranceMm?: MagnetSeatTolerances;
  pcbMountDestination: PcbMountDestination;
  bumponDiameterMm?: number;
  bumponDepthMm?: number;
  /** The legs and the mount leg (`FeetState`, the store's fields), and this half's placed feet and mount leg's place
   * (`placedFeet{Side}`, `mountLegAt{Side}`). */
  legsEnabled: boolean;
  legHeightMm?: number;
  legWidthMm?: number;
  mountLegEnabled: boolean;
  mountLegInsert: FeetState['mountLegInsert'];
  mountLegWidthMm?: number;
  mountLegHeightMm?: number;
  placedFeet: FeetState['placedFeetLeft'];
  mountLegAt: FeetState['mountLegAtLeft'];
}
