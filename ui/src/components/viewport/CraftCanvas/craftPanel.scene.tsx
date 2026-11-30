/**
 * craftPanel.scene.tsx -- what the craft scene draws of the open craft: each panel built by the flat plate builder
 * (`craftPanel.build.ts`) and drawn in the plate material of a keyboard's plate, with the panel's parts standing in it
 * with their catalog models, and its switches with the keyboard's own switch and cap models (`CraftSwitchNode`), each
 * on the socket the panel holds for it. A Panel lies flat on the ground on its lowest face, its top face up as the file sees it. A
 * Box is drawn as its net (Box Flat: the five panels laid flat, outer faces up) or assembled (Box: the sides upright, the
 * top on them), each panel at its frame (`craftBox.frames.ts`), a box's front and back with the blocks they carry at the
 * Hardware stage. The HUD hides each panel by its own chip (Face the faceplate, a box's top alone; Front, Back, Left and
 * Right the sides), and each part's body by the chip of its catalog category (`partLayerOf`: Parts, HAT or SBC; a switch
 * and its cap by Parts), the panel keeping the cut it makes for the part's socket.
 *
 * PLACING: a tap on a panel chooses it and a tap on a part selects it (`craftPanel.taps.ts`), a part whose model is its
 * mount by an unseen box round the mount (`MountTapBox`), and a tap again on parts stacked under the pointer the next of
 * them; each part stands where `craftPartPlaceOf` puts it (its placement's place); every part of the group (`craftGroupIdsOf`) is drawn
 * in the selection's colour (a part a line names, in the colliding one), and the gizmo's panel's plane target (`CraftPartGizmo`) stands on it for the edit bar's
 * move and turn tools, the panel's frame as drawn its frame. Under the Select tool the set wears the keyboard's plus and
 * delete buttons instead, in its panel's frame as drawn (`craftPanel.adds.ts`). A panel that could not be built still draws its parts where
 * they were put (a part off its panel among them, named in the collisions bar), so they can be tapped and moved back.
 * The Cutter's holes have their dots on the panels as drawn, and the gizmo on the selected one (`CraftHoleGizmo`).
 *
 * A model that fails to load is left out and named in the collisions bar, under the part that holds it; a switch's
 * model or cap is drawn as its box and named there (`ModelLoadBoundary`'s `report`). A part a line of
 * the craft names (`collidingPartIdsOf`), or the collision check (`craftBox.clearance.ts`), is lit in the colliding token for as long as the line stands, selected or not:
 * the selection's colour yields to it, as a part of the keyboard's lights for a collision and never recolours for a selection.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useGLTF } from '@react-three/drei';
import { useShallow } from 'zustand/react/shallow';
import { collidingPartIdsOf, craftFaceLayerOf, craftGroupIdsOf, useCraftStore, type CraftFailure } from '@/stores/craftStore';
import { partLayerOf } from '@/data/partCatalog.categories';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SMID_PANEL_THICKNESS_MM } from '@/data/smidLoader.extent';
import type { WallPartOption } from '@/data/wallParts';
import { switchPitchMm } from '@/data/keyPitch';
import { resolveKeycapSkirtDatumZ } from '@/data/switchGeometry';
import { useTextureMaterial } from '../caseMaterials';
import { SwitchModelLoader, usePartMaterial } from '../keyModels/keyModels.switchLoader';
import { KeycapModelLoader } from '../keyModels/keyModels.keycapLoader';
import { resolveKeyCapAppearance } from '../keyModels/keyModels.capState';
import { useKeyPaletteTokens } from '../keyModels/keyModels.paletteTokens';
import { partModelInMount } from '../mountToWall';
import type { FaceplateOption } from '../mountToWall/mountToWall.faceplate';
import { CraftPartGizmo } from '../SelectionGizmo';
import { CraftHoleGizmo } from '../flat/flatEdits/flatEdits.holeGizmo';
import type { LykillSmid, SmidBoxFace } from '@/types/lykillSmid';
import { assembledFrameOf, netFrameOf } from './craftBox.frames';
import type { CraftFaceDrawn } from './craftPanel.hook';
import type { CraftKeySeat, CraftPartPlacement } from './craftPanel.parts';
import { CRAFT_PART_ID_KEY, craftMountTapBoxOf, deleteCraftGroup, useCraftTap } from './craftPanel.taps';
import { useCraftAddSource } from './craftPanel.adds';
import { AdjacencyOverlayView } from '../AdjacencyOverlay.view';

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

interface ModelBoundaryProps {
  /** The part whose model this is; the bar's line is held under it. */
  partId: string;
  url: string;
  children: React.ReactNode;
}

