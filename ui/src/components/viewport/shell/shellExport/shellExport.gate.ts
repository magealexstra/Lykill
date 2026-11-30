/**
 * shellExport.gate.ts -- binds a built mesh to the side the viewport is displaying it on, and is
 * the only door the export pipeline reads a plate mesh through.
 *
 * "What you see is what you print": the STL is written from the very mesh the
 * viewport built, and from a mesh built from the current inputs only. The binding is keyed by the exact
 * `THREE.BufferGeometry` object the renderer holds (never a clone, never a rebuild), and carries
 * three things beside it:
 *
 *   - the flat plate's expected genus -- the export's tripwire reads the mesh against it (`shellExport.tripwire.ts`).
 *     Whether a plate may be exported is not the gate's to say: the collisions bar lists what it fails and the export
 *     asks the bar (`validation/exportRule.ts`).
 *   - the stamp of the inputs the mesh was built from (`flat/flatPlate`'s `computeFlatPlateStamp`).
 *     The renderer also publishes the stamp of the *current* inputs (`setCurrentPlateStamp`); when
 *     the two differ the bound mesh is stale (a build still in flight, or a slider moved since) and
 *     export is refused. This stamp is the state version; there is no other version counter.
 *   - the body's file key: the flat plate is `standalone_switch_plate`; a sculpted half binds its
 *     whole case (plate, walls, bosses in one solid) as `sculpted_case`.
 *
 * Visibility is not a gate: a built plate binds whether it is shown
 * or hidden, and the Switch Plate toggle is display-only. Hiding a body to look at what is under it
 * is not a statement about what to print.
 *
 * The case's other bodies -- the walls, the baseplate (with its legs), the tenting wedge and the wrist rest -- bind
 * through `bindDisplayedCaseComponent` below, with no verdict: a component that is bound is one its owner has
 * accepted (the flat wall and baseplate generators have no checks; the sculpted baseplate binds only once
 * its own checks pass; a wedge that failed to build is in the bar and binds nothing). They ship as their own files: every component ships as its own file -- the plate with its sockets, the walls, the baseplate -- and a merged solid (the
 * sculpted case) ships as one file. The walls, and a baseplate on legs, are read back turned to the way they print,
 * a copy (`getDisplayedCaseComponents`, `shellExport.orientation.ts`).
 *
 * A component that failed its own checks is not bound but withheld (`shellExport.withheld.ts`), and the collisions bar
 * lists it.
 *
 * The flat walls alone carry a stamp (`WallsStamp`): the inputs they were built from and the part reports they were
 * built with. The export sets the parts' bodies into the walls from the reports the geometry store holds when it
 * reads them, so walls bound under other inputs or other reports than the ones current now are stale: the hook
 * publishes the inputs now (`setCurrentWallsInputs`), the gate reads the reports now itself, and
 * `getDisplayedCaseComponents` leaves a stale wall out and names its half (`wallsStaleMessage`).
 *
 * The wrist rest is a case component too (`wrist_rest`):`CaseMeshRenderer/WristRestMesh.tsx`
 * binds it whenever the rest is enabled, drawn or hidden (the Rest layer is display-only, as the plate's
 * toggle is), and clears it when the rest is not enabled.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import { useGeometryStore } from '@/stores/geometryStore';
import { vertexCountOf } from '../../manifold';
import type { MountToWallReport } from '../../mountToWall/mountToWall.types';
import { publishCaseFailures } from '../../validation/caseFailures';
import type { CaseFailure } from '../../validation/types';
import { printOrientedGeometry, type PrintOrientation } from './shellExport.orientation';

export type DisplayedPlateSide = 'left' | 'right';

export interface DisplayedPlateBinding {
  geometry: THREE.BufferGeometry;
  /** The genus the flat plate stands at: the export's tripwire reads this mesh against it (`shellExport.tripwire.ts`). A
   * sculpted case binds none (its own export job reads its tripwire, and the bar lists what it fails). */
  expectedGenus?: number;
  /** The failures of a sculpted case's solid (its tripwire, the baseplate's fit, the thin wall, the cap strikes), read
   * where the solid was made and bound with it, so the export counts them without waiting for the bar to show them. A
   * flat plate binds none (the export reads its tripwire itself). */
  failures?: readonly CaseFailure[];
  /** The stamp of the inputs this mesh was built from. */
  stamp: string;
  /** The body's file key; absent, the flat plate's `standalone_switch_plate`. */
  bodyKey?: PlateBodyKey;
}

