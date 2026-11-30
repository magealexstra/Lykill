/**
 * The finger column generator's parameters (`HalfKeyNodesParams`) and a declared column's finger family.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  SwitchType,
  KeycapProfile,
  SocketVariant,
} from '@/types/keyboardTypes';
import { LykillBoard, type LykillKeyAdjustment, type NeitherPlace } from '@/types/lykillBoard';
import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics';
import type { ArcOffsetDeg, TipOffsets } from '@/types/lykillSkra';
import type { KeyOverride, FingerScope } from '@/types/keyboardTypes.keyOverride';
import {
  columnFingerOf, type AnatomicalColumnType, type ExtendedColumnCode,
} from '@/types/keyboardTypes.anatomicalColumn';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';

export interface HalfKeyNodesParams {
  /** The half's wedge tent, degrees. */
  tentingAngle: number;
  isFlat: boolean;
  /** The store's `flatHandPose`: a flat board is posed by the hand only when it is on. */
  flatHandPose: boolean;
  keyOverrides: Record<string, KeyOverride>;
  /** The board file's saved welled key moves (`KeyboardState.boardCurvedAdjustments`), already laid under
   * `keyOverrides`; read again for the move a finger key the user added rides (`withFingerRidersCarried`). Empty on
   * the flat layout, which lays no welled move. */
  boardMoves: Readonly<Record<string, LykillKeyAdjustment>>;
  /** The board file's neither places as its load held them (`neitherPlacesOf`): each neither key's place on its
   * hand's anchor. Read on a well alone; a neither key with none is seated by the facing-edge rule. */
  neitherPlaces: Readonly<Record<string, NeitherPlace>>;
  /** The loaded board the half is built from. */
  boardMetadata: LykillBoard;
  /** The store's `useStandardPcb`: a PCB build, whose switch stack rides the PCB lift. */
  useStandardPcb: boolean;
  /** The store's switch type, read once per hand to resolve `capDatumLiftMm` from
   * `switchGeometrySpecOf(switchType).glbModelOriginOffsetZMm` -- the same source
   * `keyModels.switchAndKeycap.tsx` reads for its own `useStandardPcb ? switchSpec.glbModelOriginOffsetZMm : 0.0`
   * mount offset, so the clearance solve and the render agree about the stack. */
  switchType: SwitchType;
  /** The store's `defaultKeycapProfile` and `socketVariant`. With `switchType` they are the selection the well's
   * keep-out box is resolved for (`resolveKeepOutSpec`) and the socket placeholder's plan (`socketPlaceholderPlan`),
   * once per hand and handed to the row, column and thumb clearance solves alike. */
  keycapProfile: KeycapProfile;
  socketVariant: SocketVariant;
  handKinematics?: HandKinematicsSolution;
  hRef: number;
  /** See `WellParams` (`boardWellPose.types.ts`). */
  heightDisparityScale: number;
  /** The setback twin of `heightDisparityScale`, see `WellParams`. */
  staggerDisparityScale: number;
  /** Each finger's arc offset, see `WellParams.fingerArcOffsetDeg`. */
  fingerArcOffsetDeg: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>>;
  /** Each finger's splay and the unlinked extended columns' own, degrees (`columnSplayDeg`), laid on the well as
   * `WellParams.columnSplayTurn`. */
  fingerSplayDeg: Readonly<Record<FingerKey, number>>;
  extendedSplayDeg: Readonly<Partial<Record<ExtendedColumnCode, number>>>;
  /** The person's tip offsets, see `WellParams.tipOffsets`; the thumb's moves the cluster's anchor on a well. */
  tipOffsets: Readonly<TipOffsets>;
  /** Row Gap / Column Gap, mm -- see `WellParams.rowGapMm` (`boardWellPose.types.ts`) and
   * `resolveColumnXOffsets` (`fingerColumnKinematics.columnPlacement.ts`) for where each one applies. */
  rowGapMm: number;
  columnGapMm: number;
  /** The first thumb row's rise over the row below, and the user's per-side primary thumb key -- see
   * `keyboardTypes.thumbPlacement.ts` and `fingerColumnKinematics.thumbAssembly/`. */
  thumbRowStepMm: number;
  /** The thumb cluster's tilt, degrees off vertical. */
  thumbClusterTiltDeg: number;
  /** Ergonomics Tent and Tilt, degrees; the last step of a curved hand's pose. */
  ergonomicsTentingDeg: number;
  ergonomicsTiltDeg: number;
  /** The user's thumb deltas keyed by board id -- see `keyboardTypes.thumbPlacement.ts`. The generator reads the
   * loaded board's entry and lays it over the solved homes last. */
  thumbSwitchDeltas: Record<string, ThumbBoardAdjustments>;
}

/**
 * Maps a declared anatomical column down to its `FingerScope` family (`columnFingerOf`: `xpi...` and `pi` ->
 * `pinky`, `xpo...` and `po` -> `pointer`, `ri` -> `ring`, `mi` -> `middle`). A key with no declared column has no
 * finger: none is guessed from its place in the matrix.
 */
export function anatomicalColumnFamily(col: AnatomicalColumnType): FingerScope {
  return columnFingerOf(col);
}
