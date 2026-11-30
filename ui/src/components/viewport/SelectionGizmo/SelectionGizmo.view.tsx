/**
 * SelectionGizmo.view.tsx -- the translate / rotate gizmo on the selection: its members (keys, thumb keys and parts),
 * or the key's row, column or cluster.
 *
 * The anchor group sits at the selection's datum in the scene's lifted frame, beside the keys
 * (`KeyboardCanvas.scene.tsx` raises everything by the floor's depth). The control is portalled to
 * the scene root: three-stdlib's control draws its handles at
 * the anchor's world position as children of itself, so mounted inside the lifted group it would draw
 * them that lift again above the key.
 *
 * A drag is read in the half frame (the anchor's matrix in the lifted frame, against the half's
 * matrix) and written every frame by `applySelectionGizmoDrag`. The whole drag is one history
 * transaction, so one move is one undo step.
 *
 * A PART IS A MEMBER like a key: the anchor stands on its seat point (the pivot it turns about) and the drag is the
 * anchor's real move, written through the same store writer, which holds the part to its constraint (a wall, the
 * faceplate, the PCB). Nothing is drawn on a preview. The handles are the ones the constraint allows: a PCB part's
 * are x and y to move, the vertical to turn; every other member's are all six.
 *
 * With more than one member selected the gizmo sits at the group's centre and a drag
 * moves the selected members only, whatever the scope buttons say (`applySelectionGizmoGroupDrag`): the same
 * offset for all, the turn about the centre (or each member about its own, by the Group / Solo pill), one undo step for
 * the whole move. A row, column, panel or cluster scope of more than one key moves the same way (`SelectionGizmo.group.ts`).
 * A Group act the set cannot take as one piece (`groupRefusalOf`) shows no handles.
 * The handles lie along the nudge card's frame (`nudgeFrame`) and nothing else, as the one frame definition gives it
 * for the anchor (`frameQuaternionOf`): World the desk's, Board the board's (the half with the key's pose turn
 * about Y), Part the member's own. The drag is the anchor's real move whatever they show, written as a Board step.
 *
 * While a drag runs it is marked as a viewport drag (`SelectionGizmo.dragSignal.ts`), saying what it drags: a set
 * that holds a part is a part drag, the case frozen until the drop; a set of keys a key drag. The mark ends with the
 * release, the unmount, or the signal's own document listeners.
 *
 * A DRAG WHOSE RELEASE IS LOST is ended: the control listens for the pointer's release alone, so a pointer cancel (a
 * touch the browser takes back), the window losing focus, a release the control did not see, or no pointer activity
 * for `DRAG_IDLE_END_MS` ends the drag as its release would, and the viewport is never left locked.
 *
 * A KEY'S DRAG STOPS AT CONTACT (`SelectionGizmo.stop.ts`): the moving keys against the half's other keys and its parts
 * in the faceplate the drag does not carry, by the collisions bar's bodies and floors. A part is never held: a drag of
 * parts goes where the pointer takes it, in a collision or out of one, and the bar names what it strikes. The pairs a
 * key's drag is held against are lines of the bar and light their bodies for as long as the pointer keeps pushing
 * (`SelectionGizmo.stopLines.ts`).
 *
 * THE PANEL'S PLANE is a target of its own (`CraftPartGizmo`, `SelectionGizmo.craftView.tsx`, `SelectionGizmo.craftPanel.ts`): a craft's selected part
 * moves in the plane of the panel it stands in, two move handles along the panel's x and y and one turn about its
 * normal, the panel's frame as the craft scene draws it the target's frame; its tool is the edit bar's, the keys' own.
 * The drag writes the part's x, y and yaw into the craft file, one undo step of the craft's history.
 *
 * FIT TO MOUNT (`SelectionGizmo.fit.tsx`, `partFitStore.ts`) is a target of its own, standing in place of the selection's
 * for the one selected part the mode is on: it moves the part's board inside its mount, in the mount's frame, on all three
 * axes and with no turn, writing the session's figures the part node draws the board from.
 *
 * THE BASEPLATE'S PLANE is a target of its own (`FootGizmo`, `SelectionGizmo.footView.tsx`, `SelectionGizmo.foot.ts`): a selected foot (a placed foot
 * or the mount leg) moves along its half's x and y on the baseplate's underside, the move tool alone (a foot has no
 * turn); its anchor sits in the lifted frame beside the feet's handles, which draw it (`flat/flatEdits/flatEdits.footGizmo.tsx`).
 * The drag reports the foot's place every frame and its release once; the feet's gizmo writes the store at the
 * release, one undo step. The targets draw the one control (`GizmoControl`, `SelectionGizmo.control.tsx`: the
 * anchor, the control at the scene root, the axis colours) and share the drag's mark, the click guard and the end of
 * a lost release.
 *
 * THE DIRECT DRAG (`SelectionGizmo.directDrag.ts`): a left drag on a key, a part or a foot moves the selection
 * without the handles, through the same control: its anchor slides in its own XY plane and the control's handlers
 * run as a handle drag runs them, so the stop at contact, its lines, the per-frame write and the one undo step are
 * the handle drag's. It runs under the Select and the Translate tools; under Select the control stands on the
 * selection with its handles hidden. Escape cancels it: the selection's undo step is cancelled
 * (`cancelTransaction`), its poses as they stood, and a foot is let go unwritten.
 *
 * THE GHOST MOVE is the direct drag with Alt held at the press, the selection's second mode: its members are copied
 * see-through (`SelectionGizmo.ghost.ts`) and the copies and the gizmo follow the pointer freely on the same plane, with
 * no stop, no lines and no write; the release settles the set at the drop in one write, one undo step
 * (`SelectionGizmo.ghostDrop.ts`), and the gizmo stands on it again. Escape takes the copies away with nothing written.
 * A press on a move handle with Alt held is the ghost move too (`SelectionGizmo.control.tsx` reads Alt at the press):
 * the copies follow the anchor along the handle and the release drops them; a turn takes no ghost.
 * A foot takes an Alt drag as its own drag (it writes once at the release already).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import { useKeyboardStore, SelectionScope, TransformTool } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { usePartFitStore } from '@/stores/partFitStore';
import { KeyNode } from '@/types/keyboardTypes';
import type { SelectionMember, SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import { HalfTransform } from '../assemblyViewerTransforms';
import { pickEffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { membersOfIds, selectionMembersOf, selectionTargetIdsOf, type GroupMember } from '@/stores/keyboardStore/selectionActions';
import {
  applySelectionGizmoDrag, applySelectionGizmoGroupDrag, captureSelectionGizmoDragStart,
  resolveSelectionGizmoMembers, type SelectionGizmoDragStart,
} from './SelectionGizmo.drag';
import { beginViewportDrag } from './SelectionGizmo.dragSignal';
import { beginGizmoClickGuard, endGizmoClickGuard } from './SelectionGizmo.clickGuard';
import {
  groupRefusalOf, selectionGizmoGroupOf, type SelectionGizmoGroup
} from './SelectionGizmo.group';
import { partDragNormalOf, usePartReads, type PartReads } from './SelectionGizmo.parts';
import { frameQuaternionOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import { captureSelectionGizmoStop, grazingLineOf, stopAtContact, type SelectionGizmoStop } from './SelectionGizmo.stop';
import { publishStopLines } from './SelectionGizmo.stopLines';
import type { GhostDragHandlers } from './SelectionGizmo.directDrag';
import { ghostCopiesOf, keyMemberTag, memberTagOf, type GhostCopies } from './SelectionGizmo.ghost';
import { placeGhostPart, settleGhostDrop } from './SelectionGizmo.ghostDrop';
import { endControlDrag, watchForEscape, watchForLostRelease, GizmoControl } from './SelectionGizmo.control';
import { PartFitGizmo } from './SelectionGizmo.fit';
import { shownKeyFramesOf, type ShownKeyPoses } from './SelectionGizmo.shownKeys';

interface SelectionGizmoProps {
  selectedKeyId: string | null;
  selectionScope: SelectionScope;
  transformTool: TransformTool;
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** `member` as a group member before the group places it (`selectionGizmoGroupOf`). */
const groupMemberOf = (member: SelectionMember): Omit<GroupMember, 'position'> => ({ ...member, toHalf: [0, 0, 0, 1] });

