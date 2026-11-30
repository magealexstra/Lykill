/**
 * SelectionGizmo -- the selection's translate / rotate gizmo: the view (`SelectionGizmo.view.tsx`),
 * what a drag writes (`SelectionGizmo.drag.ts`), the shown keys every group turn reads (`SelectionGizmo.shownKeys.ts`),
 * the group the gizmo moves (`SelectionGizmo.group.ts`) and the drag-in-progress signal the gizmos set (`SelectionGizmo.dragSignal.ts`). This barrel carries what the viewport and the edit panel import; the
 * drag, group and signal symbols are imported from their own files.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { SelectionGizmo } from './SelectionGizmo.view';
export type { FootPlane } from './SelectionGizmo.foot';
export { TipDotGizmo, tipDotPointOf, tipOffsetMovedBy, writeTipOffset } from './SelectionGizmo.tipDot';
export { isGizmoClickGuarded } from './SelectionGizmo.clickGuard';

export { shownPartFrameOf, groupRefusalOf } from './SelectionGizmo.group';
export {
  readShownKeyPoses, shownKeyFramesOf, shownSelectionGroupPoses, shownSelectionKeyFrames, usePublishShownKeyPoses,
} from './SelectionGizmo.shownKeys';
export type { ShownKeyPoses } from './SelectionGizmo.shownKeys';
export { CraftPartGizmo } from './SelectionGizmo.craftView';
export { FootGizmo } from './SelectionGizmo.footView';
export { RestGizmo } from './SelectionGizmo.restView';
