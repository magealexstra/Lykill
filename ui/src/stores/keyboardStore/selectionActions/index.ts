/**
 * The selection, key override and transform actions of the keyboard store, and the selection readers other folders
 * import.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export {
  resolveThumbAdjustTarget,
  readThumbDelta,
} from './selectionActions.thumbDeltas';

export {
  type GroupMember,
  type GroupActKind,
  type GroupActVerdict,
  isKeyInEditScope,
  isPartInEditScope,
  selectedKeySetOf,
  selectedPartsOf,
  selectedPartOf,
  selectionMembersOf,
  groupActOf,
  membersOfIds,
  posedGroupOf,
  pivotCentreOf,
  groupMoveWrites,
  type RefusedGroupAct,
  subscribeRefusedGroupAct,
  readRefusedGroupAct,
  standingRefusedGroupAct,
} from './selectionActions.group';

export { scopeSetIdsNow, scopeSetIdsOf, selectionTargetIdsOf } from './selectionActions.scope';

export { createSelectionActions } from './selectionActions.actions';