/** The frames of `members` as the three frames read them (`frameQuaternionOf`): a key's from the shown nodes, a part's from
 * its seat; a member not placed is left out. */
function memberFramesOf(members: readonly SelectionMember[], shown: ShownKeyPoses, reads: PartReads): SelectionMemberFrame[] {
  const keys = shownKeyFramesOf(members.filter((m) => m.kind !== 'part').map((m) => m.id), shown);
  const parts = members.flatMap((m) => {
    const frame = m.kind === 'part' ? reads.frameOf({ id: m.id, side: m.side }, shown) : null;
    return frame ? [frame] : [];
  });
  return [...keys, ...parts];
}

/** The handles a selection shows: every axis; or, when each member is a PCB part (it moves in plan and turns about
 * the vertical), x and y to move and the vertical to turn; or, when every member is a controller on its bay (it takes
 * no move and no turn), none. */
function handleAxesOf(members: readonly SelectionMember[], tool: TransformTool, reads: PartReads): { x: boolean; y: boolean; z: boolean } {
  const categories = members.map((m) => (m.kind === 'part' ? reads.categoryOf({ id: m.id, side: m.side }) : null));
  if (categories.length > 0 && categories.every((c) => c === 'bay')) return { x: false, y: false, z: false };
  const onPcb = categories.length > 0 && categories.every((c) => c === 'pcb' || c === 'bay');
  if (!onPcb) return { x: true, y: true, z: true };
  return tool === 'rotate' ? { x: false, y: false, z: true } : { x: true, y: true, z: false };
}