/** The file keys a bound body exports under (`services/exportService/exportService.mesh.ts`'s stage keys). */
type PlateBodyKey = 'standalone_switch_plate' | 'sculpted_case';

const bindings = new Map<DisplayedPlateSide, DisplayedPlateBinding>();
const currentStamps = new Map<DisplayedPlateSide, string>();

// The gate is module state, not a store, because the mesh it binds is the render's own object and
// must not be copied into one. A UI control that enables itself on the gate (the STL button in
// `studio/ProductionTab.tsx`) subscribes here through `useSyncExternalStore`; `version` changes on
// every bind and every stamp publish.
const listeners = new Set<() => void>();
let version = 0;

export function notifyPlateGate(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

export function subscribePlateGate(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** A monotonic counter, the `useSyncExternalStore` snapshot: it changes whenever anything in the
 * gate changes, and is stable between changes (never a fresh object). */
export function getPlateGateVersion(): number {
  return version;
}

/**
 * Called by the component that owns the displayed mesh (`CaseMeshRenderer/KeyboardHalfMesh.tsx`)
 * whenever its rendered plate geometry changes. `null` clears the side rather than leaving a stale
 * mesh bound from a previous board or engine.
 */
export function bindDisplayedPlateMesh(
  side: DisplayedPlateSide,
  binding: DisplayedPlateBinding | null,
): void {
  if (!binding) {
    if (bindings.delete(side)) notifyPlateGate();
    return;
  }
  bindings.set(side, binding);
  notifyPlateGate();
}

/** The stamp of a side's current inputs, published every time they change. A side with no plate
 * (not the flat engine's, or nothing built yet) publishes `null`. */
export function setCurrentPlateStamp(side: DisplayedPlateSide, stamp: string | null): void {
  if (stamp === null) {
    if (currentStamps.delete(side)) notifyPlateGate();
    return;
  }
  if (currentStamps.get(side) === stamp) return;
  currentStamps.set(side, stamp);
  notifyPlateGate();
}

/** A side's bound plate, `undefined` when none is bound. */
export function getPlateBinding(side: DisplayedPlateSide): DisplayedPlateBinding | undefined {
  return bindings.get(side);
}

/**
 * A side has a body to write when a mesh is bound that was built from the inputs that are current now.
 * `currentStamp` defaults to the published one, so a caller that has no opinion asks the gate itself. Whether
 * what is bound may be exported is the bar's rule (`validation/exportRule.ts`), not the gate's.
 */
export function isPlateExportable(
  side: DisplayedPlateSide,
  currentStamp: string | undefined = currentStamps.get(side),
): boolean {
  const binding = bindings.get(side);
  return binding !== undefined && currentStamp !== undefined && binding.stamp === currentStamp;
}

/** The case bodies that are not the plate. The names are the bundle's stage keys
 * (`services/exportService/exportService.mesh.ts`), so an entry is named the same way whichever door the
 * geometry came through. */
export type CaseComponentKey = 'case_walls' | 'bottom_plate' | 'tenting_wedge' | 'wrist_rest';
export { CASE_COMPONENT_NAME } from './shellExport.componentName';

/** Every non-plate body the gate can hold, in the order a bundle lists them. */
const CASE_COMPONENT_KEYS: readonly CaseComponentKey[] = ['case_walls', 'bottom_plate', 'tenting_wedge', 'wrist_rest'];

/** The print orientation of each case body. Only the flat engine binds `case_walls`; the sculpted case binds
 * as the plate body and prints floor-down. The baseplate lies on its larger flat face: its underside, or its top
 * when legs stand under it. The tenting wedge (in its desk frame, the flat engine's) and the wrist rest (a block on
 * a flat underside) print as drawn, on their flat bottoms. */
const CASE_COMPONENT_PRINT_ORIENTATION: Readonly<Record<CaseComponentKey, PrintOrientation>> = {
  case_walls: 'top-down',
  bottom_plate: 'flat-face-down',
  tenting_wedge: 'as-drawn',
  wrist_rest: 'as-drawn',
};

const caseComponents = new Map<string, THREE.BufferGeometry>();
export const componentSlot = (side: DisplayedPlateSide, component: CaseComponentKey) => `${component}|${side}`;

/** What the flat walls were built from: `inputs`, the key of the walls' inputs (the enclosure hook's), and `reports`,
 * the key of the part reports they were built with (`wallPartsKey`). */
export interface WallsStamp {
  inputs: string;
  reports: string;
}

/** The part reports as one key: the fields the walls, the nodes and the export's set-in read (the log left out). */
export function wallPartsKey(reports: readonly MountToWallReport[] | null | undefined): string {
  if (!reports || reports.length === 0) return 'none';
  return [...reports].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((r) => JSON.stringify(
    [r.id, r.kind, r.partName, r.label, r.seat, r.asked, r.landed, r.region, r.datumZ, r.seatFloorZ, r.canCut, r.sleeve, r.failure, r.misfit, r.proud],
  )).join('|');
}

/** The stamp each bound wall carries, by slot; a component bound with none is not compared. */
const wallsStamps = new Map<string, WallsStamp>();
/** The key of each side's walls inputs as they are now, published by the enclosure hook. */
const currentWallsInputs = new Map<DisplayedPlateSide, string>();

/** The key of a side's walls inputs now, published every time they change. `null`: the half has no walls to build. */
export function setCurrentWallsInputs(side: DisplayedPlateSide, inputs: string | null): void {
  if (inputs === null) {
    if (currentWallsInputs.delete(side)) notifyPlateGate();
    return;
  }
  if (currentWallsInputs.get(side) === inputs) return;
  currentWallsInputs.set(side, inputs);
  notifyPlateGate();
}

/** A side's stamped walls are built for the inputs and the part reports that stand now. A side with no stamped walls
 * bound has nothing to compare. The reports are read from the geometry store here, where the export reads them. */
export function wallsAreCurrent(side: DisplayedPlateSide): boolean {
  const stamp = wallsStamps.get(componentSlot(side, 'case_walls'));
  if (!stamp) return true;
  const state = useGeometryStore.getState();
  const reports = Object.values(side === 'right' ? state.wallMountsRight : state.wallMountsLeft);
  return currentWallsInputs.get(side) === stamp.inputs && wallPartsKey(reports) === stamp.reports;
}

/** The refusal line for `sides`, whose bound walls are not built for the current inputs. */
export function wallsStaleMessage(sides: readonly DisplayedPlateSide[]): string {
  return `The ${sides.join(' and ')} half's walls are not built for the current inputs and part reports. Nothing was exported.`;
}

/** The sides of `sides` whose bound walls are stale (`wallsAreCurrent`). */
export function staleWallsSides(sides: readonly DisplayedPlateSide[]): DisplayedPlateSide[] {
  return sides.filter((side) => !wallsAreCurrent(side));
}

/**
 * The name a case component's file carries for `side` in an export of `sides`: one requested side keys
 * plainly (`case_walls`), more than one is suffixed per side (`case_walls_left`).
 */
export function caseComponentFileKey(
  component: CaseComponentKey,
  side: DisplayedPlateSide,
  sides: readonly DisplayedPlateSide[],
): string {
  return sides.length > 1 ? `${component}_${side}` : component;
}

/**
 * Binds one of the case's non-plate bodies for a side, or clears it with `null`. No verdict: these
 * are the wall, baseplate, wedge and wrist rest builders' output, accepted by their owner (see the file header).
 * They are the exact objects the renderer holds. The flat walls bind with their `stamp` (see the header); a component
 * bound with none is not compared.
 */
export function bindDisplayedCaseComponent(
  side: DisplayedPlateSide,
  component: CaseComponentKey,
  geometry: THREE.BufferGeometry | null,
  stamp?: WallsStamp,
): void {
  const slot = componentSlot(side, component);
  if (!geometry || vertexCountOf(geometry) === 0) {
    // An empty `BufferGeometry` is what the wall and baseplate builders return for a half they built
    // nothing for; it is not a body, so it is not bound and no empty file is written.
    wallsStamps.delete(slot);
    if (caseComponents.delete(slot)) {
      if (component === 'case_walls') publishCaseFailures(side, [], 'finalWalls');
      notifyPlateGate();
    }
    return;
  }
  const held = wallsStamps.get(slot);
  if (caseComponents.get(slot) === geometry) {
    // The same body under a new stamp: the walls were not rebuilt, but what they stand for moved.
    if (held?.inputs === stamp?.inputs && held?.reports === stamp?.reports) return;
    if (stamp) wallsStamps.set(slot, stamp); else wallsStamps.delete(slot);
    notifyPlateGate();
    return;
  }
  if (stamp) wallsStamps.set(slot, stamp); else wallsStamps.delete(slot);
  caseComponents.set(slot, geometry);
  // The export's reading of the walls as they print belongs to the walls it read (`shellExport.finalWalls.ts`).
  if (component === 'case_walls') publishCaseFailures(side, [], 'finalWalls');
  notifyPlateGate();
}

/** A side's bound case component as the viewport holds it, `undefined` when none is bound. */
export function getDisplayedCaseComponent(side: DisplayedPlateSide, component: CaseComponentKey): THREE.BufferGeometry | undefined {
  return caseComponents.get(componentSlot(side, component));
}

/**
 * Every bound non-plate body of the requested sides, keyed for the zip exactly as the plate is: one
 * requested side keys plainly (`case_walls`), more than one is suffixed per side
 * (`case_walls_left`). One file per component per half. Each is laid the way it prints
 * (`shellExport.orientation.ts`: the flat walls turned top-down, a baseplate on legs turned onto its top, copies).
 *
 * `geometries` mixes the viewport's own meshes (drawn as printed: never to be disposed) with turned copies
 * made for this call. `copies` lists exactly the copies, which the caller owns and disposes once it has
 * written them.
 *
 * A side whose bound walls are stale (`wallsAreCurrent`) writes none of its bodies and is listed in `stale`: the caller
 * refuses the export with `wallsStaleMessage`. `components` narrows the bodies read (all by default); the walls'
 * staleness is read only when the walls are among them, so a body asked for alone is held by its own state only.
 */
export function getDisplayedCaseComponents(
  sides: DisplayedPlateSide[] = ['left', 'right'],
  adjust?: ExportBodyAdjust,
  components: readonly CaseComponentKey[] = CASE_COMPONENT_KEYS,
): { geometries: Map<string, THREE.BufferGeometry>; copies: THREE.BufferGeometry[]; stale: DisplayedPlateSide[] } {
  const geometries = new Map<string, THREE.BufferGeometry>();
  const copies: THREE.BufferGeometry[] = [];
  const stale = components.includes('case_walls') ? staleWallsSides(sides) : [];
  for (const side of sides) {
    if (stale.includes(side)) continue;
    for (const component of components) {
      const shown = caseComponents.get(componentSlot(side, component));
      if (!shown) continue;
      // The export's own additions to a body (the MCU mount's body into the walls), in the half's frame.
      const bound = adjust ? adjust(shown, side, component) : shown;
      const printed = printOrientedGeometry(bound, CASE_COMPONENT_PRINT_ORIENTATION[component]);
      if (printed !== bound) copies.push(printed);
      geometries.set(caseComponentFileKey(component, side, sides), printed);
    }
  }
  return { geometries, copies, stale };
}

/** What the export adds to a bound body before it is written (the MCU mount's body,
 * `mountToWall.export.ts`): `slot` is the body's key (`sculpted_case`, `standalone_switch_plate`) or the case component's
 * (`case_walls`, ...); the body itself when nothing is added. A body it makes is the caller's to dispose. */
export type ExportBodyAdjust = (geometry: THREE.BufferGeometry, side: DisplayedPlateSide, slot: string) => THREE.BufferGeometry;

/** What a side's bound body is called in export messages: the sculpted case or the flat switch plate. */
export function plateBodyLabel(side: DisplayedPlateSide): 'Case' | 'Switch plate' {
  return bindings.get(side)?.bodyKey === 'sculpted_case' ? 'Case' : 'Switch plate';
}

/**
 * The bound plates of the requested sides that are exportable right now, with their bindings. The key is the one
 * `exportService`'s zip entries use: a single requested side keys plainly by the body
 * (`standalone_switch_plate` or `sculpted_case`), more than one is suffixed per
 * side so a split board's two bodies do not collide into one entry.
 */
export function getExportablePlateBindings(
  sides: DisplayedPlateSide[] = ['left', 'right'],
): Array<{ side: DisplayedPlateSide; key: string; binding: DisplayedPlateBinding }> {
  const out: Array<{ side: DisplayedPlateSide; key: string; binding: DisplayedPlateBinding }> = [];
  for (const side of sides) {
    const binding = bindings.get(side);
    if (!binding || !isPlateExportable(side)) continue;
    const body = binding.bodyKey ?? 'standalone_switch_plate';
    const key = sides.length > 1 ? `${body}_${side}` : body;
    out.push({ side, key, binding });
  }
  return out;
}
