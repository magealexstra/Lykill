/**
 * flatEdits.fastenerGizmo.tsx -- the screw holes.
 *
 * Screw holes (flat only), two sets: the faceplate's (edited from the Plate tab) and the baseplate's (from the
 * Base tab). The set whose tab's toggle turned the gizmo on (`fastenerEditTarget`) is drawn bright and takes the
 * pointer; the other is drawn small and faint in its own tint, so the two tell apart. A set's default is where
 * the half builds it with no placement, read from the half's published layout
 * (`geometryStore.fastenerLayout{Side}`: `builtFaceplate`, and `baseplateDefaults`), not from a solve of
 * this gizmo's own; a placed set is drawn where the half builds it too (`builtFaceplate`, `placedBaseplate`: each
 * stored spot moved onto its set's line), so a dot never stands off its screw.
 *
 * A click selects a hole (the panel shows its hardware style). Press and drag slides it along its set's locus
 * (`slideLoci`, the line the solve places that set's holes on), so it keeps its distance from the wall: the dot
 * follows the pointer live, and a socket footprint in the way, or for a faceplate hole the PCB (the half's
 * published `pcb`, Grow Outline only: the rule the builder skips a faceplate boss by), stops it at the last clear
 * place (`flatEdits.fastenerPlacement.ts`), as a key dragged against another stops at contact: while the pointer keeps
 * pushing, the dot is lit red and the collisions bar names what holds it (`SelectionGizmo.stopLines.ts`). A half with
 * no line yet (its walls not built) moves the hole in plan with the pointer, and the half puts it on its line when it
 * builds. On release the store is written once (one undo step) wherever the hole stands, never refused: the first
 * slide writes that set's whole default as the placement with the slid hole moved. A placed hole that stands on a
 * socket or the PCB (it started there and was left there) is drawn there, lit red, and named in the collisions bar
 * (`screw_blocked`, `KeyboardCanvas.validation/`).
 *
 * The faceplate's holes are one placement for both halves (`fastenerPositions`, the left half's frame): a slide on
 * either half walks the left half's line, the right half's dot shows its mirror, and the right half builds the
 * left's holes mirrored; a right wall that cannot hold one is named in the collisions bar, never moved here. The
 * baseplate's holes are placed per half (`baseplateFastenerPositions{Side}`) under the side rule: `'both'` slides the
 * same hole on both halves, mirrored, and only as far as both are clear.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import { endStopLines, publishStopLines } from '../../SelectionGizmo/SelectionGizmo.stopLines';
import type { KeycapCollisionResult } from '../../validation/types';
import type { LoopPoint } from '../../shell/shellEdits';
import { borderSidesOf, isSingleBodyBoard } from './flatEdits.store';
import { mirrorX } from '../../shell/outline2d';
import {
  locusArcsOf,
  slideBlockerAt,
  slideHalves,
  startSlide,
  type HalfSlide,
  type LocusSlideResult,
  type SlideBlocker,
} from './flatEdits.fastenerPlacement';
import { halfMatrixOf, useCaseFloorZ, usePlateTopZ } from './flatEdits.gizmoFrame';
import { useEditGizmoColors, type EditGizmoColors } from './flatEdits.gizmoColors';
import type { HalfFastenerLayout } from './flatEdits.types';
import type { FastenerSet, HalfSide, FastenerPoint, FastenerStyle } from '@/types/keyboardTypes.flatEdits';

interface FlatEditsFastenerGizmoProps {
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

const FASTENER_SETS: readonly FastenerSet[] = ['faceplate', 'baseplate'];

const fastenerColor = (colors: EditGizmoColors, set: FastenerSet, style: FastenerStyle): string =>
  (style === 'magnet' ? colors.magnet : set === 'baseplate' ? colors.baseplateScrew : colors.screw);

/** The bar's line for a slide held against `blocker` on `half`: the screw and what it stopped at, a held line of the
 * collisions bar's own form (`move_held`, `SelectionGizmo.stopLines.ts`), standing its time past the release; the held
 * place is clear, so it is no collision and blocks no export. */
function heldLineOf(set: FastenerSet, idx: number, half: HalfSide, blocker: SlideBlocker | null): KeycapCollisionResult {
  const screw = `${set} screw ${idx + 1}`;
  const what = blocker === 'pcb' ? 'the PCB' : 'a socket';
  return {
    keyIdA: screw, keyIdB: what, labelA: screw, labelB: what, side: half,
    clearanceMm: 0, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'move_held',
    message: `The slide is held against ${what}: ${screw} stops at the last place its boss keeps clear of it, and moving on would set the boss into it.`,
    recommendation: blocker === 'pcb' ? 'Slide the other way along the wall.' : 'Slide the other way, or move the key first to make room.',
  };
}