export const SelectionGizmo: React.FC<SelectionGizmoProps> = ({
  selectedKeyId,
  selectionScope,
  transformTool,
  leftNodes,
  rightNodes,
  leftTransform,
  rightTransform,
  orbitControlsRef,
}) => {
  const gizmoGroupRef = useRef<THREE.Group>(null!);
  const controlsRef = useRef<TransformControlsImpl>(null);
  const isDraggingRef = useRef(false);
  const startHalfMatrixRef = useRef(new THREE.Matrix4());
  const startLocalMatRef = useRef(new THREE.Matrix4());
  const dragStartRef = useRef<SelectionGizmoDragStart | null>(null);
  const dragGroupRef = useRef<SelectionGizmoGroup | null>(null);
  // The drag's contact test, captured when it begins (`captureSelectionGizmoStop`).
  const stopRef = useRef<SelectionGizmoStop | null>(null);
  // The end of the drag-in-progress mark (`SelectionGizmo.dragSignal.ts`), while a drag runs.
  const endDragSignalRef = useRef<(() => void) | null>(null);
  // The watch for a drag whose release is lost (see the header), while a drag runs.
  const endLostWatchRef = useRef<(() => void) | null>(null);
  // The ghost move under way: its copies, where the anchor stood in the scene, and the drag's start.
  const ghostRef = useRef<{ copies: GhostCopies; from: THREE.Vector3; start: SelectionGizmoDragStart } | null>(null);
  // A handle drag taken as the ghost move (Alt held at its press), until its release.
  const ghostByHandleRef = useRef(false);
  // The Escape watch of a handle drag taken as the ghost move, while it runs.
  const endEscapeWatchRef = useRef<(() => void) | null>(null);
  const scene = useThree((s) => s.scene);

  const selectedMembers = useKeyboardStore((s) => s.selectedMembers);
  const activeBorderSide = useKeyboardStore((s) => s.activeBorderSide);
  // The handles follow the nudge card's frame.
  const nudgeFrame = useKeyboardStore((s) => s.nudgeFrame);
  // The reason the set cannot take the tool's act as one piece, when it cannot: no handles are shown then.
  const refusal = useKeyboardStore((s) => groupRefusalOf(s, transformTool === 'rotate' ? 'turn' : 'move'));
  // The loaded board's shown switches, which the members are read from.
  const switchState = useKeyboardStore(useShallow(pickEffectiveSwitchState));
  const reads = usePartReads();
  const shown = useMemo(
    () => ({ leftNodes, rightNodes, leftTransform, rightTransform }),
    [leftNodes, rightNodes, leftTransform, rightTransform],
  );

  // THE MEMBERS of the one selection, and the primary: the primary key, else the last part.
  const memberSet = useMemo(
    () => selectionMembersOf({ ...switchState, selectedKeyId, selectedMembers, activeBorderSide }),
    [switchState, selectedKeyId, selectedMembers, activeBorderSide],
  );
  const primary = useMemo(
    () => memberSet.find((m) => m.kind !== 'part' && m.id === selectedKeyId)
      ?? [...memberSet].reverse().find((m) => m.kind === 'part') ?? memberSet.at(-1) ?? null,
    [memberSet, selectedKeyId],
  );
  const group = useMemo(
    () => (memberSet.length > 1 ? selectionGizmoGroupOf(memberSet.map(groupMemberOf), primary?.id ?? null, shown, reads.pivotOf) : null),
    [memberSet, primary, shown, reads],
  );
  const anchor = (group ? memberSet.find((m) => m.id === group.anchorId) : null) ?? primary;
  const anchorPart = useMemo(() => (anchor?.kind === 'part' ? { id: anchor.id, side: anchor.side } : null), [anchor]);
  // Fit to Mount on the one selected part: its target moves the part's board in its mount in place of this one.
  const fitToMount = usePartFitStore((s) => s.fitToMount);
  const isLeft = group ? group.anchorHalf === 'left' : (anchor?.side ?? 'left') === 'left';
  const nodes = isLeft ? leftNodes : rightNodes;
  const targetHalfTransform = isLeft ? leftTransform : rightTransform;
  const activeNode = anchor && !anchorPart ? nodes.find((n) => n.keyId === anchor.id) : undefined;

  // The scope's keys are the store's one membership (`selectionTargetIdsOf`), the shown keys among them.
  const members = useMemo(
    () => (activeNode
      ? resolveSelectionGizmoMembers(
        nodes, activeNode,
        selectionTargetIdsOf({ ...switchState, selectedKeyId, selectedMembers, selectionScope, activeBorderSide }),
      )
      : []),
    [nodes, activeNode, selectionScope, switchState, selectedKeyId, selectedMembers, activeBorderSide],
  );
  // A row, column or cluster of two or more keys is a group too: it turns as one about its centre.
  const scopeGroup = useMemo(
    () => (!group && activeNode && selectionScope !== 'key' && members.length > 1
      ? selectionGizmoGroupOf(
        membersOfIds({ ...switchState, activeBorderSide }, members.map((m) => m.keyId)),
        activeNode.keyId, shown, reads.pivotOf,
      )
      : null),
    [group, activeNode, selectionScope, members, activeBorderSide, switchState, shown, reads],
  );
  // The anchor's frames: the handles lie along them and the drag is written in them.
  const anchorFrame = useMemo(() => {
    if (!anchor) return null;
    return (anchorPart ? reads.frameOf(anchorPart, shown) : shownKeyFramesOf([anchor.id], shown)[0]) ?? null;
  }, [anchor, anchorPart, shown, reads]);
  const axes = useMemo(() => handleAxesOf(memberSet, transformTool, reads), [memberSet, transformTool, reads]);

  const datumInfo = useMemo(() => {
    if (!anchorFrame) return null;
    let localPos: [number, number, number];
    if (group) localPos = [...group.centre];
    else if (scopeGroup) localPos = [...scopeGroup.centre];
    else if (anchorPart) {
      const at = reads.pivotOf(anchorPart);
      if (!at) return null;
      localPos = at;
    } else if (activeNode) localPos = [...activeNode.position];
    else return null;

    // The datum in the lifted frame: T_half applied to the anchor's (or the group's centre's) position.
    const halfMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...targetHalfTransform.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...targetHalfTransform.rotation, 'XYZ')),
      new THREE.Vector3(...targetHalfTransform.scale)
    );
    const datumPos = new THREE.Vector3(...localPos).applyMatrix4(halfMatrix);
    // The handles point along the card's frame for the anchor; the drag is read as the anchor's real move.
    const frameQuat = frameQuaternionOf(anchorFrame, nudgeFrame);
    return { datumPos, datumRot: new THREE.Euler().setFromQuaternion(frameQuat, 'XYZ'), halfMatrix, anchorFrame };
  }, [anchorFrame, targetHalfTransform, group, scopeGroup, nudgeFrame, activeNode, anchorPart, reads]);

  const placeAnchor = () => {
    if (!gizmoGroupRef.current || !datumInfo || isDraggingRef.current || ghostRef.current) return;
    gizmoGroupRef.current.position.copy(datumInfo.datumPos);
    gizmoGroupRef.current.rotation.copy(datumInfo.datumRot);
    gizmoGroupRef.current.updateMatrixWorld(true);
  };
  useLayoutEffect(placeAnchor);

  // A drag cut short by an unmount (the selection cleared mid-drag) still closes its undo step and its mark.
  useEffect(() => () => {
    endDragSignalRef.current?.();
    endDragSignalRef.current = null;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endEscapeWatchRef.current?.();
    endEscapeWatchRef.current = null;
    ghostRef.current?.copies.remove();
    ghostRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    useKeyboardStore.getState().commitTransaction();
  }, []);

  if (fitToMount && memberSet.length === 1 && anchorPart && fitToMount.partId === anchorPart.id && fitToMount.side === anchorPart.side) {
    return <PartFitGizmo target={fitToMount} halfTransform={targetHalfTransform} showHandles={transformTool !== 'select'} orbitControlsRef={orbitControlsRef} />;
  }
  if (!datumInfo || !anchor) return null;

  /** The anchor in the half frame: its matrix in the lifted frame, against the half's. */
  const anchorInHalf = (halfMatrix: THREE.Matrix4) => {
    const group = gizmoGroupRef.current;
    group.updateMatrix();
    return new THREE.Matrix4().multiplyMatrices(halfMatrix.clone().invert(), group.matrix);
  };

  const beginHandleDrag = () => {
    // From the handle press until one task after the release, no key click or canvas miss selects or clears.
    beginGizmoClickGuard();
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    const store = useKeyboardStore.getState();
    store.startTransaction();
    startHalfMatrixRef.current.copy(datumInfo.halfMatrix);
    startLocalMatRef.current.copy(anchorInHalf(datumInfo.halfMatrix));
    isDraggingRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => isDraggingRef.current, () => controlsRef.current, handleDragEnd);
    // The members as they stood when the drag began: the poses the turn orbits about the centre.
    dragGroupRef.current = group ?? scopeGroup;
    const dragged = dragGroupRef.current?.members ?? [anchor];
    // A drag in progress: a set holding a part freezes the case until the drop; keys alone, the case follows them.
    endDragSignalRef.current?.();
    endDragSignalRef.current = beginViewportDrag(dragged.some((m) => m.kind === 'part') ? 'parts' : 'keys');
    dragStartRef.current = captureSelectionGizmoDragStart(store, datumInfo.anchorFrame, memberFramesOf(dragged, shown, reads));
    const centre = new THREE.Vector3().setFromMatrixPosition(startLocalMatRef.current);
    // The keys this drag moves, tested against the rest of the half's keys and the parts in the faceplate it does not
    // carry: a key's drag stops at contact, a part is never held.
    const movingIds = new Set(dragGroupRef.current
      ? dragGroupRef.current.members.filter((m) => m.kind !== 'part').map((m) => m.id)
      : members.map((m) => m.keyId));
    const side = isLeft ? 'left' : 'right';
    const movingParts = new Set(dragged
      .filter((m) => m.kind === 'part' && m.side === side && reads.categoryOf({ id: m.id, side }) === 'faceplate')
      .map((m) => m.id));
    const geometry = useGeometryStore.getState();
    stopRef.current = captureSelectionGizmoStop(store, nodes, movingIds, [centre.x, centre.y, centre.z], {
      side, reports: isLeft ? geometry.faceplatePartsLeft : geometry.faceplatePartsRight, parts: store.parts, movingIds: movingParts,
    });
  };

  /** The anchor's move from the drag's start, in the half frame the drag began in. */
  const anchorDelta = () => {
    const startPos = new THREE.Vector3();
    const startQuat = new THREE.Quaternion();
    const startScale = new THREE.Vector3();
    startLocalMatRef.current.decompose(startPos, startQuat, startScale);
    const endPos = new THREE.Vector3();
    const endQuat = new THREE.Quaternion();
    anchorInHalf(startHalfMatrixRef.current).decompose(endPos, endQuat, new THREE.Vector3());
    const turnQuat = endQuat.normalize().multiply(startQuat.clone().normalize().invert());
    const turn = new THREE.Euler().setFromQuaternion(turnQuat, 'XYZ');
    return {
      startPos, startQuat, startScale,
      delta: { dx: endPos.x - startPos.x, dy: endPos.y - startPos.y, dz: endPos.z - startPos.z, rotX: turn.x, rotY: turn.y, rotZ: turn.z },
    };
  };

  const handleObjectChange = () => {
    const start = dragStartRef.current;
    if (!isDraggingRef.current || !gizmoGroupRef.current || !start) return;
    const { startPos, startQuat, startScale, delta: pushed } = anchorDelta();
    // A drag that would collide stops at the last clear place along its own path (`SelectionGizmo.stop.ts`), and
    // the gizmo stops with the keys. The control places it from the drag's start each frame, so this holds. The pairs
    // it is held against are the bar's lines while the pointer keeps pushing, and none once it moves clear.
    const { delta, lines } = stopAtContact(stopRef.current, pushed);
    publishStopLines(lines);
    if (delta !== pushed) {
      const g = gizmoGroupRef.current;
      const held = new THREE.Matrix4().compose(
        startPos.clone().add(new THREE.Vector3(delta.dx, delta.dy, delta.dz)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(delta.rotX, delta.rotY, delta.rotZ, 'XYZ')).multiply(startQuat),
        startScale,
      );
      new THREE.Matrix4().multiplyMatrices(startHalfMatrixRef.current, held).decompose(g.position, g.quaternion, new THREE.Vector3());
      g.updateMatrixWorld(true);
    }
    if (dragGroupRef.current) {
      applySelectionGizmoGroupDrag(start, delta, dragGroupRef.current);
      return;
    }
    applySelectionGizmoDrag(start, delta, anchor);
  };

  /** The drag's end: its one undo step committed, or cancelled (`keep` false: the direct drag's Escape). */
  const finishDrag = (keep: boolean) => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endDragSignalRef.current?.();
    endDragSignalRef.current = null;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const draggedParts = (dragGroupRef.current?.members ?? [anchor]).filter((m) => m.kind === 'part').map((m) => ({ id: m.id, side: m.side }));
    dragStartRef.current = null;
    dragGroupRef.current = null;
    stopRef.current = null;
    const store = useKeyboardStore.getState();
    if (keep) {
      // A drag that wrote a step moved the set: a part the picker has just added is placed by it and stands ghosted no more.
      const steps = store.past.length;
      store.commitTransaction();
      if (useKeyboardStore.getState().past.length > steps) placeGhostPart(draggedParts);
    } else store.cancelTransaction();
    // Back on the members as posed; the release's re-centring re-renders and places it again.
    placeAnchor();
  };
  const handleDragEnd = () => finishDrag(true);

  /** The anchor's place in the scene. */
  const anchorInScene = () => new THREE.Vector3().setFromMatrixPosition(gizmoGroupRef.current.matrixWorld);
  /** The ghost move's end: its copies away, the orbit back, the gizmo on the members. */
  const endGhost = () => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    ghostRef.current?.copies.remove();
    ghostRef.current = null;
    endGizmoClickGuard();
  };
  // THE GHOST MOVE (see the header): the members the drag would move, copied, follow the anchor; the drop settles them.
  const ghost: GhostDragHandlers = {
    begin: () => {
      beginGizmoClickGuard();
      if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
      startHalfMatrixRef.current.copy(datumInfo.halfMatrix);
      startLocalMatRef.current.copy(anchorInHalf(datumInfo.halfMatrix));
      const moved = group ?? scopeGroup;
      const dragged = moved?.members ?? [anchor];
      const tags = moved || anchorPart ? dragged.map(memberTagOf) : members.map((n) => keyMemberTag(n.keyId));
      gizmoGroupRef.current.updateMatrixWorld(true);
      ghostRef.current = {
        copies: ghostCopiesOf(scene, tags),
        from: anchorInScene(),
        start: captureSelectionGizmoDragStart(useKeyboardStore.getState(), datumInfo.anchorFrame, memberFramesOf(dragged, shown, reads)),
      };
    },
    follow: () => {
      const g = ghostRef.current;
      if (g) g.copies.follow(anchorInScene().sub(g.from));
    },
    drop: () => {
      const g = ghostRef.current;
      if (!g) return;
      const { delta } = anchorDelta();
      const moved = group ?? scopeGroup;
      const parts = (moved?.members ?? [anchor]).filter((m) => m.kind === 'part').map((m) => ({ id: m.id, side: m.side }));
      endGhost();
      settleGhostDrop({ start: g.start, delta: { ...delta, rotX: 0, rotY: 0, rotZ: 0 }, group: moved, anchor, anchorHalf: isLeft ? 'left' : 'right', parts });
      placeAnchor();
    },
    cancel: () => {
      endGhost();
      placeAnchor();
    },
  };

  // The direct drag moves the set as the move handles do: under Select and Translate, where the set takes a move and
  // the handles' plane is open; with Alt held, the ghost move.
  const directKind = transformTool !== 'rotate' && refusal === null && axes.x && axes.y ? 'selection' : null;

  // A press on a handle is the control's, ahead of the part's or key's own (which would have armed the direct drag), so
  // a handle drag begun with Alt held is the ghost move too: the copies follow the anchor along the handle, no stop and
  // no write, and the release drops them; Escape takes the copies away with nothing written. A turn is not a move: it
  // takes no ghost.
  const endHandleGhost = () => {
    ghostByHandleRef.current = false;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endEscapeWatchRef.current?.();
    endEscapeWatchRef.current = null;
  };
  const cancelHandleGhost = () => {
    if (!ghostByHandleRef.current) return;
    endHandleGhost();
    // The control's own drag ends first (its release finds no ghost drag and writes nothing), then the copies go.
    endControlDrag(controlsRef.current);
    ghost.cancel();
  };
  const onHandleDown = (altHeld: boolean) => {
    if (!altHeld || !directKind) {
      beginHandleDrag();
      return;
    }
    ghostByHandleRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => ghostByHandleRef.current, () => controlsRef.current, onHandleUp);
    endEscapeWatchRef.current?.();
    endEscapeWatchRef.current = watchForEscape(cancelHandleGhost);
    ghost.begin();
  };
  const onHandleChange = () => {
    if (ghostByHandleRef.current) ghost.follow();
    else handleObjectChange();
  };
  const onHandleUp = () => {
    if (!ghostByHandleRef.current) {
      handleDragEnd();
      return;
    }
    endHandleGhost();
    ghost.drop();
  };

  return (
    <GizmoControl
      anchorRef={gizmoGroupRef}
      controlsRef={controlsRef}
      mode={transformTool === 'rotate' ? 'rotate' : 'translate'}
      enabled={refusal === null && transformTool !== 'select'}
      axes={axes}
      onMouseDown={onHandleDown}
      onObjectChange={onHandleChange}
      onMouseUp={onHandleUp}
      directDrag={{
        kind: directKind, onCancel: () => finishDrag(false), ghost,
        // A part in the faceplate is dragged on the surface under it; a refused grazing sample is a line of the bar.
        planeNormal: anchorPart ? () => partDragNormalOf(anchorPart, targetHalfTransform) : undefined,
        onRefuse: (angleDeg) => publishStopLines([grazingLineOf(isLeft ? 'left' : 'right', angleDeg)]),
      }}
    />
  );
};
