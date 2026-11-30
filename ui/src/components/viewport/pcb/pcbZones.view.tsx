/**
 * The marks and the items over a PCB half's model, from the board's njosn: each mark (`pcbZones.algorithms.ts`) as a
 * translucent zone at its place, on the face it stands on, 0.5 mm off that face (a mounting hole on both faces, drilled
 * through), and in Markup every item of the half (`pcbZones.items.ts`) on the face it is on (a pad with its drill and a
 * drill on both), told apart by shape and colour: a pad with no drill a square, a pad with its drill a disc, a drill
 * with no pad a ring (`--pcb-item-*`). The items are instanced, a mesh per face and kind, for there are thousands.
 *
 * WHAT IS DRAWN: the CLEAN marks (assigned: marked or given a use) are the PCB's: drawn plain, with an outline and a
 * footprint's bar line from its place along its turn, whenever the PCB is, and hidden with it; a mounting hole the file lists that is
 * set not built, and a footprint set aside (Unused), are dimmed, with no outline. A mark the user made, and a mounting
 * hole of several holes, is drawn as the hull of its members, flat. Outside Markup no dirty mark is drawn, not even a
 * selected one. In MARKUP (`markupLayers`) every DIRTY mark is drawn, faint with an outline, and every item; SHOW CLEAN
 * (`markupShowClean`) draws the clean marks as well, selectable as the dirty ones (a selected clean mark is drawn
 * without it). The marks selected are drawn in the selected colour, and so are the items selected and every item of a
 * mark selected.
 *
 * THE SELECTION is the viewport's one (`selectionActions.pcb.ts`): the marks and the items are its members. A CLICK
 * ON A SPOT CYCLES: the marks and the items the press passed through on one face are the spot's stack, the dirty marks
 * first, then the clean ones, then the items, each nearest first; a click selects the one after the selected one in it
 * (the first when the selection is not one of it), and a mark so selected says which of how many it is. A CTRL-CLICK
 * adds the first of the stack not selected yet, and takes every one of it out once all are. THE FACE: in Markup the
 * clicks and the box drag reach the working face alone (`markupFace`; a mark or an item on the other face is drawn,
 * never picked), so the cycle never crosses faces; outside Markup a stack is the face of the nearest mark the press
 * passed through. THE BOX DRAG (`pcbZones.boxDrag.ts`) takes the items of the working face whose middles it holds.
 *
 * Mounted by `RealisticPCBSubstrate` inside the half's PCB group, so the marks stand in the model's own frame and show
 * only while the PCB does. A click selects with the same press guards as a key's (`useKeyPointerHandlers`) and opens the
 * Edit menu; in Markup the selected mark's card is the Markup panel's, in the Edit menu's place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPcbOf } from '@/stores/keyboardStore/selectionActions/selectionActions.pcb';
import type { PcbMemberRef } from '@/types/keyboardTypes.selectionSet';
import { usePcbZoneTokens, type PcbZoneTokens } from '../useViewportTokens';
import { useKeyPointerHandlers } from '../keyModels/keyModels.keyPointer';
import { usePcbItems, usePcbZones } from './pcbZones.hooks';
import { itemsByIdOf } from './pcbZones.items';
import { usePcbBoxTarget, type BoxTarget } from './pcbZones.boxDrag';
import type { PcbFace, PcbItem, PcbItemKind, PcbZone } from './pcbZones.types';
import type { LykillSide } from '@/types/lykillBoard.side';

/** A footprint zone's thickness, mm; a mounting hole's disc stands over it. */
const ZONE_THICKNESS_MM = 0.2;
const HOLE_LIFT_MM = 0.05;
/** Every zone stands this far off the PCB's face, so the zone's texture and the model's never share a surface. */
const ZONE_STANDOFF_MM = 0.5;
/** The items stand this far off the PCB's face, over every mark. */
const ITEM_LIFT_MM = 0.9;
/** The smallest radius a mounting hole's zone is drawn with, so a pin hole can be clicked. */
const MIN_HOLE_RADIUS_MM = 0.6;
const DISC_SEGMENTS = 20;
/** A drill's ring: its inner radius as a share of its outer. */
const RING_INNER = 0.55;
const ITEM_OPACITY = 0.8;
const FILL_OPACITY = { marked: 0.4, dirty: 0.25, dimmed: 0.05, selected: 0.6 } as const;