/** A hole mid-slide: the half the pointer is on, the halves that walk their own locus (the lead first: the faceplate's
 * left alone, a baseplate hole's every half in scope, the pressed one first), and where they got to. `free`: a half in
 * scope has no line yet, so the hole moves in plan with the pointer. */
interface SlideDrag {
  set: FastenerSet;
  idx: number;
  pressed: HalfSide;
  halves: { half: HalfSide; slide: HalfSlide | null }[];
  free: boolean;
  last: { half: HalfSide; result: LocusSlideResult }[] | null;
}

/** Where a free move puts a hole: the pointer's place, no line to keep to and nothing to stop it. */
const freeResult = (position: LoopPoint): LocusSlideResult =>
  ({ s: 0, clearSeen: true, position, stopped: false, blocker: null });

/**
 * A placed set where the half builds it (`builtFaceplate`, `placedBaseplate`: a stored spot moved onto its line), each
 * hole keeping its id and style. The stored spots themselves while the half has not yet published its build of this
 * very placement (the layout was built from another placement, or none).
 */
function placedAsBuilt(placed: FastenerPoint[], layout: HalfFastenerLayout | null, set: FastenerSet): FastenerPoint[] {
  const builtFrom = layout?.placement[set];
  const built = set === 'faceplate' ? layout?.builtFaceplate : layout?.placedBaseplate;
  const current = builtFrom && builtFrom.length === placed.length && placed.every((p, i) => p.x === builtFrom[i].x && p.y === builtFrom[i].y);
  if (!current || !built || built.length !== placed.length) return placed;
  return placed.map((p, i) => ({ ...p, x: built[i].x, y: built[i].y }));
}

/** One set of holes on one half: its default, what is drawn (the placement where it is built, or the default), and its
 * locus. */
interface HoleSetView {
  defaults: FastenerPoint[];
  effective: FastenerPoint[];
  locus: LoopPoint[] | null;
}

