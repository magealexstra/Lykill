/**
 * flatEdits.dotsGizmo.tsx -- the border dots.
 *
 * Two targets, one behaviour. The plate target edits the plate outline
 * (`geometryStore.plateOutline{Side}`, drawn at the plate top); the wall-bottom target edits the walls'
 * bottom outer loop (`geometryStore.wallBottomOutline{Side}`, the plate outline carried down by the
 * draft, drawn at the case floor). Either way: the eased field's control dots on each edited half
 * (`resampleLoopDots` with `FLAT_LOOP_EDIT_OPTIONS`: the `borderDotCount` grid, plus any edited dot off
 * it), and the edited loop drawn. The plate dots and loop stand where the built case puts them: where the wall
 * steps out round a boss (`flatEdits.wallSteps.ts`), on the stepped outline the half is built on
 * (`geometryStore.plateBuiltOuter{Side}`), read from it (`ontoBuiltOutline`). The wall-bottom loop is already
 * built from the stepped outline, so its dots need no carry.
 *
 * A drag moves the dot in x and y. The move is measured from the dot's place on the derived
 * loop in the dot's own frame -- normal `d`, tangent `s` (a stepped dot's handle starts on the step, so the
 * drag puts the edge where the handle is) -- and `constrainLoopOffset` decides where it
 * may land: outward only, the tangent bounded by the neighbouring dots, and stopped along the drag
 * (never moved sideways to another solution) where the loop the builder makes would enter the
 * derived outline, cross itself or run back on itself, or where the screw holes the half would build stand closer
 * than a boss diameter or a boss would leave the wall (`fastenerEditAcceptor`).
 * Under the side rule the same `(t, d, s)` goes to
 * every half it names (`'both'`: both halves, constrained on each; the right half is parameterised in
 * the left's mirror, so the same record is the mirrored move; a one-body board is Left). The snapshot is
 * pushed once, at the start of the drag, so an undo reverts the whole drag. Clicking anything
 * but a dot (empty space or another object) deselects the dot; an orbit drag or a gizmo drag does not.
 *
 * The handle: the gizmo's anchor group lives beside the dots, in the scene's lifted frame
 * (`KeyboardCanvas.scene.tsx` raises everything by the floor's depth), and the translate control is
 * portalled to the scene root. three-stdlib's control draws its handles at the anchor's world position
 * as children of itself, so mounted inside the lifted group it would draw them that lift again above the dot.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TransformControls } from '@react-three/drei';
import { createPortal, useThree, type ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import {
  constrainLoopOffset,
  isSameLoopT,
  resampleLoopDots,
  seedLoopEdits,
  type LoopDot,
  type LoopOffset,
  type LoopPoint,
} from '../../shell/shellEdits';
import { borderSidesOf, isSingleBodyBoard } from './flatEdits.store';
import { insideLoop } from '../../shell/outline2d';
import { fastenerEditAcceptor } from './flatEdits.fastenerFollow';
import { toHalfLocal, toWorld, useCaseFloorZ, usePlateTopZ } from './flatEdits.gizmoFrame';
import { useEditGizmoColors } from './flatEdits.gizmoColors';
import { FLAT_LOOP_EDIT_OPTIONS, type PlateOutline } from './flatEdits.types';
// The file, not the SelectionGizmo barrel: the signal alone.
import { beginViewportDrag } from '../../SelectionGizmo/SelectionGizmo.dragSignal';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

export interface FlatEditsDotsGizmoProps {
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform?: HalfTransform;
  rightTransform?: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** One half's dots: where they are drawn, the edited loop, and the dot records a drag reads. */
interface HalfDots {
  points: LoopPoint[];
  loop: LoopPoint[];
  dots: LoopDot[];
}

const DOT_RADIUS_MM = { idle: 1.4, hovered: 1.9, selected: 2.4 };

/** A click that ends this soon after the gizmo's handle was released is the handle's own click, not a
 * click off the dot (ms). */
const GIZMO_CLICK_GRACE_MS = 300;

/** A plate dot as the built case stands it: the stepped outline (`built`) only ever lies outside the edited one, so
 * a dot inside it is carried out along its own normal to the first crossing of that outline; any other stays. */