/** Draws nothing for a model that fails to load or read, and names it in the collisions bar until it unmounts. */
class CraftModelBoundary extends React.Component<ModelBoundaryProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.debug(`craft part ${this.props.partId} model ${this.props.url} failed:`, error);
    useCraftStore.getState().setFailures(this.sourceOf(), [this.lineOf(error)]);
  }

  componentWillUnmount(): void {
    useCraftStore.getState().setFailures(this.sourceOf(), []);
  }

  private lineOf(error: Error): CraftFailure {
    return { partId: this.props.partId, message: `Part ${this.props.partId}'s model ${this.props.url} is not drawn: ${errorText(error)}` };
  }

  private sourceOf(): string {
    return `model:${this.props.partId}`;
  }

  render(): React.ReactNode {
    return this.state.hasError ? null : this.props.children;
  }
}

/** The selected part's material: the part material's finish in the selection's colour. */
function useSelectedPartMaterial(): THREE.Material {
  const { selected } = useKeyPaletteTokens();
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color(selected), metalness: 1, roughness: 1 }),
    [selected],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** The colliding part's material: the part material's finish in the colliding colour, glowing in its emissive. */
function useCollidingPartMaterial(): THREE.Material {
  const { colliding, collidingEmissive } = useKeyPaletteTokens();
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: new THREE.Color(colliding), emissive: new THREE.Color(collidingEmissive), emissiveIntensity: 0.7, metalness: 1, roughness: 1,
    }),
    [colliding, collidingEmissive],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** A part's own GLB in `material`. */
const PartModel: React.FC<{ url: string; material: THREE.Material }> = ({ url, material }) => {
  const { scene } = useGLTF(url);
  const drawn = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = material;
    });
    return copy;
  }, [scene, material]);
  return <primitive object={drawn} />;
};

/** The tap box of a part whose model is its mount (its own model '': a fan socket, a battery holder): the panel builds the
 * mount in as the part's socket and draws it, so the part has no solid of its own to tap. An unseen box round the mount,
 * in the part's seated frame (`craftMountTapBoxOf`), takes its taps (the pointer's ray hits an unseen mesh). */
const MountTapBox: React.FC<{ option: FaceplateOption }> = ({ option }) => {
  const { matrix, size } = useMemo(() => craftMountTapBoxOf(option), [option]);
  return (
    <mesh matrixAutoUpdate={false} matrix={matrix} visible={false}>
      <boxGeometry args={[size.x, size.y, size.z]} />
    </mesh>
  );
};

/** One part of the panel: its model at its place, in the selection's material while selected; a tap selects it; its
 * category's chip hides it. A part that is a socket stands in its mount's frame; a part with no band at the place it was
 * put. A part whose model is its mount is drawn by the panel and tapped by its tap box (`MountTapBox`). The part's group
 * carries its id for the tap that steps through parts stacked under the pointer (`craftPanel.taps.ts`). */
const CraftPartNode: React.FC<{
  face: SmidBoxFace; placement: CraftPartPlacement; option: WallPartOption; material: THREE.Material;
}> = ({ face, placement, option, material }) => {
  const { part, socketOption, pose } = placement;
  const isShown = useCraftStore((s) => s.shown[partLayerOf({ kind: part.kind, categories: option.categories })]);
  const inMount = useMemo(() => (socketOption === null ? new THREE.Matrix4() : partModelInMount(socketOption)), [socketOption]);
  const tap = useCraftTap(face, part.id);
  const url = option.glbPath;
  if (url === '' && socketOption === null) return null;
  // A hidden part is still hit by the pointer's ray: it takes no tap.
  return (
    <group matrixAutoUpdate={false} matrix={pose} visible={isShown} userData={{ [CRAFT_PART_ID_KEY]: part.id }} {...(isShown ? tap : {})}>
      {url === '' && socketOption !== null ? <MountTapBox option={socketOption} /> : (
        <group matrixAutoUpdate={false} matrix={inMount}>
          <CraftModelBoundary partId={part.id} url={url}>
            <Suspense fallback={null}>
              <PartModel url={url} material={material} />
            </Suspense>
          </CraftModelBoundary>
        </group>
      )}
    </group>
  );
};

/** The row a switch's cap is drawn for: a craft has no rows, and a key with none wears its home row's cap
 * (`getRowIndexFromKeyNode`). */
const CRAFT_CAP_ROW = 2;

/** The bar's line of a switch's model or cap that does not load, under the switch, by what failed. */
const reportOf = (partId: string, model: 'switch' | 'cap') => (line: string | null): void => {
  useCraftStore.getState().setFailures(`model:${partId}:${model}`, line === null ? [] : [{ partId, message: `Part ${partId}: ${line}` }]);
};