const BOTH_FACES: readonly PcbFace[] = ['front', 'back'];
const ITEM_KINDS: readonly PcbItemKind[] = ['pad', 'through', 'hole'];

/** A zone's identity: its kind and id. */
const zoneKey = (zone: { kind: string; id: string }): string => `${zone.kind}:${zone.id}`;

/** How a mark is drawn: a clean one with the PCB (and under Show Clean), a dirty one in Markup. */
type ZoneLook = 'clean' | 'dirty';

interface ZoneMaterials {
  marked: THREE.MeshBasicMaterial;
  dirty: THREE.MeshBasicMaterial;
  dimmed: THREE.MeshBasicMaterial;
  selected: THREE.MeshBasicMaterial;
  markedLine: THREE.LineBasicMaterial;
  dirtyLine: THREE.LineBasicMaterial;
  selectedLine: THREE.LineBasicMaterial;
}

function fillMaterial(colour: string, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
}

function useZoneMaterials(tokens: PcbZoneTokens): ZoneMaterials {
  const materials = useMemo((): ZoneMaterials => ({
    marked: fillMaterial(tokens.marked, FILL_OPACITY.marked),
    dirty: fillMaterial(tokens.faint, FILL_OPACITY.dirty),
    dimmed: fillMaterial(tokens.faint, FILL_OPACITY.dimmed),
    selected: fillMaterial(tokens.selected, FILL_OPACITY.selected),
    markedLine: new THREE.LineBasicMaterial({ color: tokens.marked }),
    dirtyLine: new THREE.LineBasicMaterial({ color: tokens.faint }),
    selectedLine: new THREE.LineBasicMaterial({ color: tokens.selected }),
  }), [tokens]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  return materials;
}

/** The zone's solid: a box for a footprint, the flat hull of a mark the user made or of a mounting hole of several
 * holes, a disc or a slot's rectangle for a mounting hole of one. */
function zoneGeometry(zone: PcbZone): THREE.BufferGeometry {
  if (zone.hull) return new THREE.ShapeGeometry(new THREE.Shape(zone.hull.map(([x, y]) => new THREE.Vector2(x, y))));
  if (zone.kind === 'footprint') return new THREE.BoxGeometry(zone.width, zone.height, ZONE_THICKNESS_MM);
  if (zone.round) return new THREE.CircleGeometry(Math.max(zone.width / 2, MIN_HOLE_RADIUS_MM), DISC_SEGMENTS);
  return new THREE.PlaneGeometry(Math.max(zone.width, 2 * MIN_HOLE_RADIUS_MM), Math.max(zone.height, 2 * MIN_HOLE_RADIUS_MM));
}

/** The bar line of a clean footprint: from its place along its turn (its local +Y), half its short side long, in the
 * zone's own (turned) frame. */
function barGeometry(zone: PcbZone): THREE.BufferGeometry | null {
  if (!zone.place) return null;
  const length = Math.max(Math.min(zone.width, zone.height) / 2, 1);
  const zoneTurn = THREE.MathUtils.degToRad(zone.turnDeg);
  const turn = THREE.MathUtils.degToRad(zone.place.turnDeg) - zoneTurn;
  const dx = zone.place.x - zone.x;
  const dy = zone.place.y - zone.y;
  const x = dx * Math.cos(zoneTurn) + dy * Math.sin(zoneTurn);
  const y = dy * Math.cos(zoneTurn) - dx * Math.sin(zoneTurn);
  const z = ZONE_THICKNESS_MM / 2 + HOLE_LIFT_MM;
  return new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x, y, z),
    new THREE.Vector3(x - Math.sin(turn) * length, y + Math.cos(turn) * length, z),
  ]);
}

/** The Z of a zone's middle on `face` in the half's PCB group: off the model's top face, or off its underside; a
 * mounting hole over the footprints. */
function zoneZ(zone: PcbZone, face: PcbFace, thicknessMm: number): number {
  const off = zone.kind === 'hole' ? ZONE_STANDOFF_MM + ZONE_THICKNESS_MM + HOLE_LIFT_MM : ZONE_STANDOFF_MM + ZONE_THICKNESS_MM / 2;
  return face === 'front' ? thicknessMm + off : -off;
}