function ontoBuiltOutline(dot: LoopDot, built: readonly LoopPoint[]): LoopPoint {
  const p = { x: dot.x, y: dot.y };
  if (!insideLoop(built, p)) return p;
  let best = Infinity;
  for (let i = 0; i < built.length; i++) {
    const a = built[i];
    const b = built[(i + 1) % built.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = dot.nx * ey - dot.ny * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a.x - p.x;
    const wy = a.y - p.y;
    const u = (wx * ey - wy * ex) / den;
    const v = (wx * dot.ny - wy * dot.nx) / den;
    if (u >= 0 && v >= 0 && v <= 1 && u < best) best = u;
  }
  return Number.isFinite(best) ? { x: p.x + dot.nx * best, y: p.y + dot.ny * best } : p;
}

export const FlatEditsDotsGizmo: React.FC<FlatEditsDotsGizmoProps> = ({
  leftNodes,
  rightNodes,
  leftTransform,
  rightTransform,
  orbitControlsRef,
}) => {
  const borderEditTarget = useKeyboardStore((s) => s.borderEditTarget);
  const borderDotCount = useKeyboardStore((s) => s.borderDotCount);
  const activeBorderSide = useKeyboardStore((s) => s.activeBorderSide);
  const selectedBorderDotIndex = useKeyboardStore((s) => s.selectedBorderDotIndex);
  const plateLoopEditsLeft = useKeyboardStore((s) => s.plateLoopEditsLeft);
  const plateLoopEditsRight = useKeyboardStore((s) => s.plateLoopEditsRight);
  const wallBottomEditsLeft = useKeyboardStore((s) => s.wallBottomEditsLeft);
  const wallBottomEditsRight = useKeyboardStore((s) => s.wallBottomEditsRight);
  const plateOutlineLeft = useGeometryStore((g) => g.plateOutlineLeft);
  const plateOutlineRight = useGeometryStore((g) => g.plateOutlineRight);
  const wallBottomOutlineLeft = useGeometryStore((g) => g.wallBottomOutlineLeft);
  const wallBottomOutlineRight = useGeometryStore((g) => g.wallBottomOutlineRight);
  const plateBuiltOuterLeft = useGeometryStore((g) => g.plateBuiltOuterLeft);
  const plateBuiltOuterRight = useGeometryStore((g) => g.plateBuiltOuterRight);
  const singleBody = useBoardStore((b) => isSingleBodyBoard(b.activeBoard));
  const colors = useEditGizmoColors();
  const scene = useThree((state) => state.scene);

  const isPlate = borderEditTarget === 'faceplate';
  const isWallBottom = borderEditTarget === 'wall_bottom';
  // The loop the active target edits, per half, and its stored edits.
  const outlines: Record<HalfSide, PlateOutline | null> = useMemo(
    () => (isPlate
      ? { left: plateOutlineLeft, right: plateOutlineRight }
      : { left: wallBottomOutlineLeft, right: wallBottomOutlineRight }),
    [isPlate, plateOutlineLeft, plateOutlineRight, wallBottomOutlineLeft, wallBottomOutlineRight]
  );
  const storedEdits = useMemo(
    () => (isPlate
      ? { left: plateLoopEditsLeft, right: plateLoopEditsRight }
      : { left: wallBottomEditsLeft, right: wallBottomEditsRight }),
    [isPlate, plateLoopEditsLeft, plateLoopEditsRight, wallBottomEditsLeft, wallBottomEditsRight]
  );
  // The side rule (a one-body board is Left), and only halves with a published loop: a half the flat
  // engine did not build is neither drawn nor written.
  const halves: HalfSide[] = useMemo(
    () => borderSidesOf(activeBorderSide, singleBody).filter((h) => outlines[h] !== null),
    [activeBorderSide, singleBody, outlines]
  );

  // The half whose dot is selected (under `'both'` a dot can be picked on either half).
  const [pickedHalf, setPickedHalf] = useState<HalfSide>('left');
  const activeHalf: HalfSide = halves.includes(pickedHalf) ? pickedHalf : (halves[0] ?? 'left');
  const [hovered, setHovered] = useState<{ half: HalfSide; idx: number } | null>(null);

  const plateTopZ = usePlateTopZ();
  const floorZLeft = useCaseFloorZ(leftNodes, 'left');
  const floorZRight = useCaseFloorZ(rightNodes, 'right');
  const transformOf = (half: HalfSide) => (half === 'right' ? rightTransform : leftTransform);
  const datumZOf = (half: HalfSide) => (isPlate ? plateTopZ : half === 'right' ? floorZRight : floorZLeft);

  const dotsByHalf = useMemo(() => {
    const build = (half: HalfSide): HalfDots | null => {
      const outline = outlines[half];
      if ((!isPlate && !isWallBottom) || !outline) return null;
      const edits = seedLoopEdits(storedEdits[half], outline.derivationKey);
      const dots = resampleLoopDots(outline.derived, edits, borderDotCount, {
        ...FLAT_LOOP_EDIT_OPTIONS,
        mirrorX: outline.mirrorX,
      });
      const built = isPlate ? (half === 'right' ? plateBuiltOuterRight : plateBuiltOuterLeft) : null;
      if (built && built.length >= 3) return { points: dots.map((d) => ontoBuiltOutline(d, built)), loop: built, dots };
      return { points: dots.map((d) => ({ x: d.x, y: d.y })), loop: outline.outer, dots };
    };
    return { left: build('left'), right: build('right') };
  }, [isPlate, isWallBottom, outlines, storedEdits, borderDotCount, plateBuiltOuterLeft, plateBuiltOuterRight]);

  const lineGeometries = useMemo(() => {
    const make = (half: HalfSide): THREE.BufferGeometry | null => {
      const data = dotsByHalf[half];
      if (!data || data.loop.length < 3) return null;
      const z = datumZOf(half);
      return new THREE.BufferGeometry().setFromPoints(data.loop.map((p) => new THREE.Vector3(p.x, p.y, z)));
    };
    return { left: make('left'), right: make('right') };
    // `datumZOf` reads the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dotsByHalf, isPlate, plateTopZ, floorZLeft, floorZRight]);
  useEffect(() => () => {
    lineGeometries.left?.dispose();
    lineGeometries.right?.dispose();
  }, [lineGeometries]);

  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);

  const materials = useMemo(() => {
    const dot = (color: string, glow: number) => new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: glow, roughness: 0.2, metalness: 0.5, depthTest: false, transparent: true,
    });
    return {
      idle: dot(isPlate ? colors.plate : colors.wallBottom, 0),
      hovered: dot(colors.hovered, 0.3),
      selected: dot(colors.selected, 0.6),
      line: new THREE.LineBasicMaterial({
        color: isPlate ? colors.plate : colors.wallBottom, transparent: true, opacity: 0.85, depthTest: false,
      }),
    };
  }, [colors, isPlate]);
  useEffect(() => () => {
    materials.idle.dispose();
    materials.hovered.dispose();
    materials.selected.dispose();
    materials.line.dispose();
  }, [materials]);

  const gizmoGroupRef = useRef<THREE.Group>(null!);
  const isDraggingRef = useRef(false);
  /** The dot being dragged, as it was at drag start: its `t` and its frame on the derived loop. */
  const dragDotRef = useRef<LoopDot | null>(null);
  const gizmoReleasedAtRef = useRef(-Infinity);
  // The end of the drag-in-progress mark while a dot drag runs; the unmount ends it too.
  const endDragSignalRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { endDragSignalRef.current?.(); endDragSignalRef.current = null; }, []);

  const activeData = dotsByHalf[activeHalf];
  const selectedPoint = selectedBorderDotIndex !== null && activeData
    ? activeData.points[selectedBorderDotIndex] ?? null
    : null;
  const selectedWorld = useMemo(
    () => (selectedPoint
      ? toWorld(new THREE.Vector3(selectedPoint.x, selectedPoint.y, datumZOf(activeHalf)), transformOf(activeHalf))
      : null),
    // `datumZOf`/`transformOf` read the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedPoint, activeHalf, isPlate, plateTopZ, floorZLeft, floorZRight, leftTransform, rightTransform]
  );

  const selectedWorldRef = useRef(selectedWorld);
  selectedWorldRef.current = selectedWorld;
  useLayoutEffect(() => {
    if (gizmoGroupRef.current && selectedWorld && !isDraggingRef.current) {
      gizmoGroupRef.current.position.copy(selectedWorld);
      gizmoGroupRef.current.updateMatrixWorld(true);
    }
  }, [selectedWorld]);

  // The loop a half's dots edit and its stored record, read fresh from the stores (a drag writes to
  // them as it goes).
  const loopOf = (half: HalfSide) => {
    const published = useGeometryStore.getState();
    const store = useKeyboardStore.getState();
    const outline = isPlate
      ? (half === 'right' ? published.plateOutlineRight : published.plateOutlineLeft)
      : (half === 'right' ? published.wallBottomOutlineRight : published.wallBottomOutlineLeft);
    const stored = isPlate
      ? (half === 'right' ? store.plateLoopEditsRight : store.plateLoopEditsLeft)
      : (half === 'right' ? store.wallBottomEditsRight : store.wallBottomEditsLeft);
    return outline ? { outline, edits: seedLoopEdits(stored, outline.derivationKey) } : null;
  };

  // What the half's screw holes allow of a loop; none until the half has built them.
  const acceptorOf = (half: HalfSide, derived: LoopPoint[]) => {
    const published = useGeometryStore.getState();
    const layout = half === 'right' ? published.fastenerLayoutRight : published.fastenerLayoutLeft;
    if (!layout) return undefined;
    const store = useKeyboardStore.getState();
    return fastenerEditAcceptor({
      target: isPlate ? 'plate' : 'wallBottom',
      layout,
      derived,
      side: half,
      placed: store.fastenerPositions,
      socketFootprints: half === 'right' ? published.plateSocketFootprintsRight : published.plateSocketFootprintsLeft,
    });
  };

  const handleDragStart = () => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    isDraggingRef.current = true;
    dragDotRef.current = selectedBorderDotIndex !== null ? activeData?.dots[selectedBorderDotIndex] ?? null : null;
    useKeyboardStore.getState().pushSnapshot();
    endDragSignalRef.current?.();
    endDragSignalRef.current = beginViewportDrag('wallDots');
  };

  const handleObjectChange = () => {
    const dot = dragDotRef.current;
    if (!isDraggingRef.current || !gizmoGroupRef.current || !dot) return;
    const local = toHalfLocal(gizmoGroupRef.current.position, transformOf(activeHalf));
    const ex = local.x - dot.baseX;
    const ey = local.y - dot.baseY;
    // The drag in the dot's frame. Each half the side rule names may cut it back, the active one first;
    // `halves` holds only halves with a loop, and the re-read guards a half cleared mid-drag.
    let offset: LoopOffset = { d: ex * dot.nx + ey * dot.ny, s: ex * dot.tx + ey * dot.ty };
    const loops = [activeHalf, ...halves.filter((h) => h !== activeHalf)].map((half) => ({ half, loop: loopOf(half) }));
    for (const { half, loop } of loops) {
      if (!loop) continue;
      offset = constrainLoopOffset(loop.outline.derived, loop.edits, dot.t, offset, borderDotCount, {
        ...FLAT_LOOP_EDIT_OPTIONS,
        mirrorX: loop.outline.mirrorX,
      }, acceptorOf(half, loop.outline.derived));
    }
    const store = useKeyboardStore.getState();
    for (const { half, loop } of loops) {
      if (!loop) continue;
      if (isPlate) store.setPlateLoopDisplacement(half, loop.outline.derivationKey, dot.t, offset.d, offset.s);
      else store.setWallBottomDisplacement(half, loop.outline.derivationKey, dot.t, offset.d, offset.s);
    }
  };

  const handleDragEnd = () => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endDragSignalRef.current?.();
    endDragSignalRef.current = null;
    isDraggingRef.current = false;
    gizmoReleasedAtRef.current = performance.now();
    const dot = dragDotRef.current;
    dragDotRef.current = null;
    if (!dot) return;
    // An edited dot off the grid dragged back onto the loop stops being a control and the grid dots
    // return around it, so the dragged dot is re-selected by its `t` (or nothing is).
    const loop = loopOf(activeHalf);
    const dots = loop
      ? resampleLoopDots(loop.outline.derived, loop.edits, borderDotCount, {
        ...FLAT_LOOP_EDIT_OPTIONS,
        mirrorX: loop.outline.mirrorX,
      })
      : [];
    const idx = dots.findIndex((d) => isSameLoopT(d.t, dot.t));
    useKeyboardStore.getState().setSelectedBorderDotIndex(idx >= 0 ? idx : null);
    // The handle snaps to where the dot came to rest (a cut-back drag leaves the handle ahead of it).
    const rest = selectedWorldRef.current;
    if (gizmoGroupRef.current && rest && idx === selectedBorderDotIndex) {
      gizmoGroupRef.current.position.copy(rest);
      gizmoGroupRef.current.updateMatrixWorld(true);
    }
  };

  // Clicking empty space or any other object deselects the dot. R3F fires this only for a click (the
  // pointer moved 2 px or less), so an orbit drag keeps the selection. The gizmo's handles are not R3F
  // objects, so a click on a handle lands here too and is let through by its release time.
  const handlePointerMissed = () => {
    if (performance.now() - gizmoReleasedAtRef.current < GIZMO_CLICK_GRACE_MS) return;
    if (useKeyboardStore.getState().selectedBorderDotIndex !== null) {
      useKeyboardStore.getState().setSelectedBorderDotIndex(null);
    }
  };

  if ((!isPlate && !isWallBottom) || halves.length === 0) return null;

  return (
    <>
      {/* One group over both halves' dots: a click on any dot is a hit for it, anything else a miss. */}
      <group onPointerMissed={handlePointerMissed}>
        {halves.map((half) => {
          const data = dotsByHalf[half];
          const transform = transformOf(half);
          const line = lineGeometries[half];
          if (!data) return null;
          const z = datumZOf(half);
          return (
            <group
              key={`border_dots_${half}`}
              position={transform?.position}
              rotation={transform?.rotation}
              scale={transform?.scale}
            >
              {/* Not pickable: a click on the drawn loop is a click off the dots. */}
              {line && <lineLoop geometry={line} material={materials.line} raycast={() => null} />}
              {data.points.map((pt, idx) => {
                const isSelected = activeHalf === half && selectedBorderDotIndex === idx;
                const isHovered = hovered?.half === half && hovered.idx === idx;
                const radius = isSelected ? DOT_RADIUS_MM.selected : isHovered ? DOT_RADIUS_MM.hovered : DOT_RADIUS_MM.idle;
                return (
                  <mesh
                    key={`border_dot_${half}_${idx}`}
                    position={[pt.x, pt.y, z]}
                    geometry={unitSphereGeo}
                    material={isSelected ? materials.selected : isHovered ? materials.hovered : materials.idle}
                    scale={[radius, radius, radius]}
                    renderOrder={999}
                    onClick={(e: ThreeEvent<MouseEvent>) => {
                      e.stopPropagation();
                      setPickedHalf(half);
                      useKeyboardStore.getState().setSelectedBorderDotIndex(idx);
                    }}
                    onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                      e.stopPropagation();
                      setHovered({ half, idx });
                      document.body.style.cursor = 'pointer';
                    }}
                    onPointerOut={(e: ThreeEvent<PointerEvent>) => {
                      e.stopPropagation();
                      setHovered(null);
                      document.body.style.cursor = 'auto';
                    }}
                  />
                );
              })}
            </group>
          );
        })}
      </group>

      {selectedWorld && (
        <>
          <group ref={gizmoGroupRef} position={selectedWorld} />
          {/* At the scene root: the control draws its handles at the anchor's world position. */}
          {createPortal(<TransformControls
            object={gizmoGroupRef}
            mode="translate"
            space="local"
            size={0.7}
            showX
            showY
            showZ={false}
            onMouseDown={handleDragStart}
            onObjectChange={handleObjectChange}
            onMouseUp={handleDragEnd}
          />, scene)}
        </>
      )}
    </>
  );
};