export const FlatEditsFastenerGizmo: React.FC<FlatEditsFastenerGizmoProps> = ({
  leftNodes,
  rightNodes,
  leftTransform,
  rightTransform,
  orbitControlsRef,
}) => {
  const isEditingFasteners = useKeyboardStore((s) => s.isEditingFasteners);
  const fastenerEditTarget = useKeyboardStore((s) => s.fastenerEditTarget);
  const activeBorderSide = useKeyboardStore((s) => s.activeBorderSide);
  const selectedFastenerIndex = useKeyboardStore((s) => s.selectedFastenerIndex);
  const fastenerPositions = useKeyboardStore((s) => s.fastenerPositions);
  const baseplateFastenerPositionsLeft = useKeyboardStore((s) => s.baseplateFastenerPositionsLeft);
  const baseplateFastenerPositionsRight = useKeyboardStore((s) => s.baseplateFastenerPositionsRight);
  const fastenerLayoutLeft = useGeometryStore((g) => g.fastenerLayoutLeft);
  const fastenerLayoutRight = useGeometryStore((g) => g.fastenerLayoutRight);
  const plateOutlineLeft = useGeometryStore((g) => g.plateOutlineLeft);
  const plateOutlineRight = useGeometryStore((g) => g.plateOutlineRight);
  const plateSocketFootprintsLeft = useGeometryStore((g) => g.plateSocketFootprintsLeft);
  const plateSocketFootprintsRight = useGeometryStore((g) => g.plateSocketFootprintsRight);
  const singleBody = useBoardStore((b) => isSingleBodyBoard(b.activeBoard));
  const colors = useEditGizmoColors();

  // The side rule (a one-body board is Left), and only halves with a published outline: a half the
  // flat engine did not build gets no ghost holes, no slides and no writes.
  const halves = useMemo(
    () => borderSidesOf(activeBorderSide, singleBody)
      .filter((h) => (h === 'right' ? plateOutlineRight : plateOutlineLeft) !== null),
    [activeBorderSide, singleBody, plateOutlineLeft, plateOutlineRight]
  );
  const [pickedHalf, setPickedHalf] = useState<HalfSide>('left');
  const activeHalf: HalfSide = halves.includes(pickedHalf) ? pickedHalf : (halves[0] ?? 'left');
  const [hovered, setHovered] = useState<{ half: HalfSide; idx: number } | null>(null);
  const slideRef = useRef<SlideDrag | null>(null);
  const [preview, setPreview] = useState<{ set: FastenerSet; idx: number; at: Partial<Record<HalfSide, LoopPoint>>; held: boolean } | null>(null);

  const plateTopZ = usePlateTopZ();
  const floorZLeft = useCaseFloorZ(leftNodes, 'left');
  const floorZRight = useCaseFloorZ(rightNodes, 'right');
  const transformOf = (half: HalfSide) => (half === 'right' ? rightTransform : leftTransform);
  const floorZOf = (half: HalfSide) => (half === 'right' ? floorZRight : floorZLeft);
  const holeZOf = (set: FastenerSet, half: HalfSide) => (set === 'faceplate' ? plateTopZ : floorZOf(half));

  const holeSets = useMemo(() => {
    // The faceplate's one placement is in the left half's frame; the right half's is its mirror.
    const facePlaced = fastenerPositions && fastenerPositions.length > 0 ? fastenerPositions : null;
    const placedOf: Record<FastenerSet, Record<HalfSide, FastenerPoint[] | null>> = {
      faceplate: { left: facePlaced, right: facePlaced?.map(mirrorX) ?? null },
      baseplate: { left: baseplateFastenerPositionsLeft, right: baseplateFastenerPositionsRight },
    };
    const build = (set: FastenerSet, half: HalfSide): HoleSetView => {
      const layout = half === 'right' ? fastenerLayoutRight : fastenerLayoutLeft;
      const source = set === 'faceplate' ? layout?.builtFaceplate : layout?.baseplateDefaults;
      const defaults: FastenerPoint[] = (source ?? []).map((f, i) => ({
        id: `${set === 'faceplate' ? 'f' : 'b'}_${i}`,
        x: f.x,
        y: f.y,
        style: f.style,
      }));
      const placed = placedOf[set][half];
      return { defaults, effective: placed && placed.length > 0 ? placedAsBuilt(placed, layout, set) : defaults, locus: layout?.slideLoci[set] ?? null };
    };
    return {
      faceplate: { left: build('faceplate', 'left'), right: build('faceplate', 'right') },
      baseplate: { left: build('baseplate', 'left'), right: build('baseplate', 'right') },
    };
  }, [
    fastenerLayoutLeft, fastenerLayoutRight, fastenerPositions, baseplateFastenerPositionsLeft, baseplateFastenerPositionsRight,
  ]);

  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);

  if (!isEditingFasteners || halves.length === 0) return null;

  const setOrbit = (enabled: boolean) => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = enabled;
  };

  // The pointer on a plane of the half's own frame at `z`, in that frame.
  const planeHit = (e: ThreeEvent<PointerEvent>, half: HalfSide, z: number): THREE.Vector3 | null => {
    const matrix = halfMatrixOf(transformOf(half));
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix).normalize();
    const origin = new THREE.Vector3(0, 0, z).applyMatrix4(matrix);
    const hit = e.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin), new THREE.Vector3());
    return hit ? hit.applyMatrix4(matrix.clone().invert()) : null;
  };

  // What blocks a boss disc of `set` at `p` on `half`: that half's socket footprints (none published: nothing to
  // hit), and for the faceplate set its published PCB (Grow Outline only; Bump at Screws steps the wall instead).
  const blockerOn = (set: FastenerSet, half: HalfSide) => {
    const layout = half === 'right' ? fastenerLayoutRight : fastenerLayoutLeft;
    const footprints = (half === 'right' ? plateSocketFootprintsRight : plateSocketFootprintsLeft) ?? [];
    const radius = (layout?.bossDiameterMm ?? 0) / 2;
    const pcb = set === 'faceplate' && layout?.pcb ? { keepOut: layout.pcb, column: layout.bossWall.face } : null;
    return (p: LoopPoint): SlideBlocker | null => slideBlockerAt(p, radius, footprints, pcb);
  };

  const startHoleSlide = (e: ThreeEvent<PointerEvent>, set: FastenerSet, half: HalfSide, idx: number) => {
    e.stopPropagation();
    setPickedHalf(half);
    useKeyboardStore.getState().setSelectedFastenerIndex(idx);
    const scope: HalfSide[] = set === 'faceplate' ? ['left'] : [half, ...halves.filter((h) => h !== half)];
    const slides = scope.map((h) => {
      const view = holeSets[set][h];
      const arcs = locusArcsOf(view.locus);
      const hole = view.effective[idx];
      if (!arcs || !hole) return { half: h, slide: null };
      const blockerAt = blockerOn(set, h);
      return { half: h, slide: { arcs, state: startSlide(arcs, hole, blockerAt), blockerAt } };
    });
    slideRef.current = { set, idx, pressed: half, halves: slides, free: slides.some((s) => s.slide === null), last: null };
    setOrbit(false);
    (e.target as unknown as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
  };

  const moveHoleSlide = (e: ThreeEvent<PointerEvent>) => {
    const drag = slideRef.current;
    if (!drag) return;
    e.stopPropagation();
    const [lead, ...rest] = drag.halves;
    const local = planeHit(e, drag.pressed, holeZOf(drag.set, drag.pressed));
    if (!local) return;
    const pointer = { x: local.x, y: local.y };
    const target = drag.pressed === lead.half ? pointer : mirrorX(pointer);
    let results: { half: HalfSide; result: LocusSlideResult }[];
    if (drag.free || !lead.slide) {
      results = [{ half: lead.half, result: freeResult(target) }, ...rest.map((r) => ({ half: r.half, result: freeResult(mirrorX(target)) }))];
    } else {
      const res = slideHalves(lead.slide, rest.map((r) => r.slide as HalfSlide), target, mirrorX);
      results = [{ half: lead.half, result: res.active }, ...rest.map((r, i) => ({ half: r.half, result: res.mirrored[i] }))];
      drag.halves.forEach((h, i) => {
        if (h.slide) h.slide.state = { s: results[i].result.s, clearSeen: results[i].result.clearSeen };
      });
    }
    drag.last = results;
    const stopped = results.find((r) => r.result.stopped);
    publishStopLines(stopped ? [heldLineOf(drag.set, drag.idx, stopped.half, stopped.result.blocker)] : []);
    const at: Partial<Record<HalfSide, LoopPoint>> = Object.fromEntries(results.map((r) => [r.half, r.result.position]));
    // A half that does not walk (the faceplate's right) shows the lead's mirror.
    for (const h of halves) at[h] ??= mirrorX(results[0].result.position);
    setPreview({ set: drag.set, idx: drag.idx, at, held: Boolean(stopped) });
  };

  const endHoleSlide = (e: ThreeEvent<PointerEvent>) => {
    const drag = slideRef.current;
    if (!drag) return;
    e.stopPropagation();
    slideRef.current = null;
    setOrbit(true);
    (e.target as unknown as HTMLElement | null)?.releasePointerCapture?.(e.pointerId);
    setPreview(null);
    endStopLines();
    const last = drag.last;
    if (!last) return;
    // One undo step per slide: the snapshot and the writes happen here, once.
    const store = useKeyboardStore.getState();
    store.pushSnapshot();
    for (const { half, result } of last) {
      store.updateFastenerPosition(drag.idx, result.position, half, holeSets[drag.set][half].defaults, drag.set);
    }
  };

  const renderHoles = (set: FastenerSet, half: HalfSide) => {
    const bright = set === fastenerEditTarget;
    const z = holeZOf(set, half);
    return holeSets[set][half].effective.map((f, idx) => {
      const live = preview && preview.set === set && preview.idx === idx ? preview.at[half] : undefined;
      const at = live ?? f;
      const key = `${set}_${half}_${f.id || idx}`;
      if (!bright) {
        return (
          <mesh key={key} position={[at.x, at.y, z]} geometry={unitSphereGeo} scale={[1.4, 1.4, 1.4]} renderOrder={998} raycast={() => null}>
            <meshStandardMaterial color={fastenerColor(colors, set, f.style)} transparent opacity={0.4} depthTest={false} />
          </mesh>
        );
      }
      const isSelected = activeHalf === half && selectedFastenerIndex === idx;
      const isHovered = hovered?.half === half && hovered.idx === idx;
      // Lit red while the slide is held against a block, and while the hole stands on one.
      const isFlagged = (Boolean(live) && preview?.held === true) || blockerOn(set, half)(at) !== null;
      const radius = isSelected ? 3.0 : isHovered ? 2.5 : 2.0;
      const color = isFlagged ? colors.rejected : isSelected ? colors.selected : isHovered ? colors.hovered : fastenerColor(colors, set, f.style);
      return (
        <mesh
          key={key}
          position={[at.x, at.y, z]}
          geometry={unitSphereGeo}
          scale={[radius, radius, radius]}
          renderOrder={999}
          onPointerDown={(e: ThreeEvent<PointerEvent>) => startHoleSlide(e, set, half, idx)}
          onPointerMove={moveHoleSlide}
          onPointerUp={endHoleSlide}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHovered({ half, idx });
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            if (slideRef.current) return;
            setHovered(null);
            document.body.style.cursor = 'auto';
          }}
        >
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={isSelected || isFlagged ? 0.7 : isHovered ? 0.4 : 0.0}
            roughness={0.2}
            metalness={0.6}
            depthTest={false}
          />
        </mesh>
      );
    });
  };

  return (
    <>
      {halves.map((half) => {
        const transform = transformOf(half);
        return (
          <group key={`fasteners_${half}`} position={transform.position} rotation={transform.rotation} scale={transform.scale}>
            {FASTENER_SETS.map((set) => (
              <React.Fragment key={`${set}_${half}`}>{renderHoles(set, half)}</React.Fragment>
            ))}
          </group>
        );
      })}
    </>
  );
};