/** The Z of the items on `face` in the half's PCB group. */
const itemZ = (face: PcbFace, thicknessMm: number): number => (face === 'front' ? thicknessMm + ITEM_LIFT_MM : -ITEM_LIFT_MM);

/** A mark or an item drawn and never picked (the face not worked on). */
const NO_PICK = (): null => null;

interface ZoneNodeProps {
  zone: PcbZone;
  index: number;
  thicknessMm: number;
  look: ZoneLook;
  selected: boolean;
  /** The faces a click reaches it on. */
  pickFaces: readonly PcbFace[];
  materials: ZoneMaterials;
}

const ZoneNode: React.FC<ZoneNodeProps> = React.memo(({ zone, index, thicknessMm, look, selected, pickFaces, materials }) => {
  const solid = useMemo(() => zoneGeometry(zone), [zone]);
  const outline = useMemo(() => new THREE.EdgesGeometry(solid), [solid]);
  const bar = useMemo(() => (look === 'clean' ? barGeometry(zone) : null), [zone, look]);
  useEffect(() => () => { solid.dispose(); outline.dispose(); }, [solid, outline]);
  useEffect(() => () => bar?.dispose(), [bar]);

  const dimmed = look === 'clean' && ((zone.listed && zone.built === false) || zone.use === 'unused');
  const fill = selected ? materials.selected : look === 'dirty' ? materials.dirty : dimmed ? materials.dimmed : materials.marked;
  const showLines = selected || look === 'dirty' || !dimmed;
  const lineMaterial = selected ? materials.selectedLine : look === 'dirty' ? materials.dirtyLine : materials.markedLine;
  const rotation: [number, number, number] = [0, 0, THREE.MathUtils.degToRad(zone.turnDeg)];
  return (
    <>
      {zone.faces.map((face) => (
        <group key={face} position={[zone.x, zone.y, zoneZ(zone, face, thicknessMm)]} rotation={rotation}>
          <mesh
            geometry={solid}
            material={fill}
            userData={{ zoneIndex: index, face }}
            raycast={pickFaces.includes(face) ? THREE.Mesh.prototype.raycast : NO_PICK}
          />
          {showLines && <lineSegments geometry={outline} material={lineMaterial} raycast={NO_PICK} />}
          {bar && <lineSegments geometry={bar} material={lineMaterial} raycast={NO_PICK} />}
        </group>
      ))}
    </>
  );
});
ZoneNode.displayName = 'ZoneNode';

/** The unit solid of each kind of item, scaled by its radius: a square, a disc, a ring. */
function itemGeometry(kind: PcbItemKind): THREE.BufferGeometry {
  if (kind === 'pad') return new THREE.PlaneGeometry(2, 2);
  if (kind === 'through') return new THREE.CircleGeometry(1, DISC_SEGMENTS);
  return new THREE.RingGeometry(RING_INNER, 1, DISC_SEGMENTS);
}

interface ItemMeshProps {
  items: readonly PcbItem[];
  kind: PcbItemKind;
  face: PcbFace;
  thicknessMm: number;
  lit: ReadonlySet<string>;
  pickable: boolean;
  tokens: PcbZoneTokens;
}

/** The items of one kind on one face, one instanced mesh; a lit one (selected, or of a selected mark) in the selected
 * colour. */
const ItemMesh: React.FC<ItemMeshProps> = ({ items, kind, face, thicknessMm, lit, pickable, tokens }) => {
  const geometry = useMemo(() => itemGeometry(kind), [kind]);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: ITEM_OPACITY, depthWrite: false, side: THREE.DoubleSide }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const mesh = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new THREE.Matrix4();
    const z = itemZ(face, thicknessMm);
    items.forEach((item, i) => {
      matrix.makeScale(item.radiusMm, item.radiusMm, 1).setPosition(item.x, item.y, z);
      m.setMatrixAt(i, matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items, face, thicknessMm]);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const own = new THREE.Color(tokens[kind]);
    const selected = new THREE.Color(tokens.selected);
    items.forEach((item, i) => m.setColorAt(i, lit.has(item.id) ? selected : own));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items, lit, tokens, kind]);

  if (items.length === 0) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={mesh}
      args={[geometry, material, items.length]}
      userData={{ items, face }}
      raycast={pickable ? THREE.InstancedMesh.prototype.raycast : NO_PICK}
    />
  );
};