/** A switch on its panel, as a key on a flat board is drawn: the keyboard's switch model in the switch's frame (its base
 * its socket's seat over the panel's top) and its own cap on the stem (`resolveKeycapSkirtDatumZ`), a cap taller than
 * it is wide turned a quarter about the stem; both in the selection's or the colliding tint, the cap in the key's own
 * colours (`resolveKeyCapAppearance`). Its socket is the panel's. The Parts chip hides it; a tap selects it. */
const CraftSwitchNode: React.FC<{
  face: SmidBoxFace; placement: CraftPartPlacement; seat: CraftKeySeat; isSelected: boolean; isColliding: boolean;
}> = ({ face, placement, seat: key, isSelected, isColliding }) => {
  const { part, pose } = placement;
  const isShown = useCraftStore((s) => s.shown.parts);
  const tap = useCraftTap(face, part.id);
  const tokens = useKeyPaletteTokens();
  const cap = resolveKeyCapAppearance({
    assignRole: null, isSelected, isSecondarySelected: false, isColliding, isClearanceDeficit: false, isThinWeb: false, isThumb: false,
  }, tokens);
  const reports = useMemo(() => ({ switch: reportOf(part.id, 'switch'), cap: reportOf(part.id, 'cap') }), [part.id]);
  const pitch = switchPitchMm(key.switchType);
  const isHeightElongated = key.unitHeight > key.unitWidth;
  // A hidden switch is still hit by the pointer's ray: it takes no tap.
  return (
    <group matrixAutoUpdate={false} matrix={pose} visible={isShown} userData={{ [CRAFT_PART_ID_KEY]: part.id }} {...(isShown ? tap : {})}>
      <SwitchModelLoader
        switchType={key.switchType} side="left" report={reports.switch} isSelected={isSelected} isColliding={isColliding} socketLed={key.socketLed}
      />
      {key.capRefusal === null && (
        <group position={[0, 0, resolveKeycapSkirtDatumZ(key.switchType, false)]} rotation={[0, 0, isHeightElongated ? Math.PI / 2 : 0]}>
          <KeycapModelLoader
            side="left"
            report={reports.cap}
            profile={key.keycapProfile}
            row={CRAFT_CAP_ROW}
            aspect={Math.max(key.unitWidth, key.unitHeight)}
            pitchMm={isHeightElongated ? pitch.y : pitch.x}
            color={cap.bodyColor}
            emissiveColor={cap.emissiveColor}
            emissiveIntensity={cap.emissiveIntensity}
          />
        </group>
      )}
    </group>
  );
};

/** The frame a face is drawn at: `frame`, and laid flat its solid's lowest face on the ground (z 0), so a socket that
 * hangs under the plate lifts the plate by its depth. A face with no solid lies at its frame. */
function drawnFrameOf(frame: THREE.Matrix4, geometry: THREE.BufferGeometry | null, isFlat: boolean): THREE.Matrix4 {
  if (geometry === null || !isFlat) return frame;
  geometry.computeBoundingBox();
  const liftMm = -(geometry.boundingBox?.min.z ?? 0);
  return new THREE.Matrix4().makeTranslation(0, 0, liftMm).multiply(frame);
}

/** The materials a face's parts are drawn in. */
interface PartMaterials {
  part: THREE.Material;
  selected: THREE.Material;
  colliding: THREE.Material;
}

/** The plus and delete buttons of the selection set on panel `face`: the one overlay fed by the craft's source
 * (`useCraftAddSource`), its delete the craft's delete of the set; drawn in the panel's frame as drawn. */
const CraftFaceAdds: React.FC<{ face: SmidBoxFace }> = ({ face }) => {
  const source = useCraftAddSource(face, deleteCraftGroup);
  return <AdjacencyOverlayView name={`craft-adjacency-overlay-${face}`} source={source} />;
};

/** One face at its drawn frame: its panel (a tap chooses it; its chip hides it), its parts, the group's in the
 * selection's material, and the selection set's plus and delete buttons. The parts stand while the panel is not built. */