/** One entry of a spot's stack: a mark by its index in the half's marks, or an item; and the face it was hit on. */
type StackEntry = { mark: number; face: PcbFace } | { item: PcbItem; face: PcbFace };

/** The stack a press passed through (see the header), from Fiber's hits on the layer `layer`. */
function stackOf(
  hits: readonly (THREE.Intersection & { eventObject?: THREE.Object3D })[], layer: THREE.Object3D, zones: readonly PcbZone[],
  workFace: PcbFace | null,
): StackEntry[] {
  const found: StackEntry[] = [];
  for (const hit of hits) {
    if (hit.eventObject !== layer) continue;
    const data = hit.object.userData as { zoneIndex?: unknown; items?: unknown; face?: unknown };
    const face = data.face === 'back' ? 'back' : 'front';
    if (typeof data.zoneIndex === 'number') {
      const index = data.zoneIndex;
      if (!found.some((e) => 'mark' in e && e.mark === index)) found.push({ mark: index, face });
    } else if (Array.isArray(data.items) && hit.instanceId !== undefined) {
      const item = (data.items as PcbItem[])[hit.instanceId];
      if (item && !found.some((e) => 'item' in e && e.item.id === item.id)) found.push({ item, face });
    }
  }
  const face = workFace ?? found[0]?.face;
  const onFace = found.filter((e) => e.face === face);
  const marks = onFace.filter((e): e is { mark: number; face: PcbFace } => 'mark' in e);
  return [
    ...marks.filter((e) => !zones[e.mark]?.clean),
    ...marks.filter((e) => zones[e.mark]?.clean),
    ...onFace.filter((e) => 'item' in e),
  ];
}

interface PcbZonesProps {
  /** The half whose marks these are. */
  side: LykillSide;
  /** The PCB model's thickness, mm: its underside is at Z 0 in the group this stands in. */
  thicknessMm: number;
}