const CraftFaceNodes: React.FC<{
  drawn: CraftFaceDrawn; frame: THREE.Matrix4; material: THREE.Material; parts: PartMaterials; groupIds: readonly string[];
  collidingPartIds: ReadonlySet<string>;
}> = ({ drawn, frame, material, parts, groupIds, collidingPartIds }) => {
  const { face, geometry, placed } = drawn;
  const isFaceShown = useCraftStore((s) => s.shown[craftFaceLayerOf(face)]);
  const tap = useCraftTap(face, null);
  // A geometry replaced or unmounted is freed once the scene has stopped drawing it.
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return (
    <group matrixAutoUpdate={false} matrix={frame}>
      {geometry !== null && (
        <mesh geometry={geometry} material={material} visible={isFaceShown} castShadow receiveShadow {...(isFaceShown ? tap : {})} />
      )}
      {placed.map((placement) => (placement.key !== null ? (
        <CraftSwitchNode
          key={placement.part.id}
          face={face}
          placement={placement}
          seat={placement.key}
          isSelected={groupIds.includes(placement.part.id)}
          isColliding={collidingPartIds.has(placement.part.id)}
        />
      ) : placement.option !== null && (
        <CraftPartNode
          key={placement.part.id}
          face={face}
          placement={placement}
          option={placement.option}
          material={collidingPartIds.has(placement.part.id) ? parts.colliding : groupIds.includes(placement.part.id) ? parts.selected : parts.part}
        />
      )))}
      <CraftFaceAdds face={face} />
    </group>
  );
};

/** The craft's panels in the scene: a Panel's lying flat on the ground; a Box's laid out as the net (Box Flat) or stood
 * up as the box (Box), with the layers the HUD shows; and the gizmo on the selection set's centre. `checkedIds`: the parts the
 * collision check names (`craftClearanceIdsOf`), lit as colliding beside the parts the craft's lines name. */
export const CraftPanelNodes: React.FC<{
  craft: LykillSmid; faces: readonly CraftFaceDrawn[]; checkedIds: ReadonlySet<string>; orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}> = ({ craft, faces, checkedIds, orbitControlsRef }) => {
  const boxView = useCraftStore((s) => s.boxView);
  // The anchor, whose panel the gizmo is drawn in; every part of the selection set lights.
  const selectedPartId = useCraftStore((s) => s.selectedPartId);
  const groupIds = useCraftStore(useShallow(craftGroupIdsOf));
  // The edit bar's tool, the keys' and a craft part's alike.
  const tool = useKeyboardStore((s) => s.transformTool);
  const material = useTextureMaterial(useKeyboardStore((s) => s.plateMaterial), SMID_PANEL_THICKNESS_MM);
  const partMaterial = usePartMaterial();
  const selectedMaterial = useSelectedPartMaterial();
  const collidingMaterial = useCollidingPartMaterial();
  const parts = useMemo(
    () => ({ part: partMaterial, selected: selectedMaterial, colliding: collidingMaterial }),
    [partMaterial, selectedMaterial, collidingMaterial],
  );
  const failures = useCraftStore((s) => s.failures);
  const collidingPartIds = useMemo(() => new Set([...collidingPartIdsOf(failures), ...checkedIds]), [failures, checkedIds]);
  const isFlat = craft.kind === 'panel' || boxView === 'flat';
  const drawnFrames = useMemo((): ReadonlyMap<SmidBoxFace, THREE.Matrix4> => {
    const frameOf = craft.kind === 'panel' ? () => new THREE.Matrix4() : isFlat ? netFrameOf : assembledFrameOf;
    return new Map(faces.map((f) => [f.face, drawnFrameOf(frameOf(craft, f.face), f.geometry, isFlat)]));
  }, [craft, faces, isFlat]);
  // The gizmo's panel: the anchor's, that panel's frame as drawn; the gizmo stands on the set's centre
  // (`SelectionGizmo.craftPanel.ts`).
  const selected = faces.flatMap((f) => f.placed.filter((p) => p.part.id === selectedPartId).map((p) => ({ face: f.face, placement: p })))[0];
  const selectedFrame = selected ? drawnFrames.get(selected.face) : undefined;
  return (
    <>
      {faces.map((drawn) => (
        <CraftFaceNodes
          key={drawn.face}
          drawn={drawn}
          frame={drawnFrames.get(drawn.face) ?? new THREE.Matrix4()}
          material={material}
          parts={parts}
          groupIds={groupIds}
          collidingPartIds={collidingPartIds}
        />
      ))}
      {selected && selectedFrame && tool !== 'select' && (
        <CraftPartGizmo
          target={{
            face: selected.face, partId: selected.placement.part.id, frame: selectedFrame, place: selected.placement.place,
            isCornered: selected.placement.part.corner !== undefined,
          }}
          tool={tool}
          orbitControlsRef={orbitControlsRef}
        />
      )}
      <CraftHoleGizmo frames={drawnFrames} orbitControlsRef={orbitControlsRef} />
    </>
  );
};