export const PcbZones: React.FC<PcbZonesProps> = ({ side, thicknessMm }) => {
  const markup = useKeyboardStore((s) => s.markupLayers !== null);
  const showClean = useKeyboardStore((s) => s.markupShowClean);
  const workFace = useKeyboardStore((s) => s.markupFace);
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const selectedMembers = useKeyboardStore((s) => s.selectedMembers);
  const openEditMenu = useKeyboardStore((s) => s.openEditMenu);
  const getThree = useThree((s) => s.get);
  const tokens = usePcbZoneTokens();
  const materials = useZoneMaterials(tokens);
  const zones = usePcbZones(side);
  const items = usePcbItems(side);
  const layer = useRef<THREE.Group>(null);

  // The half's members of the one selection: the marks lit, and the items lit (selected, or of a selected mark).
  const picked = useMemo(
    () => selectedPcbOf({ selectedKeyId, selectedMembers }).filter((ref) => ref.side === side),
    [selectedKeyId, selectedMembers, side],
  );
  const itemsById = useMemo(() => itemsByIdOf(items), [items]);
  const markKeys = useMemo(() => new Set(picked.flatMap((ref) => (ref.pcb === 'mark' ? [zoneKey(ref)] : []))), [picked]);
  const lit = useMemo(() => {
    const ids = picked.flatMap((ref) => (ref.pcb === 'item' ? [ref.id]
      : zones.find((zone) => zoneKey(zone) === zoneKey(ref))?.members ?? []));
    return new Set(ids.flatMap((id) => itemsById.get(id)?.id ?? []));
  }, [picked, zones, itemsById]);
  const pickFaces = useMemo(() => (markup ? [workFace] : BOTH_FACES), [markup, workFace]);
  // The items of each face and kind, the instanced meshes' lists.
  const itemLists = useMemo(() => new Map(BOTH_FACES.flatMap((face) => ITEM_KINDS.map((kind): [string, PcbItem[]] => [
    `${face}:${kind}`, items.filter((item) => item.kind === kind && item.faces.includes(face)),
  ]))), [items]);

  // The spot under the press, kept for the click that follows (Fiber delivers the press to the layer once for each
  // object it passes through, every delivery with every hit).
  const pressed = useRef<{ native: Event | null; stack: StackEntry[] }>({ native: null, stack: [] });
  const refOf = (entry: StackEntry): PcbMemberRef => ('mark' in entry
    ? { pcb: 'mark', id: zones[entry.mark].id, kind: zones[entry.mark].kind, side }
    : { pcb: 'item', id: entry.item.id, side });
  const sameRef = (a: PcbMemberRef, b: PcbMemberRef): boolean => a.pcb === b.pcb && a.id === b.id && a.side === b.side;
  const pointer = useKeyPointerHandlers(`pcb-zone-${side}`, side, (_id, ctrl) => {
    const stack = pressed.current.stack.filter((entry) => !('mark' in entry) || zones[entry.mark]);
    if (stack.length === 0) return;
    const k = useKeyboardStore.getState();
    const held = selectedPcbOf(k);
    const refs = stack.map(refOf);
    if (ctrl) {
      const free = refs.find((ref) => !held.some((m) => sameRef(m, ref)));
      if (free) k.togglePcbMember(free);
      else refs.forEach((ref) => useKeyboardStore.getState().togglePcbMember(ref));
      openEditMenu();
      return;
    }
    const at = held.length === 1 ? refs.findIndex((ref) => sameRef(ref, held[0])) : -1;
    const next = (at + 1) % refs.length;
    const ref = refs[next];
    if (ref.pcb === 'mark') {
      k.selectZone({ id: ref.id, kind: ref.kind, side, ...(refs.length > 1 ? { stack: { at: next + 1, of: refs.length } } : {}) });
    } else {
      k.selectPcbItem({ id: ref.id, side });
    }
    openEditMenu();
  }, undefined, undefined, {
    // A right-click opens the menu on the spot's stack: on it as selected when one of it is, else after a click's select.
    target: { kind: 'zone' },
    held: () => {
      const held = selectedPcbOf(useKeyboardStore.getState());
      return pressed.current.stack.some((entry) => (!('mark' in entry) || zones[entry.mark]) && held.some((m) => sameRef(m, refOf(entry))));
    },
  });
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (pressed.current.native !== e.nativeEvent && layer.current) {
      pressed.current = { native: e.nativeEvent, stack: stackOf(e.intersections, layer.current, zones, markup ? workFace : null) };
    }
    pointer.onPointerDown(e);
  };

  // The box drag's target: the items of the working face whose middles stand inside the box on the screen.
  const boxTarget = useCallback<BoxTarget>((box, canvas) => {
    const group = layer.current;
    if (!group) return { side, ids: [] };
    group.updateWorldMatrix(true, false);
    const { camera } = getThree();
    const at = new THREE.Vector3();
    const z = itemZ(workFace, thicknessMm);
    const ids = items.filter((item) => {
      if (!item.faces.includes(workFace)) return false;
      at.set(item.x, item.y, z).applyMatrix4(group.matrixWorld).project(camera);
      if (at.z < -1 || at.z > 1) return false;
      const x = canvas.left + ((at.x + 1) / 2) * canvas.width;
      const y = canvas.top + ((1 - at.y) / 2) * canvas.height;
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    }).map((item) => item.id);
    return { side, ids };
  }, [items, workFace, thicknessMm, getThree, side]);
  usePcbBoxTarget(markup && items.length > 0 ? boxTarget : null);

  if (zones.length === 0 && items.length === 0) return null;
  const lookOf = (zone: PcbZone, selected: boolean): ZoneLook | null => {
    if (!zone.clean) return markup ? 'dirty' : null;
    return !markup || showClean || selected ? 'clean' : null;
  };
  return (
    <group ref={layer} {...pointer} onPointerDown={onPointerDown}>
      {zones.map((zone, index) => {
        const selected = markKeys.has(zoneKey(zone));
        const look = lookOf(zone, selected);
        return look && (
          <ZoneNode
            key={zoneKey(zone)}
            zone={zone}
            index={index}
            thicknessMm={thicknessMm}
            look={look}
            selected={selected}
            pickFaces={pickFaces}
            materials={materials}
          />
        );
      })}
      {markup && BOTH_FACES.flatMap((face) => ITEM_KINDS.map((kind) => (
        <ItemMesh
          key={`${face}:${kind}`}
          items={itemLists.get(`${face}:${kind}`) ?? []}
          kind={kind}
          face={face}
          thicknessMm={thicknessMm}
          lit={lit}
          pickable={face === workFace}
          tokens={tokens}
        />
      )))}
    </group>
  );
};
